import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  RotateCcw,
  Square,
} from 'lucide-react';
import {
  ExportedVideoResult,
  ExportFps,
  ExportStatus,
  VideoFormatOption,
} from '../types/video';
import { formatFileSize, formatTime } from '../utils/formatters';

interface ExportPanelProps {
  supportedFormats: VideoFormatOption[];
  selectedFormat: VideoFormatOption | null;
  onSelectFormat: (format: VideoFormatOption) => void;
  hasImages: boolean;
  hasAudio: boolean;
  hasVideoMedia: boolean;
  videoAudioSummary?: string | null;
  audioDuration: number;
  width: number;
  height: number;
  fps: ExportFps;
  status: ExportStatus;
  progress: number;
  elapsedSeconds: number;
  errorMessage: string | null;
  exportedVideo: ExportedVideoResult | null;
  onStartExport: () => void;
  onCancelExport: () => void;
  onResetExport: () => void;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  supportedFormats,
  selectedFormat,
  onSelectFormat,
  hasImages,
  hasAudio,
  hasVideoMedia,
  videoAudioSummary,
  audioDuration,
  width,
  height,
  fps,
  status,
  progress,
  elapsedSeconds,
  errorMessage,
  exportedVideo,
  onStartExport,
  onCancelExport,
  onResetExport,
}) => {
  const isBusy = status === 'preparing' || status === 'rendering';
  const canExport =
    hasImages && (hasAudio || hasVideoMedia) && Boolean(selectedFormat) && !isBusy;
  const isWebMOnly =
    supportedFormats.length > 0 &&
    !supportedFormats.some((f) => f.extension === 'mp4');

  return (
    <div className="space-y-4 rounded-xl border border-[#F3EFEA]/10 bg-[#191715] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#F3EFEA]">
            Xuất video chữa lành cho YouTube
          </h2>
          <p className="text-xs text-[#A8A095]">
            Render bằng HTML5 Canvas + Web Audio API + MediaRecorder ngay trong trình duyệt.
          </p>
        </div>

        {supportedFormats.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#A8A095]">Định dạng:</span>
            <div className="flex items-center gap-1 rounded-lg border border-[#F3EFEA]/10 bg-[#121110] p-1">
              {supportedFormats.map((fmt) => {
                const active = selectedFormat?.mimeType === fmt.mimeType;
                return (
                  <button
                    key={fmt.mimeType}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSelectFormat(fmt)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#2E2A25] text-[#F3EFEA]'
                        : 'text-[#A8A095] hover:text-[#F3EFEA]'
                    } disabled:opacity-50`}
                  >
                    {fmt.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Browser format & compatibility warning */}
      {selectedFormat ? (
        <div className="space-y-1.5 text-xs text-[#A8A095]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-[#E2DDD6]">{selectedFormat.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {width}×{height} · {fps} fps
            </span>
            <span aria-hidden="true">·</span>
            <span>{selectedFormat.codecDescription}</span>
          </div>
          {isWebMOnly && (
            <p className="text-amber-300/90">
              Cảnh báo định dạng trình duyệt: Trình duyệt hiện tại chỉ hỗ trợ xuất tệp WebM (chưa hỗ trợ MP4 trực tiếp). YouTube vẫn nhận tải lên tệp WebM bình thường.
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          Trình duyệt của bạn không hỗ trợ ghi hình MediaRecorder. Vui lòng dùng Chrome, Edge hoặc Safari phiên bản mới.
        </div>
      )}

      {/* Persistent reminder bar for long renders & audio verification */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#D99B52]/30 bg-[#D99B52]/8 px-3.5 py-3 text-xs leading-relaxed text-[#E9DFD3]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D99B52]" />
        <div className="space-y-1">
          <p className="font-medium text-[#F3EFEA]">
            Nhắc nhở khi render clip kể chuyện dài
          </p>
          <p className="text-[#C7BEB2]">
            Hãy giữ tab trình duyệt này luôn mở (không thu nhỏ hoặc chuyển tab quá lâu) suốt quá trình xuất để video không bị khựng hình. Sau khi xuất xong, nhớ nghe và xem lại âm thanh khớp hình trước khi đăng lên YouTube.
          </p>
        </div>
      </div>

      {status === 'error' && errorMessage && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}

      {!isBusy && status !== 'completed' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="space-y-0.5 text-xs text-[#A8A095]">
            <div>
              {!hasImages
                ? 'Hãy tải lên ít nhất 1 ảnh tĩnh hoặc video nền để tiếp tục.'
                : !hasAudio && !hasVideoMedia
                  ? 'Hãy tải lên và bật ít nhất 1 tệp âm thanh (MP3, WAV, M4A hoặc OGG).'
                  : `Thời lượng video xuất: ${formatTime(audioDuration)}`}
            </div>
            {videoAudioSummary && (
              <div className="text-[11px] text-[#D99B52]">{videoAudioSummary}</div>
            )}
          </div>

          <button
            type="button"
            disabled={!canExport}
            onClick={onStartExport}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D99B52] px-5 py-2.5 text-sm font-semibold text-[#121110] hover:bg-[#E2AA66] disabled:cursor-not-allowed disabled:bg-[#F3EFEA]/10 disabled:text-[#6E675F] transition-colors whitespace-nowrap shrink-0"
          >
            <Film className="h-4 w-4" />
            Bắt đầu xuất video
          </button>
        </div>
      )}

      {isBusy && (
        <div className="space-y-3 rounded-lg border border-[#F3EFEA]/10 bg-[#121110] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-[#F3EFEA]">
              <Loader2 className="h-4 w-4 animate-spin text-[#D99B52]" />
              <span>
                {status === 'preparing'
                  ? 'Đang chuẩn bị luồng âm thanh & khung hình...'
                  : 'Đang render video & hòa âm...'}
              </span>
            </div>
            <span className="font-mono-tabular text-sm font-semibold text-[#F3EFEA]">
              {Math.round(progress)}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3EFEA]/10">
            <div
              className="h-full rounded-full bg-[#D99B52] transition-[width] duration-200"
              style={{ width: `${Math.min(100, Math.max(2, progress))}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="font-mono-tabular text-xs text-[#A8A095]">
              Tiến độ: {formatTime(elapsedSeconds)} / {formatTime(audioDuration)}
            </span>

            <button
              type="button"
              onClick={onCancelExport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#F3EFEA]/15 bg-[#221F1C] px-3 py-1.5 text-xs font-medium text-[#F3EFEA] hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-200 transition-colors"
            >
              <Square className="h-3 w-3 fill-current" />
              Hủy render
            </button>
          </div>
        </div>
      )}

      {status === 'completed' && exportedVideo && (
        <div className="space-y-4 rounded-lg border border-emerald-500/30 bg-[#121110] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Đã xuất video xong — hãy kiểm tra âm thanh trước khi đăng</span>
            </div>
            <div className="font-mono-tabular text-xs text-[#A8A095]">
              {exportedVideo.extension.toUpperCase()} · {exportedVideo.width}×{exportedVideo.height} ·{' '}
              {exportedVideo.fps}fps · {formatFileSize(exportedVideo.sizeBytes)} ·{' '}
              {formatTime(exportedVideo.duration)}
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#F3EFEA]/10 bg-black">
            <video
              src={exportedVideo.url}
              controls
              playsInline
              className="max-h-[360px] w-full object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onResetExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F3EFEA]/15 bg-[#1E1C19] px-3.5 py-2 text-xs font-medium text-[#E2DDD6] hover:bg-[#282521] hover:text-[#F3EFEA] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Chỉnh sửa & xuất lại
            </button>

            <a
              href={exportedVideo.url}
              download={exportedVideo.filename}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Tải video về máy ({exportedVideo.extension.toUpperCase()})
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
