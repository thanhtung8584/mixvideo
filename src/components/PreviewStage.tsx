import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioMixConfig, RenderSettings, UploadedImageItem } from '../types/video';
import {
  AudioMixPlan,
  ScheduledMixHandle,
  getActiveTracksAtTime,
  scheduleAudioMix,
} from '../utils/audioMixer';
import {
  RenderedFrameInfo,
  buildVisualCues,
  computeProjectDuration,
  renderVideoFrame,
} from '../utils/canvasRenderer';
import { formatTime } from '../utils/formatters';

export interface PreviewTransportHandle {
  togglePlay: () => void;
  seekTo: (timeSeconds: number) => void;
}

interface PreviewStageProps {
  images: UploadedImageItem[];
  audioMixPlan: AudioMixPlan;
  audioMixConfig: AudioMixConfig;
  settings: RenderSettings;
  width: number;
  height: number;
  isExporting: boolean;
  onRequestUploadImage?: () => void;
  onUpdateMedia?: (id: string, patch: Partial<UploadedImageItem>) => void;
  onTransportSync?: (state: {
    isPlaying: boolean;
    currentTime: number;
    duration: number;
  }) => void;
}

export const PreviewStage = forwardRef<PreviewTransportHandle, PreviewStageProps>(
  (
    {
      images,
      audioMixPlan,
      audioMixConfig,
      settings,
      width,
      height,
      isExporting,
      onRequestUploadImage,
      onUpdateMedia,
      onTransportSync,
    },
    ref
  ) => {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const previewCtxRef = useRef<AudioContext | null>(null);
    const mixHandleRef = useRef<ScheduledMixHandle | null>(null);
    const playStartTimelineRef = useRef<number>(0);
    const lastSyncNotifyRef = useRef<number>(0);

    const [isPlaying, setIsPlaying] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [videoSeekTick, setVideoSeekTick] = useState(0);
    const [frameInfo, setFrameInfo] = useState<RenderedFrameInfo>({
      currentIndex: 0,
      isTransitioning: false,
    });

    useEffect(() => {
      const onFsChange = () => {
        setIsFullscreen(document.fullscreenElement === stageRef.current);
      };
      document.addEventListener('fullscreenchange', onFsChange);
      return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    const toggleFullscreen = async () => {
      const el = stageRef.current;
      if (!el) return;
      try {
        if (document.fullscreenElement === el) {
          await document.exitFullscreen();
        } else {
          await el.requestFullscreen();
        }
      } catch {
        // Ignore fullscreen blocked by iframe sandbox if unsupported
      }
    };

    const previewDims = useMemo(() => {
      const dpr =
        typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const targetMaxEdge = isFullscreen
        ? Math.max(width, height)
        : Math.min(Math.max(width, height), Math.round(960 * dpr));
      const scale = Math.min(1, targetMaxEdge / Math.max(width, height));
      return {
        w: Math.max(240, Math.round(width * scale)),
        h: Math.max(240, Math.round(height * scale)),
      };
    }, [height, isFullscreen, width]);

    const hasAudio =
      audioMixPlan.segments.length > 0 && audioMixPlan.totalDuration > 0.1;

    const effectiveDuration = useMemo(
      () => computeProjectDuration(images, audioMixPlan, settings.timingMode),
      [audioMixPlan, images, settings.timingMode]
    );

    const visualCues = useMemo(
      () =>
        buildVisualCues(
          images,
          effectiveDuration,
          settings.timingMode,
          audioMixPlan
        ),
      [audioMixPlan, effectiveDuration, images, settings.timingMode]
    );

    const pauseAllVideos = useCallback(() => {
      for (const item of images) {
        if (item.mediaType === 'video' && item.videoElement) {
          item.videoElement.pause();
          item.videoElement.muted = true;
        }
      }
    }, [images]);

    const stopAudioPreview = useCallback(() => {
      if (mixHandleRef.current) {
        mixHandleRef.current.stop();
        mixHandleRef.current = null;
      }
      if (previewCtxRef.current && previewCtxRef.current.state !== 'closed') {
        previewCtxRef.current.close().catch(() => {});
      }
      previewCtxRef.current = null;
    }, []);

    useEffect(() => {
      return () => {
        stopAudioPreview();
        pauseAllVideos();
      };
    }, [pauseAllVideos, stopAudioPreview]);

    // Redraw canvas whenever a paused video completes a seek
    useEffect(() => {
      const cleanups: Array<() => void> = [];
      for (const item of images) {
        if (item.mediaType === 'video' && item.videoElement) {
          const el = item.videoElement;
          const onSeeked = () => setVideoSeekTick((t) => t + 1);
          el.addEventListener('seeked', onSeeked);
          cleanups.push(() => el.removeEventListener('seeked', onSeeked));
        }
      }
      return () => cleanups.forEach((fn) => fn());
    }, [images]);

    // Sync active video element's playback, seek position, mute & volume
    useEffect(() => {
      if (isExporting) return;

      const activeCue =
        visualCues.find(
          (c) =>
            currentTime >= c.start &&
            (currentTime < c.end || c === visualCues[visualCues.length - 1])
        ) ?? visualCues[0];

      const activeIndex = activeCue ? activeCue.imageIndex : 0;

      images.forEach((item, idx) => {
        if (item.mediaType !== 'video' || !item.videoElement) return;
        const el = item.videoElement;
        const vidDur = Math.max(0.1, item.videoDuration ?? el.duration ?? 10);

        if (idx === activeIndex && activeCue) {
          const localTime = Math.max(0, currentTime - activeCue.start);
          const targetVidTime = localTime % vidDur;

          el.loop = true;
          el.muted = !isPlaying || item.videoMuted;
          el.volume = Math.max(0, Math.min(1, item.videoVolume / 100));

          if (isPlaying) {
            const rawDiff = Math.abs(el.currentTime - targetVidTime);
            const wrapDiff = Math.min(rawDiff, Math.abs(vidDur - rawDiff));
            if (wrapDiff > 0.45) {
              try {
                el.currentTime = targetVidTime;
              } catch {
                // ignore seek error
              }
            }
            if (el.paused) {
              el.play().catch(() => {});
            }
          } else {
            if (!el.paused) {
              el.pause();
            }
            if (Math.abs(el.currentTime - targetVidTime) > 0.04) {
              try {
                el.currentTime = targetVidTime;
              } catch {
                // ignore seek error
              }
            }
          }
        } else {
          if (!el.paused) {
            el.pause();
          }
          el.muted = true;
        }
      });
    }, [currentTime, images, isExporting, isPlaying, visualCues]);

    // Stop live playback cleanly when export starts or audio plan changes
    useEffect(() => {
      if (isExporting && isPlaying) {
        stopAudioPreview();
        pauseAllVideos();
        setIsPlaying(false);
      }
    }, [isExporting, isPlaying, pauseAllVideos, stopAudioPreview]);

    useEffect(() => {
      if (isPlaying) {
        stopAudioPreview();
        pauseAllVideos();
        setIsPlaying(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [audioMixPlan, audioMixConfig]);

    useEffect(() => {
      if (currentTime > effectiveDuration) {
        setCurrentTime(0);
      }
    }, [currentTime, effectiveDuration]);

    // Throttled transport sync to parent (for Section 1 video transport strip)
    useEffect(() => {
      if (!onTransportSync) return;
      const now = performance.now();
      if (!isPlaying || now - lastSyncNotifyRef.current > 120) {
        lastSyncNotifyRef.current = now;
        onTransportSync({ isPlaying, currentTime, duration: effectiveDuration });
      }
    }, [currentTime, effectiveDuration, isPlaying, onTransportSync]);

    // Draw current frame whenever parameters, seek tick, or time update
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const info = renderVideoFrame(
        ctx,
        previewDims.w,
        previewDims.h,
        images,
        settings,
        currentTime,
        effectiveDuration,
        audioMixPlan
      );
      setFrameInfo(info);
    }, [
      audioMixPlan,
      currentTime,
      effectiveDuration,
      images,
      previewDims.h,
      previewDims.w,
      settings,
      videoSeekTick,
    ]);

    // Animation loop while playing
    useEffect(() => {
      if (!isPlaying) return;

      let rafId: number;
      let lastPerf = performance.now();

      const loop = (now: number) => {
        const dt = (now - lastPerf) / 1000;
        lastPerf = now;

        if (hasAudio && previewCtxRef.current && mixHandleRef.current) {
          const elapsed =
            previewCtxRef.current.currentTime - mixHandleRef.current.audioCtxStartTime;
          const timelinePos = playStartTimelineRef.current + Math.max(0, elapsed);

          if (timelinePos >= effectiveDuration) {
            stopAudioPreview();
            pauseAllVideos();
            setIsPlaying(false);
            setCurrentTime(0);
            return;
          }
          setCurrentTime(timelinePos);
        } else {
          setCurrentTime((prev) => {
            const next = prev + dt;
            return next >= effectiveDuration ? 0 : next;
          });
        }

        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }, [effectiveDuration, hasAudio, isPlaying, pauseAllVideos, stopAudioPreview]);

    const startPlaybackFrom = useCallback(
      async (startAt: number) => {
        stopAudioPreview();
        const clampedStart = startAt >= effectiveDuration - 0.1 ? 0 : Math.max(0, startAt);
        playStartTimelineRef.current = clampedStart;
        setCurrentTime(clampedStart);

        if (hasAudio) {
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
            const ctx = new AudioCtx();
            previewCtxRef.current = ctx;
            if (ctx.state === 'suspended') {
              await ctx.resume();
            }
            mixHandleRef.current = scheduleAudioMix(
              ctx,
              ctx.destination,
              audioMixPlan,
              audioMixConfig.duckingAmount,
              clampedStart
            );
            setIsPlaying(true);
          } catch {
            stopAudioPreview();
            setIsPlaying(false);
          }
        } else {
          setIsPlaying(true);
        }
      },
      [audioMixConfig.duckingAmount, audioMixPlan, effectiveDuration, hasAudio, stopAudioPreview]
    );

    const togglePlay = useCallback(async () => {
      if (images.length === 0 || isExporting) return;
      if (isPlaying) {
        stopAudioPreview();
        pauseAllVideos();
        setIsPlaying(false);
        return;
      }
      await startPlaybackFrom(currentTime);
    }, [
      currentTime,
      images.length,
      isExporting,
      isPlaying,
      pauseAllVideos,
      startPlaybackFrom,
      stopAudioPreview,
    ]);

    const seekTo = useCallback(
      (sec: number) => {
        const clamped = Math.max(0, Math.min(effectiveDuration, sec));
        setCurrentTime(clamped);
        if (isPlaying) {
          startPlaybackFrom(clamped);
        }
      },
      [effectiveDuration, isPlaying, startPlaybackFrom]
    );

    useImperativeHandle(
      ref,
      () => ({
        togglePlay: () => {
          void togglePlay();
        },
        seekTo,
      }),
      [seekTo, togglePlay]
    );

    const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
      seekTo(Number(e.target.value));
    };

    const handleJumpToTime = (sec: number) => {
      seekTo(sec);
    };

    const handleResetTime = () => {
      stopAudioPreview();
      pauseAllVideos();
      setIsPlaying(false);
      setCurrentTime(0);
    };

    const activeAudioSegs = useMemo(
      () => getActiveTracksAtTime(audioMixPlan, currentTime),
      [audioMixPlan, currentTime]
    );

    const activeMainNames = activeAudioSegs
      .filter((s) => s.role === 'main')
      .map((s) => s.trackName);
    const activeBgNames = activeAudioSegs
      .filter((s) => s.role === 'background')
      .map((s) => s.trackName);

    const activeImageItem = images[frameInfo.currentIndex];
    const activeOrFirstVideo =
      activeImageItem?.mediaType === 'video'
        ? activeImageItem
        : images.find((i) => i.mediaType === 'video');
    const isPortrait = height > width;

    return (
      <div
        ref={stageRef}
        className={`flex flex-col border border-[#F3EFEA]/10 bg-[#191715] ${
          isFullscreen ? 'h-screen w-screen rounded-none' : 'rounded-xl'
        }`}
      >
        {/* Stage Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3EFEA]/10 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-[#A8A095]">
            <span className="font-medium text-[#F3EFEA]">
              Khung xem trước trực tiếp
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {settings.aspectRatio} ({width}×{height})
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono-tabular text-xs text-[#A8A095]">
            {images.length > 0 && (
              <span>
                {activeImageItem?.mediaType === 'video' ? 'Video' : 'Ảnh'}{' '}
                {frameInfo.currentIndex + 1}/{images.length}
                {frameInfo.isTransitioning ? ' (Đang chuyển)' : ''}
              </span>
            )}
            <span>{settings.fps} fps</span>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
              aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-[#F3EFEA]/10 bg-[#121110] text-[#A8A095] hover:border-[#F3EFEA]/25 hover:text-[#F3EFEA] transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Centered Aspect-Ratio Viewport */}
        <div
          className={`flex items-center justify-center bg-[#0E0D0C] ${
            isFullscreen ? 'min-h-0 flex-1 p-4' : 'min-h-[340px] p-5 sm:p-7'
          }`}
        >
          <div
            className="relative flex items-center justify-center overflow-hidden rounded-md border border-[#F3EFEA]/15 bg-[#121110] shadow-2xl transition-[aspect-ratio,width] duration-200"
            style={
              isFullscreen
                ? {
                    aspectRatio: `${width} / ${height}`,
                    height: 'min(100%, 82vh)',
                    maxWidth: '100%',
                  }
                : {
                    aspectRatio: `${width} / ${height}`,
                    width: isPortrait ? 'min(100%, 290px)' : 'min(100%, 680px)',
                    maxHeight: '460px',
                  }
            }
          >
            {images.length > 0 ? (
              <canvas
                ref={canvasRef}
                width={previewDims.w}
                height={previewDims.h}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F3EFEA]/10 bg-[#1E1C19] text-[#A8A095]">
                  <ImageIcon className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#F3EFEA]">
                    Chưa có ảnh hoặc video nền
                  </p>
                  <p className="font-mono-tabular text-xs text-[#A8A095]">
                    {settings.aspectRatio} · {width}×{height} · {settings.fps} fps
                  </p>
                </div>
                {onRequestUploadImage && (
                  <button
                    type="button"
                    onClick={onRequestUploadImage}
                    className="mt-1 rounded-md border border-[#F3EFEA]/15 bg-[#24211D] px-3.5 py-1.5 text-xs font-medium text-[#F3EFEA] hover:bg-[#2E2A25] transition-colors"
                  >
                    Chọn ảnh hoặc video từ máy
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Live Sync Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[#F3EFEA]/10 bg-[#151311] px-4 py-2 text-[11px] text-[#A8A095]">
          <div className="flex min-w-0 items-center gap-2">
            <Music className="h-3.5 w-3.5 shrink-0 text-[#D99B52]" />
            <span className="truncate">
              {activeAudioSegs.length === 0
                ? hasAudio
                  ? 'Đang ở khoảng lặng chuyển tiếp'
                  : activeOrFirstVideo && !activeOrFirstVideo.videoMuted
                    ? `Đang dùng tiếng gốc video (${activeOrFirstVideo.videoVolume}%)`
                    : 'Chưa có âm thanh đang phát'
                : [
                    activeMainNames.length > 0
                      ? `Chính: ${activeMainNames.join(', ')}`
                      : null,
                    activeBgNames.length > 0
                      ? `Nền: ${activeBgNames.join(', ')}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            {activeImageItem?.mediaType === 'video' ? (
              <Film className="h-3.5 w-3.5 shrink-0 text-[#D99B52]" />
            ) : (
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#A8A095]" />
            )}
            <span className="truncate">
              {activeImageItem
                ? `${activeImageItem.mediaType === 'video' ? 'Video' : 'Ảnh'} #${frameInfo.currentIndex + 1}: ${activeImageItem.name}${
                    frameInfo.anchorLabel ? ` (${frameInfo.anchorLabel})` : ''
                  }`
                : 'Chưa có tệp nền'}
            </span>
          </div>
        </div>

        {/* Mini Visual Timeline Markers */}
        {(audioMixPlan.segments.length > 0 || visualCues.length > 1) && (
          <div className="space-y-1.5 border-t border-[#F3EFEA]/10 bg-[#121110] px-4 py-2.5">
            {audioMixPlan.segments.length > 0 && (
              <div className="relative h-4 w-full overflow-hidden rounded bg-[#1E1C19]">
                {audioMixPlan.segments.map((seg) => {
                  const leftPct = (seg.timelineStart / effectiveDuration) * 100;
                  const widthPct = Math.max(
                    0.8,
                    ((seg.timelineEnd - seg.timelineStart) / effectiveDuration) * 100
                  );
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => handleJumpToTime(seg.timelineStart)}
                      title={`${seg.trackName} (${formatTime(seg.timelineStart)} – ${formatTime(seg.timelineEnd)})`}
                      className={`absolute top-0.5 bottom-0.5 truncate rounded-sm px-1 text-left text-[9px] leading-3 transition-opacity hover:opacity-100 ${
                        seg.role === 'main'
                          ? 'bg-[#D99B52]/75 text-[#121110] font-medium'
                          : 'bg-[#F3EFEA]/18 text-[#E2DDD6]'
                      }`}
                      style={{
                        left: `${leftPct}%`,
                        width: `${Math.min(100 - leftPct, widthPct)}%`,
                      }}
                    >
                      {seg.trackName}
                    </button>
                  );
                })}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white"
                  style={{
                    left: `${Math.min(100, (currentTime / effectiveDuration) * 100)}%`,
                  }}
                />
              </div>
            )}

            {visualCues.length > 1 && (
              <div className="relative h-3.5 w-full overflow-hidden rounded bg-[#1E1C19]">
                {visualCues.map((cue, cIdx) => {
                  const leftPct = (cue.start / effectiveDuration) * 100;
                  const widthPct = Math.max(
                    1,
                    ((cue.end - cue.start) / effectiveDuration) * 100
                  );
                  return (
                    <button
                      key={`${cue.imageIndex}-${cIdx}`}
                      type="button"
                      disabled={isExporting}
                      onClick={() => handleJumpToTime(cue.start)}
                      title={`Mục #${cue.imageIndex + 1} (${formatTime(cue.start)} – ${formatTime(cue.end)})`}
                      className={`absolute top-0 bottom-0 truncate border-r border-[#121110] px-1 text-left font-mono-tabular text-[9px] leading-[14px] ${
                        frameInfo.currentIndex === cue.imageIndex
                          ? 'bg-[#3C352E] text-[#F3EFEA]'
                          : 'bg-[#25221E] text-[#A8A095] hover:text-[#F3EFEA]'
                      }`}
                      style={{
                        left: `${leftPct}%`,
                        width: `${Math.min(100 - leftPct, widthPct)}%`,
                      }}
                    >
                      #{cue.imageIndex + 1}
                    </button>
                  );
                })}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#D99B52]"
                  style={{
                    left: `${Math.min(100, (currentTime / effectiveDuration) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* Transport, Timeline & Quick Original Video Audio Bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-t border-[#F3EFEA]/10 px-4 py-3">
          <button
            type="button"
            disabled={images.length === 0 || isExporting}
            onClick={togglePlay}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#2B2723] px-3 text-xs font-medium text-[#F3EFEA] hover:bg-[#38332E] disabled:cursor-not-allowed disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Tạm dừng
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Xem thử
              </>
            )}
          </button>

          <button
            type="button"
            disabled={images.length === 0 || isExporting || currentTime === 0}
            onClick={handleResetTime}
            title="Về đầu video"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#F3EFEA]/10 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA] disabled:opacity-35 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <input
            type="range"
            min={0}
            max={effectiveDuration}
            step={0.05}
            disabled={images.length === 0 || isExporting}
            value={currentTime}
            onChange={handleScrub}
            aria-label="Thanh thời gian xem trước"
            className="studio-slider min-w-[120px] flex-1 disabled:opacity-40"
          />

          <span className="font-mono-tabular shrink-0 text-xs text-[#A8A095]">
            {formatTime(currentTime)} / {formatTime(effectiveDuration)}
          </span>

          {activeOrFirstVideo && onUpdateMedia && (
            <div className="flex shrink-0 items-center gap-2 border-l border-[#F3EFEA]/10 pl-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() =>
                  onUpdateMedia(activeOrFirstVideo.id, {
                    videoMuted: !activeOrFirstVideo.videoMuted,
                  })
                }
                title={
                  activeOrFirstVideo.videoMuted
                    ? 'Bật âm thanh gốc video'
                    : 'Tắt tiếng gốc video'
                }
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activeOrFirstVideo.videoMuted
                    ? 'border-[#F3EFEA]/15 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA]'
                    : 'border-[#D99B52]/40 bg-[#D99B52]/12 text-[#D99B52]'
                }`}
              >
                {activeOrFirstVideo.videoMuted ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    Tắt tiếng gốc
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    Tiếng gốc
                  </>
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={isExporting || activeOrFirstVideo.videoMuted}
                value={activeOrFirstVideo.videoMuted ? 0 : activeOrFirstVideo.videoVolume}
                onChange={(e) =>
                  onUpdateMedia(activeOrFirstVideo.id, {
                    videoVolume: Number(e.target.value),
                    videoMuted: Number(e.target.value) === 0,
                  })
                }
                aria-label="Âm lượng gốc video"
                className="studio-slider w-20 disabled:opacity-35"
              />
              <span className="font-mono-tabular w-8 text-right text-[11px] text-[#A8A095]">
                {activeOrFirstVideo.videoMuted ? 0 : activeOrFirstVideo.videoVolume}%
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }
);

PreviewStage.displayName = 'PreviewStage';
