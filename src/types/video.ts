export type AspectRatioKey = '16:9' | '9:16';
export type ResolutionTier = '720p' | '1080p';
export type ExportFps = 24 | 30;

export interface ResolutionDimensions {
  width: number;
  height: number;
  label: string;
}

export const ASPECT_RATIO_CONFIG: Record<
  AspectRatioKey,
  {
    label: string;
    platformHint: string;
    resolutions: Record<ResolutionTier, ResolutionDimensions>;
  }
> = {
  '16:9': {
    label: '16:9',
    platformHint: 'Video kể chuyện dài',
    resolutions: {
      '1080p': { width: 1920, height: 1080, label: '1920 × 1080' },
      '720p': { width: 1280, height: 720, label: '1280 × 720' },
    },
  },
  '9:16': {
    label: '9:16',
    platformHint: 'YouTube Shorts chữa lành',
    resolutions: {
      '1080p': { width: 1080, height: 1920, label: '1080 × 1920' },
      '720p': { width: 720, height: 1280, label: '720 × 1280' },
    },
  },
};

export type ImageFitMode = 'cover' | 'contain';
export type ContainBackgroundMode = 'blur' | 'dark';
export type MotionEffect = 'zoom_in' | 'zoom_out' | 'pan_horizontal';
export type TransitionStyle = 'dissolve' | 'dip_dark' | 'slide_zoom';
export type SlideTimingMode = 'auto' | 'custom' | 'audio-track' | 'time-range';
export type OverlayPosition = 'top' | 'center' | 'bottom';

export interface HealingFilterConfig {
  brightnessEnabled: boolean;
  brightness: number; // 65..110 (%)
  warmthEnabled: boolean;
  warmth: number; // 0..100 (%)
  vignetteEnabled: boolean;
  vignette: number; // 0..75 (%)
}

export type MediaType = 'image' | 'video';

export type SunPreset =
  | 'window_grid'
  | 'cross_sunbeams'
  | 'golden_flare'
  | 'canopy_rays'
  | 'soft_morning';

export interface AmbientEffectsConfig {
  // Independent warm floating fireflies/dust
  dustEnabled: boolean;
  dustOpacity: number; // 15..100 (%)
  // Heavy cinematic 3-layer rain
  rainEnabled: boolean;
  rainOpacity: number; // 15..100 (%)
  rainDensity: number; // 20..100 (%)
  rainWindAngle: number; // -35..35 degrees
  rainSharpness: number; // 20..100 (%)
  rainMist: number; // 0..100 (%)
  // Golden sunlight presets (Window Grid, Cross Sunbeams, Golden Flare, Canopy Rays, Soft Morning)
  sunEnabled: boolean;
  sunPreset: SunPreset;
  sunIntensity: number; // 15..100 (%)
  sunAngle: number; // 0..100 (left to right sky/ray direction)
  sunWarmth: number; // 0..100 (%)
  sunShadowSharpness: number; // 15..100 (%)
  sunSpread: number; // 20..100 (%)
  sunFlare: number; // 0..100 (%)
  sunDust: number; // 0..100 (%)
}

export interface TextOverlayConfig {
  enabled: boolean;
  text: string;
  position: OverlayPosition;
  fontSize: 'small' | 'medium' | 'large';
  fontStyle: 'serif' | 'sans';
  backdropEnabled: boolean;
  backdropOpacity: number; // 10..90 (%)
  textColor: string;
}

export interface UploadedImageItem {
  id: string;
  mediaType: MediaType;
  file: File;
  name: string;
  url: string;
  thumbnailUrl?: string;
  width: number;
  height: number;
  durationSeconds: number;
  anchorStartSeconds: number;
  anchorEndSeconds: number;
  imageElement?: HTMLImageElement;
  videoElement?: HTMLVideoElement;
  videoDuration?: number;
  hasOriginalAudio?: boolean;
  videoAudioBuffer?: AudioBuffer | null;
  videoMuted: boolean;
  videoVolume: number; // 0..100 (%)
  blurCanvas: HTMLCanvasElement;
}

export type AudioTrackRole = 'main' | 'background';
export type AudioMixingMode = 'layer' | 'sequential';

export interface AudioTrackItem {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  url: string;
  duration: number;
  audioBuffer: AudioBuffer;
  role: AudioTrackRole;
  enabled: boolean;
  volume: number; // 0..150 (%)
  startOffsetSeconds: number;
  loopToProjectEnd: boolean;
  anchoredImageId: string | null;
}

export interface AudioMixConfig {
  mode: AudioMixingMode;
  gapSeconds: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  crossfadeSeconds: number;
  microFadeMs: number;
  duckingEnabled: boolean;
  duckingAmount: number;
}

export interface RenderSettings {
  aspectRatio: AspectRatioKey;
  resolutionTier: ResolutionTier;
  fps: ExportFps;
  fitMode: ImageFitMode;
  cropX: number;
  cropY: number;
  containBackground: ContainBackgroundMode;
  motionEnabled: boolean;
  motionEffect: MotionEffect;
  crossfadeEnabled: boolean;
  transitionStyle: TransitionStyle;
  transitionDuration: number;
  timingMode: SlideTimingMode;
  filters: HealingFilterConfig;
  ambient: AmbientEffectsConfig;
  overlay: TextOverlayConfig;
}

export interface VideoFormatOption {
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
  shortName: string;
  codecDescription: string;
}

export type ExportStatus = 'idle' | 'preparing' | 'rendering' | 'completed' | 'error';

export interface ExportedVideoResult {
  url: string;
  blob: Blob;
  sizeBytes: number;
  mimeType: string;
  extension: 'mp4' | 'webm';
  duration: number;
  width: number;
  height: number;
  fps: ExportFps;
  filename: string;
}
