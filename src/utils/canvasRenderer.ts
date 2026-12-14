import {
  AmbientEffectsConfig,
  HealingFilterConfig,
  MotionEffect,
  RenderSettings,
  SlideTimingMode,
  SunPreset,
  TextOverlayConfig,
  TransitionStyle,
  UploadedImageItem,
} from '../types/video';
import { AudioMixPlan, tryDecodeVideoAudio } from './audioMixer';

let liveBlurScratch: HTMLCanvasElement | null = null;

function getLiveBlurScratch(): HTMLCanvasElement {
  if (!liveBlurScratch) {
    liveBlurScratch = document.createElement('canvas');
  }
  return liveBlurScratch;
}

export function createBlurredBackdrop(
  source: HTMLImageElement | HTMLVideoElement,
  srcWidth: number,
  srcHeight: number,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const maxDim = 200;
  const ratio = Math.max(1, srcWidth) / Math.max(1, srcHeight);
  const w = ratio >= 1 ? maxDim : Math.max(40, Math.round(maxDim * ratio));
  const h = ratio >= 1 ? Math.max(40, Math.round(maxDim / ratio)) : maxDim;

  const canvas = targetCanvas ?? document.createElement('canvas');
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (typeof ctx.filter === 'string') {
    ctx.filter = 'blur(16px) brightness(0.68)';
    ctx.drawImage(source, -18, -18, w + 36, h + 36);
    ctx.filter = 'none';
  } else {
    const tiny = document.createElement('canvas');
    tiny.width = Math.max(16, Math.round(w / 8));
    tiny.height = Math.max(16, Math.round(h / 8));
    const tCtx = tiny.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(source, 0, 0, tiny.width, tiny.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tiny, 0, 0, w, h);
    } else {
      ctx.drawImage(source, 0, 0, w, h);
    }
    ctx.fillStyle = 'rgba(12, 11, 10, 0.32)';
    ctx.fillRect(0, 0, w, h);
  }

  return canvas;
}

function isVideoFile(file: File): boolean {
  return (
    file.type.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v)$/i.test(file.name)
  );
}

export async function loadMediaAsset(
  file: File,
  defaultDurationSeconds = 12,
  defaultStart = 0,
  defaultEnd = 12
): Promise<UploadedImageItem> {
  const url = URL.createObjectURL(file);

  if (isVideoFile(file)) {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.loop = true;

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const cleanup = () => {
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('canplay', onReady);
          video.removeEventListener('error', onError);
        };
        const onReady = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const onError = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(`Không thể đọc video "${file.name}". Định dạng hoặc codec không được trình duyệt hỗ trợ.`));
        };
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('canplay', onReady);
        video.addEventListener('error', onError);
        video.src = url;
        video.load();
      });

      const rawDur =
        Number.isFinite(video.duration) && video.duration > 0.1
          ? video.duration
          : 10;

      // Ensure first frame is painted for instant preview & thumbnail
      if (rawDur > 0.2) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 450);
          const onSeeked = () => {
            window.clearTimeout(timer);
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          try {
            video.currentTime = Math.min(0.08, rawDur * 0.05);
          } catch {
            window.clearTimeout(timer);
            video.removeEventListener('seeked', onSeeked);
            resolve();
          }
        });
      }

      const vw = Math.max(1, video.videoWidth || 1280);
      const vh = Math.max(1, video.videoHeight || 720);
      const blurCanvas = createBlurredBackdrop(video, vw, vh);

      let thumbnailUrl: string | undefined;
      try {
        const thumbMax = 320;
        const ratio = vw / vh;
        const tw = ratio >= 1 ? thumbMax : Math.max(60, Math.round(thumbMax * ratio));
        const th = ratio >= 1 ? Math.max(60, Math.round(thumbMax / ratio)) : thumbMax;
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = tw;
        thumbCanvas.height = th;
        const tCtx = thumbCanvas.getContext('2d');
        if (tCtx) {
          tCtx.drawImage(video, 0, 0, tw, th);
          thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);
        }
      } catch {
        thumbnailUrl = undefined;
      }

      // Reset to 0
      try {
        video.currentTime = 0;
      } catch {
        // ignore seek error
      }

      const videoAudioBuffer = await tryDecodeVideoAudio(file);
      const videoMeta = video as unknown as {
        mozHasAudio?: boolean;
        audioTracks?: { length: number };
      };
      const hasOriginalAudio =
        videoAudioBuffer !== null ||
        Boolean(videoMeta.mozHasAudio) ||
        Boolean(videoMeta.audioTracks && videoMeta.audioTracks.length > 0);

      const durRounded = Math.max(1, Math.round(rawDur));

      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        mediaType: 'video',
        file,
        name: file.name,
        url,
        thumbnailUrl,
        width: vw,
        height: vh,
        durationSeconds: durRounded,
        anchorStartSeconds: defaultStart,
        anchorEndSeconds: Math.max(defaultStart + 1, defaultStart + durRounded),
        videoElement: video,
        videoDuration: rawDur,
        hasOriginalAudio,
        videoAudioBuffer,
        videoMuted: false,
        videoVolume: 100,
        blurCanvas,
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  const img = new Image();
  img.decoding = 'async';

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Không thể đọc ảnh "${file.name}".`));
      img.src = url;
    });
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }

  const blurCanvas = createBlurredBackdrop(img, img.naturalWidth, img.naturalHeight);

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    mediaType: 'image',
    file,
    name: file.name,
    url,
    width: img.naturalWidth,
    height: img.naturalHeight,
    durationSeconds: defaultDurationSeconds,
    anchorStartSeconds: defaultStart,
    anchorEndSeconds: defaultEnd,
    imageElement: img,
    videoMuted: true,
    videoVolume: 100,
    blurCanvas,
  };
}

export const loadImageAsset = loadMediaAsset;

export function computeProjectDuration(
  images: UploadedImageItem[],
  audioMixPlan: AudioMixPlan,
  timingMode: SlideTimingMode
): number {
  if (audioMixPlan.segments.length > 0 && audioMixPlan.totalDuration > 0.1) {
    return Math.max(0.5, audioMixPlan.totalDuration);
  }
  const hasVideo = images.some((item) => item.mediaType === 'video');
  if (hasVideo) {
    if (images.length === 1) {
      return Math.max(1, images[0].videoDuration ?? images[0].durationSeconds ?? 10);
    }
    if (timingMode === 'custom') {
      const sum = images.reduce(
        (acc, item) => acc + Math.max(1, item.durationSeconds || 1),
        0
      );
      return Math.max(2, sum);
    }
    if (timingMode === 'time-range') {
      const maxEnd = images.reduce(
        (max, item) => Math.max(max, item.anchorEndSeconds || 0),
        0
      );
      if (maxEnd > 1) return maxEnd;
    }
    const total = images.reduce(
      (acc, item) =>
        acc +
        (item.mediaType === 'video'
          ? Math.max(1, item.videoDuration ?? item.durationSeconds ?? 10)
          : 6),
      0
    );
    return Math.max(2, total);
  }

  if (images.length > 1 && timingMode === 'custom') {
    const sum = images.reduce(
      (acc, img) => acc + Math.max(1, img.durationSeconds || 1),
      0
    );
    return Math.max(4, sum);
  }
  return Math.max(8, images.length * 6);
}

export interface VisualCue {
  imageIndex: number;
  start: number;
  end: number;
  anchorLabel?: string;
}

export interface SlideAtTime {
  currentIndex: number;
  nextIndex: number;
  slideProgress: number;
  transitionProgress: number;
  slideDuration: number;
  anchorLabel?: string;
}

export function buildVisualCues(
  images: UploadedImageItem[],
  totalDuration: number,
  timingMode: SlideTimingMode,
  audioPlan?: AudioMixPlan
): VisualCue[] {
  const count = images.length;
  if (count === 0) return [];
  const safeTotal = Math.max(0.5, totalDuration);

  if (count === 1) {
    return [{ imageIndex: 0, start: 0, end: safeTotal }];
  }

  if (timingMode === 'audio-track' && audioPlan && audioPlan.segments.length > 0) {
    const mainSegs = audioPlan.segments.filter((s) => s.role === 'main');
    const sourceSegs =
      mainSegs.some((s) => s.anchoredImageId) || mainSegs.length > 0
        ? mainSegs
        : audioPlan.segments;

    const anchoredCues: VisualCue[] = [];
    for (let i = 0; i < sourceSegs.length; i++) {
      const seg = sourceSegs[i];
      const matchedIdx = seg.anchoredImageId
        ? images.findIndex((img) => img.id === seg.anchoredImageId)
        : -1;
      const fallbackIdx = i % count;
      const imageIndex = matchedIdx >= 0 ? matchedIdx : fallbackIdx;

      anchoredCues.push({
        imageIndex,
        start: seg.timelineStart,
        end: seg.timelineEnd,
        anchorLabel:
          matchedIdx >= 0
            ? `Neo theo: ${seg.trackName}`
            : `Tự động theo: ${seg.trackName}`,
      });
    }

    if (anchoredCues.length > 0) {
      anchoredCues.sort((a, b) => a.start - b.start);
      const normalized: VisualCue[] = [];
      for (let i = 0; i < anchoredCues.length; i++) {
        const cur = { ...anchoredCues[i] };
        if (i === 0 && cur.start > 0) {
          cur.start = 0;
        }
        const next = anchoredCues[i + 1];
        if (next) {
          cur.end = Math.max(cur.end, next.start);
        } else {
          cur.end = Math.max(cur.end, safeTotal);
        }
        if (cur.end > cur.start) {
          normalized.push(cur);
        }
      }
      if (normalized.length > 0) return normalized;
    }
  }

  if (timingMode === 'time-range') {
    const validRanges = images
      .map((img, idx) => ({
        imageIndex: idx,
        start: Math.max(0, img.anchorStartSeconds || 0),
        end: Math.max(0, img.anchorEndSeconds || 0),
        anchorLabel: 'Neo theo mốc giây',
      }))
      .filter((r) => r.end > r.start)
      .sort((a, b) => a.start - b.start);

    if (validRanges.length > 0) {
      const filled: VisualCue[] = [];
      for (let i = 0; i < validRanges.length; i++) {
        const cur = { ...validRanges[i] };
        if (i === 0 && cur.start > 0) {
          cur.start = 0;
        }
        const next = validRanges[i + 1];
        if (next && next.start > cur.end) {
          cur.end = next.start;
        } else if (!next && cur.end < safeTotal) {
          cur.end = safeTotal;
        }
        filled.push(cur);
      }
      return filled;
    }
  }

  if (timingMode === 'custom') {
    const cues: VisualCue[] = [];
    let cursor = 0;
    let safety = 0;
    while (cursor < safeTotal - 0.02 && safety < 500) {
      const idx = safety % count;
      const dur = Math.max(1, images[idx].durationSeconds || 1);
      const end = Math.min(safeTotal, cursor + dur);
      cues.push({
        imageIndex: idx,
        start: cursor,
        end,
      });
      cursor = end;
      safety++;
    }
    if (cues.length > 0) return cues;
  }

  const slideDur = Math.max(0.5, safeTotal / count);
  return images.map((_, idx) => ({
    imageIndex: idx,
    start: idx * slideDur,
    end: idx === count - 1 ? safeTotal : (idx + 1) * slideDur,
  }));
}

export function resolveSlideAtTime(
  currentTime: number,
  totalDuration: number,
  images: UploadedImageItem[],
  timingMode: SlideTimingMode,
  transitionEnabled: boolean,
  transitionDuration: number,
  audioPlan?: AudioMixPlan
): SlideAtTime {
  const count = images.length;
  if (count === 0) {
    return {
      currentIndex: 0,
      nextIndex: 0,
      slideProgress: 0,
      transitionProgress: 0,
      slideDuration: 1,
    };
  }
  if (count === 1) {
    const dur = Math.max(0.1, totalDuration);
    return {
      currentIndex: 0,
      nextIndex: 0,
      slideProgress: Math.min(1, Math.max(0, currentTime / dur)),
      transitionProgress: 0,
      slideDuration: dur,
    };
  }

  const cues = buildVisualCues(images, totalDuration, timingMode, audioPlan);
  const safeTime = Math.max(0, Math.min(totalDuration, currentTime));

  let cueIdx = cues.length - 1;
  for (let i = 0; i < cues.length; i++) {
    if (safeTime >= cues[i].start && (safeTime < cues[i].end || i === cues.length - 1)) {
      cueIdx = i;
      break;
    }
  }

  const cue = cues[cueIdx];
  const nextCue = cues[cueIdx + 1] ?? null;
  const slideDuration = Math.max(0.2, cue.end - cue.start);
  const elapsedInSlide = Math.max(0, safeTime - cue.start);
  const slideProgress = Math.min(1, Math.max(0, elapsedInSlide / slideDuration));

  let transitionProgress = 0;
  if (transitionEnabled && nextCue && nextCue.imageIndex !== cue.imageIndex) {
    const fadeDur = Math.min(Math.max(0.3, transitionDuration), slideDuration * 0.45);
    const remainingInSlide = cue.end - safeTime;
    const remainingTotal = totalDuration - safeTime;
    if (
      fadeDur > 0.08 &&
      remainingInSlide < fadeDur &&
      remainingTotal > fadeDur * 0.5
    ) {
      const linear = Math.min(1, Math.max(0, 1 - remainingInSlide / fadeDur));
      transitionProgress = linear * linear * (3 - 2 * linear);
    }
  }

  return {
    currentIndex: cue.imageIndex,
    nextIndex: nextCue ? nextCue.imageIndex : cue.imageIndex,
    slideProgress,
    transitionProgress,
    slideDuration,
    anchorLabel: cue.anchorLabel,
  };
}

function getMotionTransform(
  enabled: boolean,
  effect: MotionEffect,
  progress: number
): { scale: number; panNormX: number } {
  if (!enabled) {
    return { scale: 1, panNormX: 0 };
  }

  const t = Math.min(1, Math.max(0, progress));
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  switch (effect) {
    case 'zoom_in':
      return { scale: 1 + 0.075 * eased, panNormX: 0 };
    case 'zoom_out':
      return { scale: 1.075 - 0.075 * eased, panNormX: 0 };
    case 'pan_horizontal':
      return { scale: 1.06, panNormX: -0.025 + 0.05 * eased };
    default:
      return { scale: 1, panNormX: 0 };
  }
}

function drawSingleSlide(
  ctx: CanvasRenderingContext2D,
  item: UploadedImageItem,
  canvasW: number,
  canvasH: number,
  settings: RenderSettings,
  slideProgress: number,
  alpha: number,
  extraOffsetNormX = 0,
  extraScale = 1
) {
  if (alpha <= 0.002) return;

  const isVideo = item.mediaType === 'video';
  const source: HTMLImageElement | HTMLVideoElement | undefined = isVideo
    ? item.videoElement
    : item.imageElement;
  if (!source) return;
  if (isVideo && (source as HTMLVideoElement).readyState < 2) {
    return;
  }

  const imgW = isVideo
    ? Math.max(1, (source as HTMLVideoElement).videoWidth || item.width)
    : Math.max(1, (source as HTMLImageElement).naturalWidth || item.width);
  const imgH = isVideo
    ? Math.max(1, (source as HTMLVideoElement).videoHeight || item.height)
    : Math.max(1, (source as HTMLImageElement).naturalHeight || item.height);

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha));

  const motion = getMotionTransform(
    settings.motionEnabled,
    settings.motionEffect,
    slideProgress
  );
  const scale = motion.scale * extraScale;
  const panNormX = motion.panNormX + extraOffsetNormX;

  if (settings.fitMode === 'cover') {
    const baseScale = Math.max(canvasW / imgW, canvasH / imgH);
    const finalScale = baseScale * scale;
    const drawW = imgW * finalScale;
    const drawH = imgH * finalScale;

    const overflowX = Math.max(0, drawW - canvasW);
    const overflowY = Math.max(0, drawH - canvasH);

    const normX = settings.cropX / 100;
    const normY = settings.cropY / 100;

    const rawX = -overflowX * normX + panNormX * canvasW;
    const drawX =
      overflowX > 0 ? Math.min(0, Math.max(-overflowX, rawX)) : (canvasW - drawW) / 2;
    const drawY = -overflowY * normY;

    ctx.drawImage(source, drawX, drawY, drawW, drawH);
  } else {
    if (settings.containBackground === 'blur') {
      const blurSource = isVideo
        ? createBlurredBackdrop(source, imgW, imgH, getLiveBlurScratch())
        : item.blurCanvas;
      const bgScale = Math.max(
        canvasW / Math.max(1, blurSource.width),
        canvasH / Math.max(1, blurSource.height)
      );
      const bgW = blurSource.width * bgScale;
      const bgH = blurSource.height * bgScale;
      ctx.drawImage(
        blurSource,
        (canvasW - bgW) / 2,
        (canvasH - bgH) / 2,
        bgW,
        bgH
      );
      ctx.fillStyle = 'rgba(14, 12, 10, 0.25)';
      ctx.fillRect(0, 0, canvasW, canvasH);
    } else {
      ctx.fillStyle = '#121110';
      ctx.fillRect(0, 0, canvasW, canvasH);
    }

    const fitScale = Math.min(canvasW / imgW, canvasH / imgH);
    const fgBaseW = imgW * fitScale;
    const fgBaseH = imgH * fitScale;
    const boxX = (canvasW - fgBaseW) / 2;
    const boxY = (canvasH - fgBaseH) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, boxY, fgBaseW, fgBaseH);
    ctx.clip();

    const drawW = fgBaseW * scale;
    const drawH = fgBaseH * scale;
    const drawX = (canvasW - drawW) / 2 + panNormX * fgBaseW;
    const drawY = (canvasH - drawH) / 2;

    ctx.drawImage(source, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  ctx.restore();
}

function drawSlideTransition(
  ctx: CanvasRenderingContext2D,
  currentItem: UploadedImageItem,
  nextItem: UploadedImageItem,
  canvasW: number,
  canvasH: number,
  settings: RenderSettings,
  slideProgress: number,
  transitionProgress: number,
  style: TransitionStyle
) {
  if (transitionProgress <= 0 || currentItem.id === nextItem.id) {
    drawSingleSlide(ctx, currentItem, canvasW, canvasH, settings, slideProgress, 1);
    return;
  }

  if (style === 'dip_dark') {
    if (transitionProgress < 0.5) {
      const alpha = 1 - transitionProgress * 2;
      drawSingleSlide(ctx, currentItem, canvasW, canvasH, settings, slideProgress, alpha);
    } else {
      const alpha = (transitionProgress - 0.5) * 2;
      drawSingleSlide(ctx, nextItem, canvasW, canvasH, settings, 0, alpha);
    }
    return;
  }

  if (style === 'slide_zoom') {
    const outAlpha = 1 - transitionProgress;
    const inAlpha = transitionProgress;
    drawSingleSlide(
      ctx,
      currentItem,
      canvasW,
      canvasH,
      settings,
      slideProgress,
      outAlpha,
      -0.03 * transitionProgress,
      1 + 0.025 * transitionProgress
    );
    drawSingleSlide(
      ctx,
      nextItem,
      canvasW,
      canvasH,
      settings,
      0,
      inAlpha,
      0.03 * (1 - transitionProgress),
      1.03 - 0.03 * transitionProgress
    );
    return;
  }

  drawSingleSlide(ctx, currentItem, canvasW, canvasH, settings, slideProgress, 1);
  drawSingleSlide(ctx, nextItem, canvasW, canvasH, settings, 0, transitionProgress);
}

function applyHealingFilters(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  filters: HealingFilterConfig
) {
  if (filters.brightnessEnabled) {
    if (filters.brightness < 100) {
      const dimAlpha = ((100 - filters.brightness) / 100) * 0.85;
      ctx.save();
      ctx.fillStyle = `rgba(12, 10, 8, ${dimAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.restore();
    } else if (filters.brightness > 100) {
      const liftAlpha = ((filters.brightness - 100) / 100) * 0.45;
      ctx.save();
      ctx.fillStyle = `rgba(255, 249, 240, ${liftAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.restore();
    }
  }

  if (filters.warmthEnabled && filters.warmth > 0) {
    const wNorm = Math.min(1, filters.warmth / 100);
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(255, 185, 110, ${(wNorm * 0.28).toFixed(3)})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(235, 165, 85, ${(wNorm * 0.08).toFixed(3)})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.restore();
  }

  if (filters.vignetteEnabled && filters.vignette > 0) {
    const vNorm = Math.min(1, filters.vignette / 75);
    const centerX = canvasW / 2;
    const centerY = canvasH / 2;
    const innerR = Math.min(canvasW, canvasH) * 0.24;
    const outerR = Math.hypot(centerX, centerY);

    const grad = ctx.createRadialGradient(
      centerX,
      centerY,
      innerR,
      centerX,
      centerY,
      outerR
    );
    grad.addColorStop(0, `rgba(12, 10, 9, ${(vNorm * 0.14).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(12, 10, 9, ${(vNorm * 0.38).toFixed(3)})`);
    grad.addColorStop(1, `rgba(10, 9, 8, ${(vNorm * 0.78).toFixed(3)})`);

    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.restore();
  }
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface SunPalette {
  core: [number, number, number];
  mid: [number, number, number];
  deep: [number, number, number];
}

function getSunPalette(warmthPercent: number, preset: SunPreset): SunPalette {
  const baseW = Math.min(1, Math.max(0, warmthPercent / 100));
  const presetOffset =
    preset === 'soft_morning'
      ? -0.22
      : preset === 'canopy_rays'
        ? -0.06
        : preset === 'golden_flare'
          ? 0.14
          : 0;
  const w = Math.min(1, Math.max(0, baseW + presetOffset));

  return {
    core: [
      255,
      Math.round(252 - 18 * w),
      Math.round(234 - 66 * w),
    ],
    mid: [
      255,
      Math.round(236 - 40 * w),
      Math.round(182 - 88 * w),
    ],
    deep: [
      255,
      Math.round(206 - 48 * w),
      Math.round(134 - 80 * w),
    ],
  };
}

function rgbaStr(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function drawSunDustMotes(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  sunX: number,
  sunY: number,
  intensity: number,
  dustAmount: number,
  palette: SunPalette,
  currentTime: number,
  moteCount: number,
  crispCore: boolean
) {
  if (dustAmount <= 0.02) return;
  const shortSide = Math.min(canvasW, canvasH);
  const diag = Math.hypot(canvasW, canvasH);

  for (let i = 0; i < moteCount; i++) {
    const rx = hash01(i * 43 + 9);
    const ry = hash01(i * 43 + 17);
    const speedY = 0.007 + hash01(i * 47) * 0.014;
    const speedX = (hash01(i * 51) - 0.5) * 0.006;
    const driftY = (ry + currentTime * speedY) % 1;
    const sway = Math.sin(currentTime * 0.42 + hash01(i * 53) * Math.PI * 2) * 0.022;
    const px = (((rx + currentTime * speedX + sway) % 1) + 1) % 1 * canvasW;
    const py = driftY * canvasH;

    const dToSun = Math.hypot(px - sunX, py - sunY) / Math.max(1, diag);
    const beamWeight = Math.max(0.28, 1.2 - dToSun * 0.85);
    const twinkle = 0.42 + 0.58 * Math.sin(currentTime * (0.85 + hash01(i * 61) * 0.6) + i * 1.7);
    const alpha = Math.min(
      0.88,
      (crispCore ? 0.56 : 0.4) * intensity * dustAmount * beamWeight * twinkle
    );
    const rad = shortSide * (crispCore ? 0.0011 + hash01(i * 59) * 0.0018 : 0.0015 + hash01(i * 59) * 0.0024);

    const dGrad = ctx.createRadialGradient(px, py, 0, px, py, rad * (crispCore ? 2.1 : 2.6));
    dGrad.addColorStop(0, rgbaStr(palette.core, alpha));
    dGrad.addColorStop(0.45, rgbaStr(palette.mid, alpha * 0.45));
    dGrad.addColorStop(1, rgbaStr(palette.deep, 0));

    ctx.fillStyle = dGrad;
    ctx.beginPath();
    ctx.arc(px, py, rad * (crispCore ? 2.1 : 2.6), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOpticalFlareAndBokeh(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  sunX: number,
  sunY: number,
  intensity: number,
  spreadNorm: number,
  flareNorm: number,
  palette: SunPalette,
  currentTime: number
) {
  if (flareNorm <= 0.02) return;
  const shortSide = Math.min(canvasW, canvasH);
  const cx = canvasW / 2;
  const cy = canvasH / 2;
  const ox = sunX;
  const oy = Math.max(canvasH * 0.02, sunY + canvasH * 0.1);
  const dx = cx - ox;
  const dy = cy - oy;

  const streakW = canvasW * (0.28 + 0.2 * spreadNorm);
  const streakH = shortSide * 0.042;
  const streakGrad = ctx.createRadialGradient(ox, oy, 0, ox, oy, streakW);
  streakGrad.addColorStop(0, rgbaStr(palette.core, 0.24 * intensity * flareNorm));
  streakGrad.addColorStop(1, rgbaStr(palette.mid, 0));
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(1, streakH / Math.max(1, streakW));
  ctx.fillStyle = streakGrad;
  ctx.beginPath();
  ctx.arc(0, 0, streakW, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const bokehSpecs = [
    { t: 0.34, r: 0.032, rgb: palette.core, ring: false, a: 0.11 },
    { t: 0.56, r: 0.018, rgb: palette.mid, ring: true, a: 0.13 },
    { t: 0.82, r: 0.048, rgb: palette.mid, ring: false, a: 0.08 },
    { t: 1.08, r: 0.024, rgb: palette.deep, ring: true, a: 0.12 },
    { t: 1.32, r: 0.062, rgb: palette.core, ring: true, a: 0.09 },
    { t: 1.54, r: 0.028, rgb: palette.core, ring: false, a: 0.11 },
    { t: 1.72, r: 0.085, rgb: palette.deep, ring: false, a: 0.065 },
  ];

  const breathe = 0.88 + 0.12 * Math.sin(currentTime * 0.45);
  for (let b = 0; b < bokehSpecs.length; b++) {
    const spec = bokehSpecs[b];
    const bx = ox + dx * spec.t;
    const by = oy + dy * spec.t;
    const br = shortSide * spec.r;
    const alpha = spec.a * intensity * flareNorm * breathe;

    const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    if (spec.ring) {
      bGrad.addColorStop(0, rgbaStr(spec.rgb, alpha * 0.2));
      bGrad.addColorStop(0.72, rgbaStr(spec.rgb, alpha * 0.55));
      bGrad.addColorStop(0.9, rgbaStr(spec.rgb, alpha * 1.1));
      bGrad.addColorStop(1, rgbaStr(spec.rgb, 0));
    } else {
      bGrad.addColorStop(0, rgbaStr(spec.rgb, alpha));
      bGrad.addColorStop(0.65, rgbaStr(spec.rgb, alpha * 0.45));
      bGrad.addColorStop(1, rgbaStr(spec.rgb, 0));
    }

    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Preset 1: Window Grid Rays — Crisp diagonal sunlit window panes alternating
 * with defined shadow bars; angle and shadow-edge sharpness are adjustable.
 */
function drawWindowGridRays(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  palette: SunPalette,
  currentTime: number
) {
  const diag = Math.hypot(canvasW, canvasH);
  const intensity = Math.min(1, Math.max(0.05, ambient.sunIntensity / 100));
  const sharpNorm = Math.min(1, Math.max(0.15, (ambient.sunShadowSharpness ?? 70) / 100));
  const spreadNorm = Math.min(1, Math.max(0.15, ambient.sunSpread / 100));
  const dustNorm = Math.min(1, Math.max(0, ambient.sunDust / 100));
  const sunNormX = Math.min(1, Math.max(0, ambient.sunAngle / 100));

  // Diagonal slant angle across the frame (-46deg to +46deg)
  const slantRad = (sunNormX - 0.5) * 1.55 + (sunNormX >= 0.5 ? 0.14 : -0.14);
  const sway = Math.sin(currentTime * 0.34) * diag * 0.008;

  // Penumbra ratio shrinks as shadow sharpness increases
  const penumbra = 0.015 + (1 - sharpNorm) * 0.13;
  const span = diag * (1.28 + 0.18 * spreadNorm);
  const bandStep = span / 5.2;
  const litRatio = 0.62;

  const paintWindowMask = (
    mode: GlobalCompositeOperation,
    peakAlpha: number,
    useDeepTone: boolean
  ) => {
    ctx.save();
    ctx.globalCompositeOperation = mode;
    ctx.translate(canvasW / 2 + sway, canvasH / 2);
    ctx.rotate(slantRad);

    // Subtle lengthwise falloff so window light feels natural from upper side
    const startPerp = -span * 0.55;
    for (let i = 0; i < 6; i++) {
      const bandStart = startPerp + i * bandStep;
      const litW = bandStep * litRatio;
      const p = Math.min(litW * 0.35, bandStep * penumbra);

      const g = ctx.createLinearGradient(bandStart, 0, bandStart + litW, 0);
      const tone = useDeepTone ? palette.mid : palette.core;
      const edgeTone = useDeepTone ? palette.deep : palette.mid;
      const fadeAlong = 1 - Math.abs(i - 2.3) * 0.09;
      const alpha = Math.max(0.03, peakAlpha * fadeAlong);

      const s1 = Math.max(0.01, Math.min(0.42, p / litW));
      const s2 = Math.min(0.99, Math.max(0.58, 1 - p / litW));

      g.addColorStop(0, rgbaStr(edgeTone, 0));
      g.addColorStop(s1, rgbaStr(tone, alpha));
      g.addColorStop(0.5, rgbaStr(tone, alpha * 1.05));
      g.addColorStop(s2, rgbaStr(tone, alpha));
      g.addColorStop(1, rgbaStr(edgeTone, 0));

      ctx.fillStyle = g;
      ctx.fillRect(bandStart, -span * 0.7, litW, span * 1.4);
    }

    // Secondary horizontal window sash crossbar shadow
    const sashY = -span * 0.04;
    const sashH = bandStep * (0.18 + (1 - sharpNorm) * 0.14);
    ctx.globalCompositeOperation = 'source-over';
    const sashGrad = ctx.createLinearGradient(0, sashY - sashH, 0, sashY + sashH);
    sashGrad.addColorStop(0, 'rgba(18, 15, 12, 0)');
    sashGrad.addColorStop(0.35, `rgba(18, 15, 12, ${(0.07 * intensity * sharpNorm).toFixed(3)})`);
    sashGrad.addColorStop(0.65, `rgba(18, 15, 12, ${(0.07 * intensity * sharpNorm).toFixed(3)})`);
    sashGrad.addColorStop(1, 'rgba(18, 15, 12, 0)');
    ctx.fillStyle = sashGrad;
    ctx.fillRect(-span * 0.65, sashY - sashH, span * 1.3, sashH * 2);

    ctx.restore();
  };

  // Rich soft-light contrast between lit panes & shadow bands
  paintWindowMask('soft-light', 0.42 * intensity, true);
  // Crisp luminous golden window shafts
  paintWindowMask('screen', 0.25 * intensity, false);

  // Subtle top corner source bloom + sunlit dust motes
  const sunX = canvasW * (0.08 + 0.84 * sunNormX);
  const sunY = -canvasH * 0.06;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const cornerGlow = ctx.createRadialGradient(sunX, 0, 0, sunX, 0, diag * 0.55);
  cornerGlow.addColorStop(0, rgbaStr(palette.core, 0.24 * intensity));
  cornerGlow.addColorStop(0.5, rgbaStr(palette.mid, 0.08 * intensity));
  cornerGlow.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = cornerGlow;
  ctx.fillRect(0, 0, canvasW, canvasH);

  drawSunDustMotes(
    ctx,
    canvasW,
    canvasH,
    sunX,
    sunY,
    intensity,
    Math.max(0.25, dustNorm * 0.8),
    palette,
    currentTime,
    28,
    true
  );
  ctx.restore();
}

/**
 * Preset 2: Cross Sunbeams & Dust — Distinct crisp diagonal sunbeams
 * slicing across the frame with abundant slow floating sunlit dust motes.
 */
function drawCrossSunbeams(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  palette: SunPalette,
  currentTime: number
) {
  const shortSide = Math.min(canvasW, canvasH);
  const diag = Math.hypot(canvasW, canvasH);
  const intensity = Math.min(1, Math.max(0.05, ambient.sunIntensity / 100));
  const spreadNorm = Math.min(1, Math.max(0.15, ambient.sunSpread / 100));
  const sharpNorm = Math.min(1, Math.max(0.15, (ambient.sunShadowSharpness ?? 70) / 100));
  const dustNorm = Math.min(1, Math.max(0.25, ambient.sunDust / 100));
  const sunNormX = Math.min(1, Math.max(0, ambient.sunAngle / 100));

  const sunX = canvasW * (0.04 + 0.92 * sunNormX);
  const sunY = -canvasH * 0.08;

  // Warm diagonal directional wash
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const washGrad = ctx.createRadialGradient(
    sunX,
    canvasH * 0.05,
    shortSide * 0.02,
    sunX,
    canvasH * 0.05,
    diag * 0.85
  );
  washGrad.addColorStop(0, rgbaStr(palette.core, 0.36 * intensity));
  washGrad.addColorStop(0.5, rgbaStr(palette.mid, 0.16 * intensity));
  washGrad.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = washGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();

  // Crisp slicing sunbeams
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const targetX = canvasW * (0.92 - sunNormX * 0.84);
  const targetY = canvasH * 0.92;
  const baseAngle = Math.atan2(targetY - sunY, targetX - sunX);
  const halfFan = 0.16 + spreadNorm * 0.36;
  const beamCount = 10;

  for (let i = 0; i < beamCount; i++) {
    const u = i / (beamCount - 1);
    const jitter = (hash01(i * 19 + 3) - 0.5) * 0.055;
    const beamAngle = baseAngle + (u - 0.5) * 2 * halfFan + jitter;
    const halfWidthAngle =
      (0.012 + hash01(i * 23 + 9) * 0.022) * (1.18 - 0.45 * sharpNorm);
    const len = diag * (0.9 + hash01(i * 31 + 5) * 0.25);

    const shimmer = 0.82 + 0.18 * Math.sin(currentTime * 0.38 + i * 1.4);
    const alpha = (0.095 + hash01(i * 41 + 11) * 0.095) * intensity * shimmer;

    const endX = sunX + Math.cos(beamAngle) * len;
    const endY = sunY + Math.sin(beamAngle) * len;
    const leftX = sunX + Math.cos(beamAngle - halfWidthAngle) * len;
    const leftY = sunY + Math.sin(beamAngle - halfWidthAngle) * len;
    const rightX = sunX + Math.cos(beamAngle + halfWidthAngle) * len;
    const rightY = sunY + Math.sin(beamAngle + halfWidthAngle) * len;

    const beamGrad = ctx.createLinearGradient(sunX, sunY, endX, endY);
    beamGrad.addColorStop(0, rgbaStr(palette.core, alpha * 1.25));
    beamGrad.addColorStop(0.5, rgbaStr(palette.mid, alpha * 0.65));
    beamGrad.addColorStop(1, rgbaStr(palette.deep, 0));

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
  }

  // Signature floating bright dust motes
  drawSunDustMotes(
    ctx,
    canvasW,
    canvasH,
    sunX,
    sunY,
    intensity,
    dustNorm,
    palette,
    currentTime,
    72,
    true
  );
  ctx.restore();
}

/**
 * Preset 3: Golden Flare — Warm amber sunset glow radiating from a corner
 * with soft optical flare & bokeh and natural scene-warming wash.
 */
function drawGoldenFlare(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  palette: SunPalette,
  currentTime: number
) {
  const shortSide = Math.min(canvasW, canvasH);
  const diag = Math.hypot(canvasW, canvasH);
  const intensity = Math.min(1, Math.max(0.05, ambient.sunIntensity / 100));
  const spreadNorm = Math.min(1, Math.max(0.15, ambient.sunSpread / 100));
  const flareNorm = Math.min(1, Math.max(0.15, ambient.sunFlare / 100));
  const dustNorm = Math.min(1, Math.max(0, ambient.sunDust / 100));
  const sunNormX = Math.min(1, Math.max(0, ambient.sunAngle / 100));

  const sunX = canvasW * (0.04 + 0.92 * sunNormX);
  const sunY = -canvasH * 0.06;

  // Soft-Light golden atmospheric wash
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const washR = diag * (0.62 + 0.36 * spreadNorm);
  const washGrad = ctx.createRadialGradient(
    sunX,
    canvasH * 0.04,
    shortSide * 0.03,
    sunX,
    canvasH * 0.04,
    washR
  );
  washGrad.addColorStop(0, rgbaStr(palette.core, 0.48 * intensity));
  washGrad.addColorStop(0.45, rgbaStr(palette.mid, 0.28 * intensity));
  washGrad.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = washGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();

  // Screen bloom + radiating rays + optical flare
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const sourceGlowR = shortSide * (0.48 + 0.28 * spreadNorm);
  const sourceGlow = ctx.createRadialGradient(sunX, 0, 0, sunX, 0, sourceGlowR);
  sourceGlow.addColorStop(0, rgbaStr(palette.core, 0.52 * intensity));
  sourceGlow.addColorStop(0.35, rgbaStr(palette.mid, 0.24 * intensity));
  sourceGlow.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = sourceGlow;
  ctx.fillRect(0, 0, canvasW, canvasH);

  const targetX = canvasW * (0.5 + (0.5 - sunNormX) * 0.42);
  const targetY = canvasH * 0.85;
  const baseAngle = Math.atan2(targetY - sunY, targetX - sunX);
  const halfFan = 0.28 + spreadNorm * 0.62;
  const rayCount = 9;

  for (let i = 0; i < rayCount; i++) {
    const u = i / (rayCount - 1);
    const jitter = (hash01(i * 23 + 7) - 0.5) * 0.08;
    const rayAngle = baseAngle + (u - 0.5) * 2 * halfFan + jitter;
    const rayHalfWidthAngle =
      (0.025 + hash01(i * 29 + 3) * 0.045) * (0.75 + 0.55 * spreadNorm);
    const rayLen = diag * (0.76 + hash01(i * 31 + 11) * 0.32);

    const shimmer = 0.8 + 0.2 * Math.sin(currentTime * 0.32 + hash01(i * 37 + 1) * Math.PI * 2);
    const rayAlpha = (0.055 + hash01(i * 41 + 5) * 0.075) * intensity * shimmer;

    const endX = sunX + Math.cos(rayAngle) * rayLen;
    const endY = sunY + Math.sin(rayAngle) * rayLen;
    const leftX = sunX + Math.cos(rayAngle - rayHalfWidthAngle) * rayLen;
    const leftY = sunY + Math.sin(rayAngle - rayHalfWidthAngle) * rayLen;
    const rightX = sunX + Math.cos(rayAngle + rayHalfWidthAngle) * rayLen;
    const rightY = sunY + Math.sin(rayAngle + rayHalfWidthAngle) * rayLen;

    const rayGrad = ctx.createLinearGradient(sunX, sunY, endX, endY);
    rayGrad.addColorStop(0, rgbaStr(palette.core, rayAlpha * 1.15));
    rayGrad.addColorStop(0.45, rgbaStr(palette.mid, rayAlpha * 0.55));
    rayGrad.addColorStop(1, rgbaStr(palette.deep, 0));

    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
  }

  drawOpticalFlareAndBokeh(
    ctx,
    canvasW,
    canvasH,
    sunX,
    sunY,
    intensity,
    spreadNorm,
    flareNorm,
    palette,
    currentTime
  );

  drawSunDustMotes(
    ctx,
    canvasW,
    canvasH,
    sunX,
    sunY,
    intensity,
    dustNorm * 0.65,
    palette,
    currentTime,
    30,
    false
  );
  ctx.restore();
}

/**
 * Preset 4: Canopy Rays — Slender, delicate dappled sun rays filtering
 * softly down through tree leaves with organic leaf-breeze shimmer.
 */
function drawCanopyRays(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  palette: SunPalette,
  currentTime: number
) {
  const shortSide = Math.min(canvasW, canvasH);
  const diag = Math.hypot(canvasW, canvasH);
  const intensity = Math.min(1, Math.max(0.05, ambient.sunIntensity / 100));
  const spreadNorm = Math.min(1, Math.max(0.15, ambient.sunSpread / 100));
  const dustNorm = Math.min(1, Math.max(0, ambient.sunDust / 100));
  const sunNormX = Math.min(1, Math.max(0, ambient.sunAngle / 100));

  const sunX = canvasW * (0.14 + 0.72 * sunNormX);
  const sunY = -canvasH * 0.14;

  // Delicate soft-light canopy warmth
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const canopyWash = ctx.createLinearGradient(sunX, 0, canvasW * 0.5, canvasH * 0.9);
  canopyWash.addColorStop(0, rgbaStr(palette.core, 0.34 * intensity));
  canopyWash.addColorStop(0.55, rgbaStr(palette.mid, 0.14 * intensity));
  canopyWash.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = canopyWash;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();

  // Slender organic shafts + dappled foliage bokeh
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const targetX = canvasW * (0.5 + (0.5 - sunNormX) * 0.25);
  const targetY = canvasH * 0.95;
  const baseAngle = Math.atan2(targetY - sunY, targetX - sunX);
  const halfFan = 0.24 + spreadNorm * 0.45;
  const rayCount = 20;

  for (let i = 0; i < rayCount; i++) {
    const u = i / (rayCount - 1);
    const leafGap = (hash01(i * 17 + 2) - 0.5) * 0.05;
    const breeze = Math.sin(currentTime * 0.65 + i * 0.9) * 0.008;
    const rayAngle = baseAngle + (u - 0.5) * 2 * halfFan + leafGap + breeze;

    // Slender, feathery rays characteristic of sunlight between leaves
    const rayHalfWidth = 0.006 + hash01(i * 31 + 7) * 0.014;
    const rayLen = diag * (0.68 + hash01(i * 37 + 13) * 0.35);

    const leafShimmer = 0.62 + 0.38 * Math.sin(currentTime * 0.58 + hash01(i * 43) * 6.28);
    const rayAlpha = (0.05 + hash01(i * 29 + 5) * 0.065) * intensity * leafShimmer;

    const endX = sunX + Math.cos(rayAngle) * rayLen;
    const endY = sunY + Math.sin(rayAngle) * rayLen;
    const leftX = sunX + Math.cos(rayAngle - rayHalfWidth) * rayLen;
    const leftY = sunY + Math.sin(rayAngle - rayHalfWidth) * rayLen;
    const rightX = sunX + Math.cos(rayAngle + rayHalfWidth) * rayLen;
    const rightY = sunY + Math.sin(rayAngle + rayHalfWidth) * rayLen;

    const rayGrad = ctx.createLinearGradient(sunX, sunY, endX, endY);
    rayGrad.addColorStop(0, rgbaStr(palette.core, rayAlpha));
    rayGrad.addColorStop(0.55, rgbaStr(palette.mid, rayAlpha * 0.5));
    rayGrad.addColorStop(1, rgbaStr(palette.deep, 0));

    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle dappled light orbs near upper foliage area
  for (let d = 0; d < 9; d++) {
    const bx = canvasW * (0.12 + hash01(d * 53 + 1) * 0.76);
    const by = canvasH * (0.08 + hash01(d * 53 + 7) * 0.34);
    const br = shortSide * (0.04 + hash01(d * 59) * 0.055);
    const pulse = 0.7 + 0.3 * Math.sin(currentTime * 0.5 + d * 1.3);
    const a = 0.075 * intensity * pulse;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, rgbaStr(palette.core, a));
    g.addColorStop(0.6, rgbaStr(palette.mid, a * 0.4));
    g.addColorStop(1, rgbaStr(palette.deep, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSunDustMotes(
    ctx,
    canvasW,
    canvasH,
    sunX,
    sunY,
    intensity,
    dustNorm * 0.5,
    palette,
    currentTime,
    24,
    false
  );
  ctx.restore();
}

/**
 * Preset 5: Soft Morning Glow — Pure, gentle pale-gold morning illumination
 * without harsh glare or muddying the underlying image contrast.
 */
function drawSoftMorningGlow(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  palette: SunPalette,
  currentTime: number
) {
  const shortSide = Math.min(canvasW, canvasH);
  const diag = Math.hypot(canvasW, canvasH);
  const intensity = Math.min(1, Math.max(0.05, ambient.sunIntensity / 100));
  const spreadNorm = Math.min(1, Math.max(0.15, ambient.sunSpread / 100));
  const dustNorm = Math.min(1, Math.max(0, ambient.sunDust / 100));
  const sunNormX = Math.min(1, Math.max(0, ambient.sunAngle / 100));

  const sunX = canvasW * (0.1 + 0.8 * sunNormX);
  const sunY = canvasH * 0.06;
  const breathe = 0.94 + 0.06 * Math.sin(currentTime * 0.28);

  // Translucent Soft-Light morning clarity
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const softR = diag * (0.72 + 0.3 * spreadNorm);
  const softGrad = ctx.createRadialGradient(sunX, sunY, shortSide * 0.05, sunX, sunY, softR);
  softGrad.addColorStop(0, rgbaStr(palette.core, 0.44 * intensity * breathe));
  softGrad.addColorStop(0.48, rgbaStr(palette.mid, 0.2 * intensity * breathe));
  softGrad.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = softGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();

  // Wide, airy Screen veil (subtle so blacks remain clean and un-muddied)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const airR = diag * (0.54 + 0.25 * spreadNorm);
  const airGrad = ctx.createRadialGradient(sunX, 0, 0, sunX, 0, airR);
  airGrad.addColorStop(0, rgbaStr(palette.core, 0.26 * intensity * breathe));
  airGrad.addColorStop(0.45, rgbaStr(palette.mid, 0.1 * intensity * breathe));
  airGrad.addColorStop(1, rgbaStr(palette.deep, 0));
  ctx.fillStyle = airGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  drawSunDustMotes(
    ctx,
    canvasW,
    canvasH,
    sunX,
    -canvasH * 0.04,
    intensity * 0.75,
    dustNorm * 0.45,
    palette,
    currentTime,
    18,
    false
  );
  ctx.restore();
}

function drawGoldenSunlight(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  currentTime: number
) {
  if (!ambient.sunEnabled || ambient.sunIntensity <= 0) return;

  const preset: SunPreset = ambient.sunPreset || 'golden_flare';
  const palette = getSunPalette(ambient.sunWarmth ?? 60, preset);

  switch (preset) {
    case 'window_grid':
      drawWindowGridRays(ctx, canvasW, canvasH, ambient, palette, currentTime);
      break;
    case 'cross_sunbeams':
      drawCrossSunbeams(ctx, canvasW, canvasH, ambient, palette, currentTime);
      break;
    case 'canopy_rays':
      drawCanopyRays(ctx, canvasW, canvasH, ambient, palette, currentTime);
      break;
    case 'soft_morning':
      drawSoftMorningGlow(ctx, canvasW, canvasH, ambient, palette, currentTime);
      break;
    case 'golden_flare':
    default:
      drawGoldenFlare(ctx, canvasW, canvasH, ambient, palette, currentTime);
      break;
  }
}

function drawHeavyRain(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  currentTime: number
) {
  if (!ambient.rainEnabled || ambient.rainOpacity <= 0) return;

  const shortSide = Math.min(canvasW, canvasH);
  const rainAlpha = Math.min(1, Math.max(0.05, ambient.rainOpacity / 100));
  const densityNorm = Math.min(1, Math.max(0.2, ambient.rainDensity / 100));
  const sharpNorm = Math.min(1, Math.max(0.2, ambient.rainSharpness / 100));
  const mistNorm = Math.min(1, Math.max(0, ambient.rainMist / 100));

  const windRad = (ambient.rainWindAngle * Math.PI) / 180;
  const vx = Math.sin(windRad);
  const vy = Math.cos(windRad);

  const isSunshower = ambient.sunEnabled && ambient.sunIntensity > 0;
  const sunWarmthNorm = Math.min(1, Math.max(0, (ambient.sunWarmth ?? 60) / 100));
  const sunStrength = isSunshower
    ? Math.min(1, ambient.sunIntensity / 100) * (0.65 + 0.35 * sunWarmthNorm)
    : 0;
  const sunNormX = Math.min(1, Math.max(0, ambient.sunAngle / 100));
  const sunX = canvasW * (0.04 + 0.92 * sunNormX);
  const sunY = -canvasH * 0.07;
  const diag = Math.hypot(canvasW, canvasH);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // 1. Atmospheric Rain Mist (warms subtly during Sunshower)
  if (mistNorm > 0.01) {
    const mistAlpha = 0.24 * mistNorm * rainAlpha;
    const mr = Math.round(188 + 67 * sunStrength);
    const mg = Math.round(202 + 18 * sunStrength);
    const mb = Math.round(218 - 65 * sunStrength);

    const mistGrad = ctx.createLinearGradient(0, canvasH * 0.2, 0, canvasH);
    mistGrad.addColorStop(0, `rgba(${mr}, ${mg}, ${mb}, 0)`);
    mistGrad.addColorStop(0.55, `rgba(${mr}, ${mg}, ${mb}, ${(mistAlpha * 0.38).toFixed(3)})`);
    mistGrad.addColorStop(1, `rgba(${mr}, ${mg}, ${mb}, ${mistAlpha.toFixed(3)})`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  // 2. 3 Depth Layers of Linear-Gradient Raindrops
  const totalDrops = Math.round(90 + densityNorm * 290); // 148..380 drops
  const bgCount = Math.round(totalDrops * 0.5);
  const midCount = Math.round(totalDrops * 0.32);
  const fgCount = Math.max(8, totalDrops - bgCount - midCount);

  const layers = [
    {
      // Hậu cảnh (Background): fine, slow, atmospheric
      count: bgCount,
      seedOffset: 1000,
      lenMin: 0.018,
      lenMax: 0.030,
      speedMin: 0.52,
      speedMax: 0.76,
      widthMult: 0.00075,
      alphaMin: 0.12,
      alphaMax: 0.23,
    },
    {
      // Trung cảnh (Midground): balanced, crisp
      count: midCount,
      seedOffset: 2000,
      lenMin: 0.035,
      lenMax: 0.056,
      speedMin: 0.88,
      speedMax: 1.22,
      widthMult: 0.00118,
      alphaMin: 0.26,
      alphaMax: 0.44,
    },
    {
      // Tiền cảnh (Foreground): long, fast, bright sharp streaks
      count: fgCount,
      seedOffset: 3000,
      lenMin: 0.064,
      lenMax: 0.105,
      speedMin: 1.32,
      speedMax: 1.74,
      widthMult: 0.00178,
      alphaMin: 0.46,
      alphaMax: 0.74,
    },
  ];

  // Sharpness refines stroke thickness slightly thinner & crisper while lifting peak highlight
  const widthSharpScale = 1.25 - 0.45 * sharpNorm;
  const peakSharpBoost = 0.72 + 0.45 * sharpNorm;

  ctx.lineCap = 'round';

  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    ctx.lineWidth = Math.max(0.85, shortSide * layer.widthMult * widthSharpScale);

    for (let i = 0; i < layer.count; i++) {
      const seed = layer.seedOffset + i;
      const rx = hash01(seed * 3 + 1);
      const ry = hash01(seed * 3 + 2);
      const rVar = hash01(seed * 3 + 3);
      const rAlpha = hash01(seed * 5 + 7);

      const speed = layer.speedMin + rVar * (layer.speedMax - layer.speedMin);
      const streakLen =
        shortSide * (layer.lenMin + hash01(seed * 7 + 11) * (layer.lenMax - layer.lenMin));

      // Travel cleanly along wind vector (vx, vy) wrapping seamlessly across screen bounds
      const travel = currentTime * speed;
      const yNorm = ((ry + travel * vy) % 1.2) - 0.1;
      const xNorm = (((rx + travel * vx) % 1.2) + 1.2) % 1.2 - 0.1;

      const xTail = xNorm * canvasW;
      const yTail = yNorm * canvasH;
      const xTip = xTail + vx * streakLen;
      const yTip = yTail + vy * streakLen;

      // Smart Sunshower highlight: drops closer to sun cone catch golden warm reflection
      let sunCatch = 0;
      if (isSunshower) {
        const distToSun = Math.hypot(xTip - sunX, yTip - sunY) / Math.max(1, diag);
        sunCatch = sunStrength * Math.max(0.18, 1.0 - distToSun * 0.85);
      }

      const baseR = Math.round(212 + 43 * sunCatch);
      const baseG = Math.round(226 - 2 * sunCatch);
      const baseB = Math.round(244 - 88 * sunCatch);

      const tipR = Math.round(238 + 17 * sunCatch);
      const tipG = Math.round(245 - 6 * sunCatch);
      const tipB = Math.round(255 - 72 * sunCatch);

      const basePeakAlpha =
        (layer.alphaMin + rAlpha * (layer.alphaMax - layer.alphaMin)) *
        rainAlpha *
        peakSharpBoost *
        (1 + 0.28 * sunCatch);
      const peakAlpha = Math.min(0.95, basePeakAlpha);

      const dropGrad = ctx.createLinearGradient(xTail, yTail, xTip, yTip);
      dropGrad.addColorStop(0, `rgba(${baseR}, ${baseG}, ${baseB}, 0)`);
      dropGrad.addColorStop(
        0.55,
        `rgba(${baseR}, ${baseG}, ${baseB}, ${(peakAlpha * 0.42).toFixed(3)})`
      );
      dropGrad.addColorStop(
        0.88,
        `rgba(${tipR}, ${tipG}, ${tipB}, ${peakAlpha.toFixed(3)})`
      );
      dropGrad.addColorStop(
        1,
        `rgba(${tipR}, ${tipG}, ${tipB}, ${(peakAlpha * 0.9).toFixed(3)})`
      );

      ctx.strokeStyle = dropGrad;
      ctx.beginPath();
      ctx.moveTo(xTail, yTail);
      ctx.lineTo(xTip, yTip);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawFloatingDust(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  currentTime: number
) {
  if (!ambient.dustEnabled || ambient.dustOpacity <= 0) return;

  const shortSide = Math.min(canvasW, canvasH);
  const dustAlpha = Math.min(1, ambient.dustOpacity / 100);
  const moteCount = 34;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  for (let i = 0; i < moteCount; i++) {
    const baseX = hash01(i * 11 + 4);
    const baseY = hash01(i * 11 + 8);
    const riseSpeed = 0.014 + hash01(i * 11 + 12) * 0.018;
    const swayPhase = hash01(i * 13 + 5) * Math.PI * 2;
    const swayFreq = 0.35 + hash01(i * 13 + 9) * 0.3;

    const yNorm = (1 + baseY - ((currentTime * riseSpeed) % 1)) % 1;
    const xNorm =
      (baseX + Math.sin(currentTime * swayFreq + swayPhase) * 0.028 + 1) % 1;

    const x = xNorm * canvasW;
    const y = yNorm * canvasH;
    const radius = shortSide * (0.0022 + hash01(i * 17 + 3) * 0.0038);

    const pulse =
      0.5 + 0.5 * Math.sin(currentTime * (0.8 + hash01(i * 19) * 0.6) + swayPhase);
    const alpha = (0.18 + 0.38 * pulse) * dustAlpha;

    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.4);
    glow.addColorStop(0, `rgba(255, 224, 170, ${alpha.toFixed(3)})`);
    glow.addColorStop(0.5, `rgba(240, 185, 115, ${(alpha * 0.4).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(240, 185, 115, 0)');

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAmbientOverlays(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  ambient: AmbientEffectsConfig,
  currentTime: number
) {
  drawGoldenSunlight(ctx, canvasW, canvasH, ambient, currentTime);
  drawHeavyRain(ctx, canvasW, canvasH, ambient, currentTime);
  drawFloatingDust(ctx, canvasW, canvasH, ambient, currentTime);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    if (words.length === 0 || (words.length === 1 && words[0] === '')) {
      continue;
    }
    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }

  return lines.slice(0, 5);
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlayConfig,
  canvasW: number,
  canvasH: number
) {
  const trimmed = overlay.text.trim();
  if (!overlay.enabled || !trimmed) return;

  const shortSide = Math.min(canvasW, canvasH);
  const fontMultiplier =
    overlay.fontSize === 'small' ? 0.032 : overlay.fontSize === 'large' ? 0.054 : 0.042;
  const fontSizePx = Math.max(18, Math.round(shortSide * fontMultiplier));
  const lineHeight = Math.round(fontSizePx * 1.38);
  const marginY = Math.round(canvasH * 0.08);
  const maxTextWidth = Math.round(canvasW * 0.8);

  const fontFamily =
    overlay.fontStyle === 'serif'
      ? '"Lora", Georgia, serif'
      : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';

  ctx.save();
  ctx.font = `500 ${fontSizePx}px ${fontFamily}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';

  const lines = wrapTextLines(ctx, trimmed, maxTextWidth);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const totalTextH = lines.length * lineHeight;

  const backdropAlpha = overlay.backdropEnabled
    ? Math.max(0.05, Math.min(0.9, overlay.backdropOpacity / 100))
    : 0;
  const hasBox = backdropAlpha > 0.02;
  const padX = hasBox ? Math.round(fontSizePx * 0.8) : 0;
  const padY = hasBox ? Math.round(fontSizePx * 0.48) : 0;

  const boxW = maxLineW + padX * 2;
  const boxH = totalTextH + padY * 2;
  const boxX = (canvasW - boxW) / 2;

  let boxY = marginY;
  if (overlay.position === 'center') {
    boxY = (canvasH - boxH) / 2;
  } else if (overlay.position === 'bottom') {
    boxY = canvasH - marginY - boxH;
  }

  if (hasBox) {
    const radius = Math.round(fontSizePx * 0.35);
    ctx.fillStyle = `rgba(14, 12, 10, ${backdropAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, radius);
    ctx.fill();

    if (backdropAlpha > 0.15) {
      ctx.strokeStyle = 'rgba(243, 239, 234, 0.12)';
      ctx.lineWidth = Math.max(1, Math.round(shortSide * 0.0014));
      ctx.stroke();
    }
  }

  if (backdropAlpha < 0.35) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.round(fontSizePx * 0.45);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(fontSizePx * 0.08);
  }

  ctx.fillStyle = overlay.textColor || '#F3EFEA';
  const anchorX = canvasW / 2;

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], anchorX, boxY + padY + i * lineHeight);
  }

  ctx.restore();
}

export interface RenderedFrameInfo {
  currentIndex: number;
  isTransitioning: boolean;
  anchorLabel?: string;
}

export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  images: UploadedImageItem[],
  settings: RenderSettings,
  currentTime: number,
  totalDuration: number,
  audioPlan?: AudioMixPlan
): RenderedFrameInfo {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#121110';
  ctx.fillRect(0, 0, canvasW, canvasH);

  if (images.length === 0) {
    return { currentIndex: 0, isTransitioning: false };
  }

  const slideInfo = resolveSlideAtTime(
    currentTime,
    totalDuration,
    images,
    settings.timingMode,
    settings.crossfadeEnabled,
    settings.transitionDuration,
    audioPlan
  );

  const currentItem = images[slideInfo.currentIndex];
  const nextItem = images[slideInfo.nextIndex] ?? currentItem;

  if (currentItem) {
    drawSlideTransition(
      ctx,
      currentItem,
      nextItem,
      canvasW,
      canvasH,
      settings,
      slideInfo.slideProgress,
      slideInfo.transitionProgress,
      settings.transitionStyle
    );
  }

  applyHealingFilters(ctx, canvasW, canvasH, settings.filters);
  drawAmbientOverlays(ctx, canvasW, canvasH, settings.ambient, currentTime);
  drawTextOverlay(ctx, settings.overlay, canvasW, canvasH);

  return {
    currentIndex: slideInfo.currentIndex,
    isTransitioning: slideInfo.transitionProgress > 0.01,
    anchorLabel: slideInfo.anchorLabel,
  };
}
