import { VideoFormatOption } from '../types/video';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

/**
 * Probes browser MediaRecorder support and returns ordered formats,
 * preferring MP4 (H.264/AAC) when available, then WebM (VP9/VP8).
 */
export function getSupportedVideoFormats(): VideoFormatOption[] {
  if (typeof MediaRecorder === 'undefined') {
    return [];
  }

  const candidates: VideoFormatOption[] = [
    {
      mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      extension: 'mp4',
      label: 'MP4 (H.264 + AAC)',
      shortName: 'MP4',
      codecDescription: 'Tương thích trực tiếp với YouTube & mọi thiết bị',
    },
    {
      mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
      extension: 'mp4',
      label: 'MP4 (H.264 + AAC)',
      shortName: 'MP4',
      codecDescription: 'Tương thích trực tiếp với YouTube & mọi thiết bị',
    },
    {
      mimeType: 'video/mp4',
      extension: 'mp4',
      label: 'MP4',
      shortName: 'MP4',
      codecDescription: 'Định dạng chuẩn YouTube khuyên dùng',
    },
    {
      mimeType: 'video/webm;codecs=vp9,opus',
      extension: 'webm',
      label: 'WebM (VP9 + Opus)',
      shortName: 'WebM',
      codecDescription: 'Chất lượng cao, YouTube hỗ trợ tải lên trực tiếp',
    },
    {
      mimeType: 'video/webm;codecs=vp8,opus',
      extension: 'webm',
      label: 'WebM (VP8 + Opus)',
      shortName: 'WebM',
      codecDescription: 'Độ tương thích trình duyệt cao, YouTube hỗ trợ',
    },
    {
      mimeType: 'video/webm',
      extension: 'webm',
      label: 'WebM',
      shortName: 'WebM',
      codecDescription: 'YouTube hỗ trợ tải lên trực tiếp',
    },
  ];

  const supported: VideoFormatOption[] = [];
  const seenExt = new Set<string>();

  for (const item of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(item.mimeType)) {
        // Keep the best codec per container extension (MP4 and WebM)
        if (!seenExt.has(item.extension)) {
          supported.push(item);
          seenExt.add(item.extension);
        }
      }
    } catch {
      // Ignore probe error
    }
  }

  return supported;
}
