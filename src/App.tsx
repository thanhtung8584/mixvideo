import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film } from 'lucide-react';
import { AudioMixerSection } from './components/AudioMixerSection';
import { ExportPanel } from './components/ExportPanel';
import { FormatAndStyleSection } from './components/FormatAndStyleSection';
import { MediaUploadSection } from './components/MediaUploadSection';
import { PreviewStage, PreviewTransportHandle } from './components/PreviewStage';
import { useVideoExporter } from './hooks/useVideoExporter';
import {
  ASPECT_RATIO_CONFIG,
  AudioMixConfig,
  AudioTrackItem,
  RenderSettings,
  UploadedImageItem,
  VideoFormatOption,
} from './types/video';
import { buildAudioMixPlan, decodeAudioFile } from './utils/audioMixer';
import { computeProjectDuration, loadMediaAsset } from './utils/canvasRenderer';
import { getSupportedVideoFormats } from './utils/formatters';

const DEFAULT_SETTINGS: RenderSettings = {
  aspectRatio: '16:9',
  resolutionTier: '1080p',
  fps: 24,
  fitMode: 'cover',
  cropX: 50,
  cropY: 50,
  containBackground: 'blur',
  motionEnabled: true,
  motionEffect: 'zoom_in',
  crossfadeEnabled: true,
  transitionStyle: 'dissolve',
  transitionDuration: 1.2,
  timingMode: 'auto',
  filters: {
    brightnessEnabled: true,
    brightness: 94,
    warmthEnabled: true,
    warmth: 25,
    vignetteEnabled: true,
    vignette: 28,
  },
  ambient: {
    dustEnabled: false,
    dustOpacity: 60,
    rainEnabled: false,
    rainOpacity: 65,
    rainDensity: 55,
    rainWindAngle: 10,
    rainSharpness: 75,
    rainMist: 30,
    sunEnabled: false,
    sunPreset: 'window_grid',
    sunIntensity: 65,
    sunAngle: 22,
    sunWarmth: 62,
    sunShadowSharpness: 75,
    sunSpread: 60,
    sunFlare: 55,
    sunDust: 50,
  },
  overlay: {
    enabled: false,
    text: '',
    position: 'bottom',
    fontSize: 'medium',
    fontStyle: 'serif',
    backdropEnabled: true,
    backdropOpacity: 50,
    textColor: '#F3EFEA',
  },
};

const DEFAULT_AUDIO_MIX_CONFIG: AudioMixConfig = {
  mode: 'layer',
  gapSeconds: 0.6,
  fadeInSeconds: 0.4,
  fadeOutSeconds: 0.6,
  crossfadeSeconds: 0.5,
  microFadeMs: 50,
  duckingEnabled: true,
  duckingAmount: 55,
};

export default function App() {
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [audioTracks, setAudioTracks] = useState<AudioTrackItem[]>([]);
  const [audioMixConfig, setAudioMixConfig] = useState<AudioMixConfig>(
    DEFAULT_AUDIO_MIX_CONFIG
  );
  const [isDecodingAudio, setIsDecodingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [settings, setSettings] = useState<RenderSettings>(DEFAULT_SETTINGS);
  const [transportState, setTransportState] = useState({
    isPlaying: false,
    currentTime: 0,
    duration: 8,
  });

  const supportedFormats = useMemo(() => getSupportedVideoFormats(), []);
  const [selectedFormat, setSelectedFormat] = useState<VideoFormatOption | null>(
    () => supportedFormats[0] ?? null
  );

  const quickImageInputRef = useRef<HTMLInputElement>(null);
  const previewTransportRef = useRef<PreviewTransportHandle>(null);
  const imagesRef = useRef<UploadedImageItem[]>([]);
  const tracksRef = useRef<AudioTrackItem[]>([]);

  imagesRef.current = images;
  tracksRef.current = audioTracks;

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((item) => {
        if (item.videoElement) {
          item.videoElement.pause();
          item.videoElement.src = '';
        }
        URL.revokeObjectURL(item.url);
      });
      tracksRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  const audioMixPlan = useMemo(
    () => buildAudioMixPlan(audioTracks, audioMixConfig),
    [audioMixConfig, audioTracks]
  );

  const primaryTitleHint = useMemo(() => {
    const firstMain = audioTracks.find((t) => t.enabled && t.role === 'main');
    const firstActive = audioTracks.find((t) => t.enabled);
    return (firstMain ?? firstActive)?.name ?? 'video-chua-lanh';
  }, [audioTracks]);

  const currentResolution = useMemo(() => {
    return ASPECT_RATIO_CONFIG[settings.aspectRatio].resolutions[
      settings.resolutionTier
    ];
  }, [settings.aspectRatio, settings.resolutionTier]);

  const {
    status,
    progress,
    elapsedSeconds,
    errorMessage,
    exportedVideo,
    startExport,
    cancelExport,
    clearExportedVideo,
  } = useVideoExporter({
    images,
    audioMixPlan,
    audioMixConfig,
    primaryTitleHint,
    settings,
    width: currentResolution.width,
    height: currentResolution.height,
    selectedFormat,
  });

  const isExporting = status === 'preparing' || status === 'rendering';

  const handleUpdateSettings = useCallback((patch: Partial<RenderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateMixConfig = useCallback((patch: Partial<AudioMixConfig>) => {
    setAudioMixConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddImages = useCallback(async (fileList: FileList | File[]) => {
    setImageError(null);
    const files = Array.from(fileList);
    const validFiles = files.filter(
      (f) =>
        /\.(jpe?g|png|webp|mp4|webm|mov|m4v)$/i.test(f.name) ||
        [
          'image/jpeg',
          'image/png',
          'image/webp',
          'video/mp4',
          'video/webm',
          'video/quicktime',
        ].includes(f.type) ||
        f.type.startsWith('image/') ||
        f.type.startsWith('video/')
    );

    if (validFiles.length === 0) {
      setImageError(
        'Chỉ hỗ trợ định dạng ảnh (JPG, PNG, WEBP) hoặc video (MP4, WEBM, MOV).'
      );
      return;
    }

    try {
      const existingCount = imagesRef.current.length;
      const loaded = await Promise.all(
        validFiles.map((file, idx) => {
          const start = (existingCount + idx) * 12;
          return loadMediaAsset(file, 12, start, start + 12);
        })
      );
      setImages((prev) => [...prev, ...loaded]);
      if (validFiles.length < files.length) {
        setImageError('Một số tệp không đúng định dạng ảnh/video đã được bỏ qua.');
      }
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : 'Không thể tải tệp media lên.'
      );
    }
  }, []);

  const handleRemoveImage = useCallback((id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        if (target.videoElement) {
          target.videoElement.pause();
          target.videoElement.src = '';
        }
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((i) => i.id !== id);
    });
    // Also unlink any audio track anchored to this image
    setAudioTracks((prev) =>
      prev.map((t) =>
        t.anchoredImageId === id ? { ...t, anchoredImageId: null } : t
      )
    );
  }, []);

  const handleMoveImage = useCallback((index: number, direction: -1 | 1) => {
    setImages((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  }, []);

  const handleUpdateImage = useCallback(
    (id: string, patch: Partial<UploadedImageItem>) => {
      setImages((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const handleAddAudioTracks = useCallback(
    async (fileList: FileList | File[]) => {
      setAudioError(null);
      const files = Array.from(fileList);
      const validFiles = files.filter((file) => {
        const isValidExt = /\.(mp3|wav|m4a|ogg)$/i.test(file.name);
        const isValidMime = [
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/x-wav',
          'audio/mp4',
          'audio/x-m4a',
          'audio/aac',
          'audio/ogg',
          'application/ogg',
        ].includes(file.type);
        return isValidExt || isValidMime;
      });

      if (validFiles.length === 0) {
        setAudioError(
          'Vui lòng chọn tệp âm thanh định dạng MP3, WAV, M4A hoặc OGG.'
        );
        return;
      }

      setIsDecodingAudio(true);
      const createdTracks: AudioTrackItem[] = [];
      let hadDecodeFail = false;

      // Compute starting cursor for new main tracks in layer mode
      const currentMainEnd = tracksRef.current
        .filter((t) => t.enabled && t.role === 'main')
        .reduce(
          (maxEnd, t) => Math.max(maxEnd, (t.startOffsetSeconds || 0) + t.duration),
          0
        );
      let nextMainCursor = currentMainEnd > 0 ? currentMainEnd + 0.6 : 0;

      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        let url = '';
        try {
          const decoded = await decodeAudioFile(file);
          url = URL.createObjectURL(file);

          // Heuristic default role: if name suggests ambient/bgm/rain/nhac nen -> background, else main (if none yet)
          const lower = file.name.toLowerCase();
          const looksLikeBackground =
            /(nhac|nen|bgm|rain|mua|suoi|ambient|lofi|piano|sleep|chua-lanh|relax)/.test(
              lower
            );
          const role = looksLikeBackground ? 'background' : 'main';

          const startOffsetSeconds = role === 'main' ? Number(nextMainCursor.toFixed(1)) : 0;
          if (role === 'main') {
            nextMainCursor = startOffsetSeconds + decoded.duration + 0.6;
          }

          createdTracks.push({
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            file,
            name: file.name,
            sizeBytes: file.size,
            url,
            duration: decoded.duration,
            audioBuffer: decoded.audioBuffer,
            role,
            enabled: true,
            volume: role === 'background' ? 45 : 100,
            startOffsetSeconds,
            loopToProjectEnd: role === 'background',
            anchoredImageId: null,
          });
        } catch {
          if (url) URL.revokeObjectURL(url);
          hadDecodeFail = true;
        }
      }

      if (createdTracks.length > 0) {
        setAudioTracks((prev) => [...prev, ...createdTracks]);
      }

      if (hadDecodeFail || validFiles.length < files.length) {
        setAudioError(
          'Một số tệp âm thanh không giải mã được hoặc sai định dạng đã bị bỏ qua.'
        );
      }

      setIsDecodingAudio(false);
    },
    []
  );

  const handleRemoveTrack = useCallback((id: string) => {
    setAudioTracks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  const handleMoveTrack = useCallback((index: number, direction: -1 | 1) => {
    setAudioTracks((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  }, []);

  const handleUpdateTrack = useCallback(
    (id: string, patch: Partial<AudioTrackItem>) => {
      setAudioTracks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
      );
    },
    []
  );

  const handleAutoStackMainTracks = useCallback(() => {
    const gap = Math.max(0, audioMixConfig.gapSeconds);
    let cursor = 0;
    setAudioTracks((prev) =>
      prev.map((t) => {
        if (!t.enabled || t.role !== 'main') return t;
        const start = Number(cursor.toFixed(1));
        cursor = start + t.duration + gap;
        return { ...t, startOffsetSeconds: start };
      })
    );
  }, [audioMixConfig.gapSeconds]);

  const handleAutoFillTimeRangesFromAudio = useCallback(() => {
    const segs = audioMixPlan.segments.filter((s) => s.role === 'main');
    const sourceSegs = segs.length > 0 ? segs : audioMixPlan.segments;
    if (sourceSegs.length === 0 || images.length === 0) return;

    setImages((prev) =>
      prev.map((img, idx) => {
        const seg = sourceSegs[idx];
        if (seg) {
          return {
            ...img,
            anchorStartSeconds: Math.round(seg.timelineStart),
            anchorEndSeconds: Math.max(
              Math.round(seg.timelineStart) + 1,
              Math.round(seg.timelineEnd)
            ),
          };
        }
        return img;
      })
    );
  }, [audioMixPlan.segments, images.length]);

  const hasActiveAudio =
    audioMixPlan.segments.length > 0 && audioMixPlan.totalDuration > 0.1;
  const videoItems = useMemo(
    () => images.filter((item) => item.mediaType === 'video'),
    [images]
  );
  const hasVideoMedia = videoItems.length > 0;
  const projectDuration = useMemo(
    () => computeProjectDuration(images, audioMixPlan, settings.timingMode),
    [audioMixPlan, images, settings.timingMode]
  );

  const videoAudioSummary = useMemo(() => {
    if (!hasVideoMedia) return null;
    const unmuted = videoItems.filter((v) => !v.videoMuted && v.videoVolume > 0);
    if (unmuted.length === 0) {
      return hasActiveAudio
        ? 'Âm thanh gốc video: Đã tắt tiếng (chỉ giữ nhạc/giọng nền)'
        : 'Âm thanh gốc video: Đã tắt tiếng (xuất video không tiếng)';
    }
    const maxVol = Math.max(...unmuted.map((v) => v.videoVolume));
    return hasActiveAudio
      ? `Âm thanh gốc video: Sẽ trộn cùng âm thanh nền (${maxVol}%)`
      : `Âm thanh gốc video: Giữ nguyên tiếng gốc (${maxVol}%)`;
  }, [hasActiveAudio, hasVideoMedia, videoItems]);

  const canQuickExport =
    images.length > 0 &&
    (hasActiveAudio || hasVideoMedia) &&
    Boolean(selectedFormat) &&
    !isExporting;

  return (
    <div className="min-h-screen bg-[#121110] text-[#F3EFEA]">
      <input
        ref={quickImageInputRef}
        type="file"
        accept="image/*,video/*,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,.m4v"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleAddImages(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Bar */}
      <header className="border-b border-[#F3EFEA]/10 bg-[#121110]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          <span className="text-base font-bold tracking-tight text-[#F3EFEA] whitespace-nowrap shrink-0">
            Ghép Video Chữa Lành
          </span>

          <div className="hidden md:flex items-center gap-4 text-xs text-[#A8A095]">
            <span className="whitespace-nowrap">Ảnh tĩnh &amp; Video nền</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Đa âm thanh Chính / Nền</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular whitespace-nowrap">
              {currentResolution.width}×{currentResolution.height} · {settings.fps} fps
            </span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              disabled={!canQuickExport}
              onClick={startExport}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D99B52] px-4 py-2 text-xs font-semibold text-[#121110] hover:bg-[#E2AA66] disabled:cursor-not-allowed disabled:bg-[#F3EFEA]/10 disabled:text-[#6E675F] transition-colors whitespace-nowrap shrink-0"
            >
              <Film className="h-3.5 w-3.5" />
              {isExporting ? 'Đang xuất video...' : 'Xuất video'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace: Left Settings Rail + Right Live Preview */}
      <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[470px_minmax(0,1fr)]">
        <aside className="space-y-6 rounded-xl border border-[#F3EFEA]/10 bg-[#161412] p-5">
          <MediaUploadSection
            images={images}
            totalAudioDuration={audioMixPlan.totalDuration}
            hasAudioTracks={hasActiveAudio}
            onAddImages={handleAddImages}
            onRemoveImage={handleRemoveImage}
            onMoveImage={handleMoveImage}
            onUpdateImage={handleUpdateImage}
            onAutoFillTimeRangesFromAudio={handleAutoFillTimeRangesFromAudio}
            imageError={imageError}
            timingMode={settings.timingMode}
            onChangeTimingMode={(mode) => handleUpdateSettings({ timingMode: mode })}
            transportState={transportState}
            onTogglePlay={() => previewTransportRef.current?.togglePlay()}
            onSeekTime={(sec) => previewTransportRef.current?.seekTo(sec)}
            disabled={isExporting}
          />

          <div className="border-t border-[#F3EFEA]/10" />

          <AudioMixerSection
            tracks={audioTracks}
            mixConfig={audioMixConfig}
            mixPlan={audioMixPlan}
            images={images}
            slideTimingMode={settings.timingMode}
            isDecodingAudio={isDecodingAudio}
            audioError={audioError}
            onAddTracks={handleAddAudioTracks}
            onRemoveTrack={handleRemoveTrack}
            onMoveTrack={handleMoveTrack}
            onUpdateTrack={handleUpdateTrack}
            onUpdateMixConfig={handleUpdateMixConfig}
            onAutoStackMainTracks={handleAutoStackMainTracks}
            onEnableAudioAnchorMode={() =>
              handleUpdateSettings({ timingMode: 'audio-track' })
            }
            disabled={isExporting}
          />

          <div className="border-t border-[#F3EFEA]/10" />

          <FormatAndStyleSection
            settings={settings}
            hasMultipleImages={images.length > 1}
            onUpdateSettings={handleUpdateSettings}
            disabled={isExporting}
          />
        </aside>

        <div className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
          <PreviewStage
            ref={previewTransportRef}
            images={images}
            audioMixPlan={audioMixPlan}
            audioMixConfig={audioMixConfig}
            settings={settings}
            width={currentResolution.width}
            height={currentResolution.height}
            isExporting={isExporting}
            onRequestUploadImage={() => quickImageInputRef.current?.click()}
            onUpdateMedia={handleUpdateImage}
            onTransportSync={setTransportState}
          />

          <ExportPanel
            supportedFormats={supportedFormats}
            selectedFormat={selectedFormat}
            onSelectFormat={setSelectedFormat}
            hasImages={images.length > 0}
            hasAudio={hasActiveAudio}
            hasVideoMedia={hasVideoMedia}
            videoAudioSummary={videoAudioSummary}
            audioDuration={projectDuration}
            width={currentResolution.width}
            height={currentResolution.height}
            fps={settings.fps}
            status={status}
            progress={progress}
            elapsedSeconds={elapsedSeconds}
            errorMessage={errorMessage}
            exportedVideo={exportedVideo}
            onStartExport={startExport}
            onCancelExport={cancelExport}
            onResetExport={clearExportedVideo}
          />
        </div>
      </main>
    </div>
  );
}
