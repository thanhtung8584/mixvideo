import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Film,
  GripVertical,
  ImagePlus,
  Pause,
  Play,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SlideTimingMode, UploadedImageItem } from '../types/video';
import { formatTime } from '../utils/formatters';

interface MediaUploadSectionProps {
  images: UploadedImageItem[];
  totalAudioDuration: number;
  hasAudioTracks: boolean;
  onAddImages: (files: FileList | File[]) => Promise<void>;
  onRemoveImage: (id: string) => void;
  onMoveImage: (index: number, direction: -1 | 1) => void;
  onUpdateImage: (id: string, patch: Partial<UploadedImageItem>) => void;
  onAutoFillTimeRangesFromAudio: () => void;
  imageError: string | null;
  timingMode: SlideTimingMode;
  onChangeTimingMode: (mode: SlideTimingMode) => void;
  transportState: {
    isPlaying: boolean;
    currentTime: number;
    duration: number;
  };
  onTogglePlay: () => void;
  onSeekTime: (seconds: number) => void;
  disabled?: boolean;
}

const TIMING_MODE_OPTIONS: { value: SlideTimingMode; label: string }[] = [
  { value: 'auto', label: 'Chia đều theo MP3' },
  { value: 'custom', label: 'Số giây từng mục' },
  { value: 'audio-track', label: 'Neo theo file âm thanh' },
  { value: 'time-range', label: 'Neo theo mốc giây' },
];

export const MediaUploadSection: React.FC<MediaUploadSectionProps> = ({
  images,
  totalAudioDuration,
  hasAudioTracks,
  onAddImages,
  onRemoveImage,
  onMoveImage,
  onUpdateImage,
  onAutoFillTimeRangesFromAudio,
  imageError,
  timingMode,
  onChangeTimingMode,
  transportState,
  onTogglePlay,
  onSeekTime,
  disabled = false,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingImg, setIsDraggingImg] = useState(false);

  const autoSecondsPerImage =
    images.length > 0 && totalAudioDuration > 0
      ? (totalAudioDuration / images.length).toFixed(1)
      : null;

  const customCycleTotal = images.reduce(
    (sum, item) => sum + Math.max(1, item.durationSeconds || 1),
    0
  );

  const timelineMax = Math.max(1, transportState.duration || 1);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F3EFEA]">
            1. Ảnh tĩnh / Video nền &amp; Neo mốc
          </h2>
          {images.length > 1 ? (
            <p className="text-[11px] text-[#A8A095]">
              Kéo mục xuống thẻ âm thanh bên dưới để neo nhanh
            </p>
          ) : (
            <p className="text-[11px] text-[#A8A095]">
              JPG, PNG, WEBP hoặc Video MP4, WEBM, MOV
            </p>
          )}
        </div>
        {images.length > 0 && (
          <span className="font-mono-tabular text-xs text-[#A8A095]">
            {images.length} tệp
          </span>
        )}
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,video/*,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,.m4v"
        multiple
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddImages(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDraggingImg(true);
        }}
        onDragLeave={() => setIsDraggingImg(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingImg(false);
          if (!disabled && e.dataTransfer.files.length > 0) {
            onAddImages(e.dataTransfer.files);
          }
        }}
        onClick={() => !disabled && imageInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault();
            imageInputRef.current?.click();
          }
        }}
        className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition-colors ${
          disabled
            ? 'cursor-not-allowed border-[#F3EFEA]/10 bg-[#1E1C19]/50 opacity-50'
            : isDraggingImg
              ? 'cursor-pointer border-[#D99B52] bg-[#D99B52]/10'
              : 'cursor-pointer border-[#F3EFEA]/15 bg-[#1E1C19] hover:border-[#F3EFEA]/30 hover:bg-[#24211D]'
        }`}
      >
        <ImagePlus className="h-5 w-5 text-[#A8A095]" />
        <p className="text-xs font-medium text-[#F3EFEA]">
          {images.length === 0
            ? 'Tải lên ảnh tĩnh hoặc video nền'
            : 'Thêm ảnh hoặc video khác (JPG, PNG, WEBP, MP4, WEBM, MOV)'}
        </p>
      </div>

      {imageError && <p className="text-xs text-rose-400">{imageError}</p>}

      {images.length > 0 && (
        <div className="space-y-3">
          {images.length > 1 && (
            <div className="space-y-2.5 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
              <span className="block text-xs font-medium text-[#E2DDD6]">
                Cách phân bổ &amp; neo khung hình
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-md bg-[#121110] p-1">
                {TIMING_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeTimingMode(opt.value)}
                    className={`rounded px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      timingMode === opt.value
                        ? 'bg-[#2E2A25] text-[#F3EFEA]'
                        : 'text-[#A8A095] hover:text-[#F3EFEA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {timingMode === 'auto' && (
                <p className="text-[11px] text-[#A8A095]">
                  {autoSecondsPerImage
                    ? `Mỗi ảnh/video xuất hiện khoảng ${autoSecondsPerImage} giây theo tổng thời lượng âm thanh.`
                    : 'Thêm âm thanh hoặc dùng thời lượng video mặc định.'}
                </p>
              )}

              {timingMode === 'custom' && (
                <p className="text-[11px] text-[#A8A095]">
                  Tổng chu kỳ:{' '}
                  <span className="font-mono-tabular text-[#F3EFEA]">
                    {formatTime(customCycleTotal)}
                  </span>
                  {totalAudioDuration > 0 && customCycleTotal < totalAudioDuration
                    ? ' · Sẽ tự lặp nhẹ nhàng đến hết âm thanh.'
                    : '.'}
                </p>
              )}

              {timingMode === 'audio-track' && (
                <p className="text-[11px] text-[#A8A095]">
                  Kéo ảnh/video thả xuống tệp âm thanh hoặc chọn trực tiếp ở mục &ldquo;Gán ảnh neo&rdquo; bên dưới.
                </p>
              )}

              {timingMode === 'time-range' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-[#A8A095]">
                    Nhập khoảng giây bắt đầu – kết thúc cho từng mục.
                  </p>
                  {hasAudioTracks && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={onAutoFillTimeRangesFromAudio}
                      className="text-[11px] font-medium text-[#D99B52] hover:underline"
                    >
                      Tự điền mốc từ âm thanh
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            {images.map((item, idx) => {
              const isVideo = item.mediaType === 'video';
              const thumbSrc = isVideo ? item.thumbnailUrl : item.url;
              return (
                <div
                  key={item.id}
                  draggable={!disabled && images.length > 1}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-healing-image-id', item.id);
                    e.dataTransfer.effectAllowed = 'link';
                  }}
                  className="space-y-2 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    {images.length > 1 && (
                      <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#6E675F]" />
                    )}
                    <div className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-[#121110]">
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Film className="h-4 w-4 text-[#A8A095]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-medium text-[#F3EFEA]"
                        title={item.name}
                      >
                        {isVideo ? `Video #${idx + 1}` : `Ảnh #${idx + 1}`} · {item.name}
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#A8A095]">
                        {item.width}×{item.height}
                        {isVideo && item.videoDuration
                          ? ` · ${formatTime(item.videoDuration)} (tự lặp)`
                          : ''}
                      </p>
                    </div>

                    {images.length > 1 && timingMode === 'custom' && (
                      <div className="flex shrink-0 items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={3600}
                          step={1}
                          disabled={disabled}
                          aria-label={`Thời lượng mục ${idx + 1} (giây)`}
                          value={item.durationSeconds}
                          onChange={(e) => {
                            const v = Math.max(
                              1,
                              Math.min(3600, Number(e.target.value) || 1)
                            );
                            onUpdateImage(item.id, { durationSeconds: v });
                          }}
                          className="font-mono-tabular w-14 rounded border border-[#F3EFEA]/15 bg-[#121110] px-2 py-1 text-right text-xs text-[#F3EFEA] focus:border-[#D99B52] focus:outline-none"
                        />
                        <span className="text-[11px] text-[#A8A095]">s</span>
                      </div>
                    )}

                    <div className="flex shrink-0 items-center gap-0.5">
                      {images.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={disabled || idx === 0}
                            onClick={() => onMoveImage(idx, -1)}
                            title="Đưa lên trước"
                            className="rounded p-1 text-[#A8A095] hover:bg-[#F3EFEA]/10 hover:text-[#F3EFEA] disabled:opacity-30"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={disabled || idx === images.length - 1}
                            onClick={() => onMoveImage(idx, 1)}
                            title="Đưa ra sau"
                            className="rounded p-1 text-[#A8A095] hover:bg-[#F3EFEA]/10 hover:text-[#F3EFEA] disabled:opacity-30"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemoveImage(item.id)}
                        title="Xóa"
                        className="rounded p-1 text-[#A8A095] hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Original Video Audio Controls + Quick Preview Transport */}
                  {isVideo && (
                    <div className="space-y-2 border-t border-[#F3EFEA]/10 pt-2.5">
                      <div className="flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            onUpdateImage(item.id, {
                              videoMuted: !item.videoMuted,
                            })
                          }
                          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                            item.videoMuted
                              ? 'border-[#F3EFEA]/15 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA]'
                              : 'border-[#D99B52]/40 bg-[#D99B52]/12 text-[#D99B52]'
                          }`}
                        >
                          {item.videoMuted ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5" />
                              Đã tắt tiếng gốc
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              Âm thanh gốc: Bật
                            </>
                          )}
                        </button>

                        <div className="flex flex-1 items-center gap-2">
                          <span className="text-[11px] text-[#A8A095] whitespace-nowrap">
                            Âm lượng
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            disabled={disabled || item.videoMuted}
                            value={item.videoMuted ? 0 : item.videoVolume}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              onUpdateImage(item.id, {
                                videoVolume: val,
                                videoMuted: val === 0,
                              });
                            }}
                            aria-label={`Âm lượng gốc của ${item.name}`}
                            className="studio-slider flex-1 disabled:opacity-35"
                          />
                          <span className="font-mono-tabular w-8 text-right text-[11px] text-[#F3EFEA]">
                            {item.videoMuted ? 0 : item.videoVolume}%
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={onTogglePlay}
                          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#F3EFEA]/10 bg-[#121110] px-2.5 text-[11px] font-medium text-[#F3EFEA] hover:border-[#F3EFEA]/25 transition-colors whitespace-nowrap"
                        >
                          {transportState.isPlaying ? (
                            <>
                              <Pause className="h-3 w-3" />
                              Dừng
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" />
                              Xem thử
                            </>
                          )}
                        </button>

                        <input
                          type="range"
                          min={0}
                          max={timelineMax}
                          step={0.05}
                          disabled={disabled}
                          value={Math.min(timelineMax, transportState.currentTime)}
                          onChange={(e) => onSeekTime(Number(e.target.value))}
                          aria-label="Thanh tua xem trước video"
                          className="studio-slider flex-1"
                        />

                        <span className="font-mono-tabular shrink-0 text-[11px] text-[#A8A095]">
                          {formatTime(transportState.currentTime)} / {formatTime(timelineMax)}
                        </span>
                      </div>

                      {item.hasOriginalAudio === false && (
                        <p className="text-[11px] text-[#8D857B]">
                          Không phát hiện kênh âm thanh gốc giải mã được trong tệp video này.
                        </p>
                      )}
                    </div>
                  )}

                  {images.length > 1 && timingMode === 'time-range' && (
                    <div className="flex items-center gap-2 border-t border-[#F3EFEA]/8 pt-2 text-[11px] text-[#A8A095]">
                      <span>Từ giây:</span>
                      <input
                        type="number"
                        min={0}
                        max={36000}
                        step={1}
                        disabled={disabled}
                        value={item.anchorStartSeconds}
                        onChange={(e) =>
                          onUpdateImage(item.id, {
                            anchorStartSeconds: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="font-mono-tabular w-16 rounded border border-[#F3EFEA]/15 bg-[#121110] px-2 py-0.5 text-right text-[#F3EFEA] focus:border-[#D99B52] focus:outline-none"
                      />
                      <span>đến giây:</span>
                      <input
                        type="number"
                        min={1}
                        max={36000}
                        step={1}
                        disabled={disabled}
                        value={item.anchorEndSeconds}
                        onChange={(e) =>
                          onUpdateImage(item.id, {
                            anchorEndSeconds: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="font-mono-tabular w-16 rounded border border-[#F3EFEA]/15 bg-[#121110] px-2 py-0.5 text-right text-[#F3EFEA] focus:border-[#D99B52] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
