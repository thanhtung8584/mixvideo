import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioMixConfig,
  ExportedVideoResult,
  ExportStatus,
  RenderSettings,
  UploadedImageItem,
  VideoFormatOption,
} from '../types/video';
import {
  AudioMixPlan,
  ScheduledMixHandle,
  scheduleAudioMix,
  scheduleVideoOriginalAudio,
} from '../utils/audioMixer';
import {
  buildVisualCues,
  computeProjectDuration,
  renderVideoFrame,
} from '../utils/canvasRenderer';
import { stripFileExtension } from '../utils/formatters';

interface UseVideoExporterParams {
  images: UploadedImageItem[];
  audioMixPlan: AudioMixPlan;
  audioMixConfig: AudioMixConfig;
  primaryTitleHint: string;
  settings: RenderSettings;
  width: number;
  height: number;
  selectedFormat: VideoFormatOption | null;
}

export function useVideoExporter({
  images,
  audioMixPlan,
  audioMixConfig,
  primaryTitleHint,
  settings,
  width,
  height,
  selectedFormat,
}: UseVideoExporterParams) {
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportedVideo, setExportedVideo] = useState<ExportedVideoResult | null>(null);

  const cancelFlagRef = useRef<boolean>(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixHandleRef = useRef<ScheduledMixHandle | null>(null);
  const stopVideoAudioRef = useRef<(() => void) | null>(null);
  const fallbackAudioVideosRef = useRef<HTMLVideoElement[]>([]);
  const silentKeepAliveRef = useRef<OscillatorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const exportedUrlRef = useRef<string | null>(null);

  const pauseSourceVideos = useCallback(() => {
    for (const item of images) {
      if (item.mediaType === 'video' && item.videoElement) {
        item.videoElement.pause();
        item.videoElement.muted = true;
      }
    }
  }, [images]);

  const cleanupResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mixHandleRef.current) {
      mixHandleRef.current.stop();
      mixHandleRef.current = null;
    }
    if (stopVideoAudioRef.current) {
      stopVideoAudioRef.current();
      stopVideoAudioRef.current = null;
    }
    if (fallbackAudioVideosRef.current.length > 0) {
      for (const vid of fallbackAudioVideosRef.current) {
        vid.pause();
        vid.src = '';
      }
      fallbackAudioVideosRef.current = [];
    }
    if (silentKeepAliveRef.current) {
      try {
        silentKeepAliveRef.current.stop();
        silentKeepAliveRef.current.disconnect();
      } catch {
        // ignore
      }
      silentKeepAliveRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    pauseSourceVideos();
  }, [pauseSourceVideos]);

  useEffect(() => {
    return () => {
      cleanupResources();
      if (exportedUrlRef.current) {
        URL.revokeObjectURL(exportedUrlRef.current);
      }
    };
  }, [cleanupResources]);

  const clearExportedVideo = useCallback(() => {
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    setExportedVideo(null);
    setProgress(0);
    setElapsedSeconds(0);
    setErrorMessage(null);
    setStatus('idle');
  }, []);

  const cancelExport = useCallback(() => {
    cancelFlagRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    cleanupResources();
    setStatus('idle');
    setProgress(0);
    setElapsedSeconds(0);
  }, [cleanupResources]);

  const startExport = useCallback(async () => {
    const hasAudioTracks =
      audioMixPlan.segments.length > 0 && audioMixPlan.totalDuration > 0.1;
    const hasVideoMedia = images.some((item) => item.mediaType === 'video');

    if (images.length === 0 || (!hasAudioTracks && !hasVideoMedia)) {
      setErrorMessage(
        'Vui lòng tải lên ít nhất 1 video nền hoặc ít nhất 1 ảnh kèm tệp âm thanh trước khi xuất.'
      );
      setStatus('error');
      return;
    }
    if (!selectedFormat) {
      setErrorMessage('Trình duyệt hiện tại không hỗ trợ ghi hình MediaRecorder.');
      setStatus('error');
      return;
    }

    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    setExportedVideo(null);
    setErrorMessage(null);
    setProgress(0);
    setElapsedSeconds(0);
    cancelFlagRef.current = false;
    setStatus('preparing');

    try {
      const totalDuration = computeProjectDuration(
        images,
        audioMixPlan,
        settings.timingMode
      );
      const targetFps = settings.fps;
      const cues = buildVisualCues(
        images,
        totalDuration,
        settings.timingMode,
        audioMixPlan
      );

      // Prepare background videos at t=0 (always muted on DOM so audio routes cleanly through Web Audio)
      for (const item of images) {
        if (item.mediaType === 'video' && item.videoElement) {
          item.videoElement.pause();
          item.videoElement.muted = true;
          item.videoElement.loop = true;
          try {
            item.videoElement.currentTime = 0;
          } catch {
            // ignore
          }
        }
      }

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = width;
      exportCanvas.height = height;
      const ctx = exportCanvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('Không thể khởi tạo HTML5 Canvas 2D context.');
      }

      renderVideoFrame(ctx, width, height, images, settings, 0, totalDuration, audioMixPlan);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const audioDest = audioCtx.createMediaStreamDestination();

      // Silent keep-alive node guarantees MediaRecorder receives steady audio frames even when muted
      const keepAliveOsc = audioCtx.createOscillator();
      const keepAliveGain = audioCtx.createGain();
      keepAliveGain.gain.setValueAtTime(0, audioCtx.currentTime);
      keepAliveOsc.connect(keepAliveGain);
      keepAliveGain.connect(audioDest);
      keepAliveOsc.start();
      silentKeepAliveRef.current = keepAliveOsc;

      const canvasStream = exportCanvas.captureStream(targetFps);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioDest.stream.getAudioTracks(),
      ]);
      streamRef.current = combinedStream;

      const is1080p = width >= 1920 || height >= 1920;
      const videoBitrate = is1080p
        ? targetFps === 30
          ? 7_000_000
          : 5_500_000
        : targetFps === 30
          ? 4_200_000
          : 3_400_000;

      const chunks: BlobPart[] = [];

      const recorder = new MediaRecorder(combinedStream, {
        mimeType: selectedFormat.mimeType,
        videoBitsPerSecond: videoBitrate,
        audioBitsPerSecond: 192_000,
      });
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        if (cancelFlagRef.current) return;
        cleanupResources();
        setErrorMessage('Đã xảy ra lỗi trong quá trình ghi video MediaRecorder.');
        setStatus('error');
      };

      recorder.onstop = () => {
        cleanupResources();
        if (cancelFlagRef.current) {
          return;
        }
        const blob = new Blob(chunks, { type: selectedFormat.mimeType });
        if (blob.size === 0) {
          setErrorMessage('Tệp video xuất ra bị trống. Vui lòng thử định dạng khác.');
          setStatus('error');
          return;
        }
        const url = URL.createObjectURL(blob);
        exportedUrlRef.current = url;

        const baseName = stripFileExtension(
          primaryTitleHint || images[0]?.name || 'video-chua-lanh'
        );
        const safeBaseName =
          baseName.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF]+/g, '-') ||
          'video-chua-lanh';

        setExportedVideo({
          url,
          blob,
          sizeBytes: blob.size,
          mimeType: selectedFormat.mimeType,
          extension: selectedFormat.extension,
          duration: totalDuration,
          width,
          height,
          fps: targetFps,
          filename: `${safeBaseName}-${width}x${height}-${targetFps}fps.${selectedFormat.extension}`,
        });
        setProgress(100);
        setElapsedSeconds(totalDuration);
        setStatus('completed');
      };

      setStatus('rendering');
      recorder.start(500);

      let startTime = audioCtx.currentTime + 0.03;

      if (hasAudioTracks) {
        const mixHandle = scheduleAudioMix(
          audioCtx,
          audioDest,
          audioMixPlan,
          audioMixConfig.duckingAmount,
          0
        );
        mixHandleRef.current = mixHandle;
        startTime = mixHandle.audioCtxStartTime;
      }

      // Schedule decoded original audio for any unmuted background video
      stopVideoAudioRef.current = scheduleVideoOriginalAudio(
        audioCtx,
        audioDest,
        images,
        cues,
        startTime,
        0
      );

      // Fallback Web Audio element routing for unmuted videos whose codec could not be decoded upfront
      const fallbackEntries: Array<{
        vid: HTMLVideoElement;
        start: number;
        end: number;
        dur: number;
      }> = [];
      for (const cue of cues) {
        const item = images[cue.imageIndex];
        if (
          item &&
          item.mediaType === 'video' &&
          !item.videoMuted &&
          item.videoVolume > 0 &&
          !item.videoAudioBuffer &&
          item.hasOriginalAudio !== false
        ) {
          const auxVid = document.createElement('video');
          auxVid.src = item.url;
          auxVid.loop = true;
          auxVid.muted = false;
          auxVid.playsInline = true;
          const srcNode = audioCtx.createMediaElementSource(auxVid);
          const gainNode = audioCtx.createGain();
          gainNode.gain.setValueAtTime(
            Math.max(0, Math.min(1, item.videoVolume / 100)),
            audioCtx.currentTime
          );
          srcNode.connect(gainNode);
          gainNode.connect(audioDest);
          fallbackAudioVideosRef.current.push(auxVid);
          fallbackEntries.push({
            vid: auxVid,
            start: cue.start,
            end: cue.end,
            dur: Math.max(0.1, item.videoDuration ?? 10),
          });
        }
      }

      const syncExportVideosAtTime = (t: number) => {
        const activeCue =
          cues.find((c) => t >= c.start && (t < c.end || c === cues[cues.length - 1])) ??
          cues[0];
        const activeIndex = activeCue ? activeCue.imageIndex : 0;

        images.forEach((item, idx) => {
          if (item.mediaType !== 'video' || !item.videoElement) return;
          const el = item.videoElement;
          const vidDur = Math.max(0.1, item.videoDuration ?? el.duration ?? 10);

          if (idx === activeIndex && activeCue) {
            const targetVidTime = Math.max(0, t - activeCue.start) % vidDur;
            const rawDiff = Math.abs(el.currentTime - targetVidTime);
            const wrapDiff = Math.min(rawDiff, Math.abs(vidDur - rawDiff));
            if (wrapDiff > 0.45) {
              try {
                el.currentTime = targetVidTime;
              } catch {
                // ignore
              }
            }
            if (el.paused) {
              el.play().catch(() => {});
            }
          } else if (!el.paused) {
            el.pause();
          }
        });

        for (const entry of fallbackEntries) {
          if (t >= entry.start && t < entry.end) {
            if (entry.vid.paused) {
              entry.vid.currentTime = Math.max(0, t - entry.start) % entry.dur;
              entry.vid.play().catch(() => {});
            }
          } else if (!entry.vid.paused) {
            entry.vid.pause();
          }
        }
      };

      syncExportVideosAtTime(0);

      let finished = false;
      let lastDrawAt = -1;
      const frameInterval = 1 / targetFps;

      const finishRecording = () => {
        if (finished || cancelFlagRef.current) return;
        finished = true;
        renderVideoFrame(
          ctx,
          width,
          height,
          images,
          settings,
          totalDuration,
          totalDuration,
          audioMixPlan
        );
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };

      const tick = () => {
        if (cancelFlagRef.current || finished) return;
        const elapsed = Math.max(0, audioCtx.currentTime - startTime);
        const clamped = Math.min(totalDuration, elapsed);

        syncExportVideosAtTime(clamped);

        if (lastDrawAt < 0 || clamped - lastDrawAt >= frameInterval * 0.85) {
          renderVideoFrame(
            ctx,
            width,
            height,
            images,
            settings,
            clamped,
            totalDuration,
            audioMixPlan
          );
          lastDrawAt = clamped;
        }

        const pct = Math.min(99.5, (clamped / totalDuration) * 100);
        setProgress(pct);
        setElapsedSeconds(clamped);

        if (elapsed >= totalDuration) {
          finishRecording();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);

      timerRef.current = window.setInterval(() => {
        if (cancelFlagRef.current || finished) return;
        const elapsed = Math.max(0, audioCtx.currentTime - startTime);
        if (elapsed >= totalDuration) {
          finishRecording();
        } else {
          syncExportVideosAtTime(elapsed);
          renderVideoFrame(
            ctx,
            width,
            height,
            images,
            settings,
            elapsed,
            totalDuration,
            audioMixPlan
          );
          setProgress(Math.min(99.5, (elapsed / totalDuration) * 100));
          setElapsedSeconds(elapsed);
        }
      }, 250);
    } catch (err) {
      cleanupResources();
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể bắt đầu quá trình xuất video.'
      );
      setStatus('error');
    }
  }, [
    audioMixConfig.duckingAmount,
    audioMixPlan,
    cleanupResources,
    height,
    images,
    primaryTitleHint,
    selectedFormat,
    settings,
    width,
  ]);

  return {
    status,
    progress,
    elapsedSeconds,
    errorMessage,
    exportedVideo,
    startExport,
    cancelExport,
    clearExportedVideo,
  };
}
