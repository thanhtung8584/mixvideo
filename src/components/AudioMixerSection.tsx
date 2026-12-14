import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Link2Off,
  Music,
  Pause,
  Play,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AudioMixConfig,
  AudioTrackItem,
  AudioTrackRole,
  SlideTimingMode,
  UploadedImageItem,
} from '../types/video';
import { AudioMixPlan } from '../utils/audioMixer';
import { formatFileSize, formatTime } from '../utils/formatters';

interface AudioMixerSectionProps {
  tracks: AudioTrackItem[];
  mixConfig: AudioMixConfig;
  mixPlan: AudioMixPlan;
  images: UploadedImageItem[];
  slideTimingMode: SlideTimingMode;
  isDecodingAudio: boolean;
  audioError: string | null;
  onAddTracks: (files: FileList | File[]) => Promise<void>;
  onRemoveTrack: (id: string) => void;
  onMoveTrack: (index: number, direction: -1 | 1) => void;
  onUpdateTrack: (id: string, patch: Partial<AudioTrackItem>) => void;
  onUpdateMixConfig: (patch: Partial<AudioMixConfig>) => void;
  onAutoStackMainTracks: () => void;
  onEnableAudioAnchorMode: () => void;
  disabled?: boolean;
}

export const AudioMixerSection: React.FC<AudioMixerSectionProps> = ({
  tracks,
  mixConfig,
  mixPlan,
  images,
  slideTimingMode,
  isDecodingAudio,
  audioError,
  onAddTracks,
  onRemoveTrack,
  onMoveTrack,
  onUpdateTrack,
  onUpdateMixConfig,
  onAutoStackMainTracks,
  onEnableAudioAnchorMode,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const soloAudioRef = useRef<HTMLAudioElement>(null);

  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [soloTrackId, setSoloTrackId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      soloAudioRef.current?.pause();
    };
  }, []);

  const toggleSoloPreview = async (track: AudioTrackItem) => {
    const el = soloAudioRef.current;
    if (!el) return;

    if (soloTrackId === track.id) {
      el.pause();
      setSoloTrackId(null);
      return;
    }

    el.src = track.url;
    el.volume = Math.min(1, track.volume / 100);
    try {
      await el.play();
      setSoloTrackId(track.id);
    } catch {
      setSoloTrackId(null);
    }
  };

  const hasMain = tracks.some((t) => t.enabled && t.role === 'main');
  const hasBackground = tracks.some((t) => t.enabled && t.role === 'background');
  const mainCount = tracks.filter((t) => t.enabled && t.role === 'main').length;

  return (
    <section className="space-y-4">
      <audio
        ref={soloAudioRef}
        onEnded={() => setSoloTrackId(null)}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F3EFEA]">
            2. Đa âm thanh &amp; Phối trộn
          </h2>
          <p className="text-[11px] text-[#A8A095]">
            MP3, WAV, M4A, OGG · Tải nhiều tệp &amp; phân vai Chính / Nền
          </p>
        </div>
        {tracks.length > 0 && (
          <span className="font-mono-tabular text-xs text-[#D99B52]">
            Tổng: {formatTime(mixPlan.totalDuration)}
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,.mp3,.wav,.m4a,.ogg"
        disabled={disabled || isDecodingAudio}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddTracks(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isDecodingAudio) setIsDraggingFiles(true);
        }}
        onDragLeave={() => setIsDraggingFiles(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFiles(false);
          if (!disabled && !isDecodingAudio && e.dataTransfer.files.length > 0) {
            onAddTracks(e.dataTransfer.files);
          }
        }}
        onClick={() => !disabled && !isDecodingAudio && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !isDecodingAudio) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex items-center justify-center gap-2.5 rounded-lg border border-dashed px-4 py-3.5 text-center transition-colors ${
          disabled || isDecodingAudio
            ? 'cursor-wait border-[#F3EFEA]/10 bg-[#1E1C19]/50 opacity-70'
            : isDraggingFiles
              ? 'cursor-pointer border-[#D99B52] bg-[#D99B52]/10'
              : 'cursor-pointer border-[#F3EFEA]/15 bg-[#1E1C19] hover:border-[#F3EFEA]/30 hover:bg-[#24211D]'
        }`}
      >
        {tracks.length === 0 ? (
          <Music className="h-4 w-4 text-[#A8A095]" />
        ) : (
          <Plus className="h-4 w-4 text-[#D99B52]" />
        )}
        <span className="text-xs font-medium text-[#F3EFEA]">
          {isDecodingAudio
            ? 'Đang giải mã tệp âm thanh...'
            : tracks.length === 0
              ? 'Tải lên nhiều tệp âm thanh (Giọng kể + Nhạc nền / Mưa)'
              : 'Thêm tệp âm thanh khác'}
        </span>
      </div>

      {audioError && <p className="text-xs text-rose-400">{audioError}</p>}

      {/* Track List */}
      {tracks.length > 0 && (
        <div className="space-y-2.5">
          {tracks.map((track, idx) => {
            const isSoloPlaying = soloTrackId === track.id;
            const anchoredImg = images.find((i) => i.id === track.anchoredImageId);
            const isDragHover = dragOverTrackId === track.id;

            return (
              <div
                key={track.id}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-healing-image-id')) {
                    e.preventDefault();
                    setDragOverTrackId(track.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverTrackId === track.id) setDragOverTrackId(null);
                }}
                onDrop={(e) => {
                  const imgId = e.dataTransfer.getData('application/x-healing-image-id');
                  if (imgId) {
                    e.preventDefault();
                    setDragOverTrackId(null);
                    onUpdateTrack(track.id, { anchoredImageId: imgId });
                    if (slideTimingMode !== 'audio-track') {
                      onEnableAudioAnchorMode();
                    }
                  }
                }}
                className={`space-y-2.5 rounded-lg border p-3 transition-colors ${
                  isDragHover
                    ? 'border-[#D99B52] bg-[#D99B52]/10'
                    : track.enabled
                      ? 'border-[#F3EFEA]/12 bg-[#1E1C19]'
                      : 'border-[#F3EFEA]/5 bg-[#181614] opacity-60'
                }`}
              >
                {/* Row 1: Enable switch, Title, Solo Play, Reorder, Delete */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={track.enabled}
                    aria-label={`Bật tắt ${track.name}`}
                    disabled={disabled}
                    onClick={() => onUpdateTrack(track.id, { enabled: !track.enabled })}
                    className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      track.enabled
                        ? 'border-[#D99B52] bg-[#D99B52]'
                        : 'border-[#F3EFEA]/15 bg-[#121110]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 transform rounded-full bg-[#121110] transition-transform ${
                        track.enabled ? 'translate-x-3' : 'translate-x-0.5'
                      }`}
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-xs font-medium text-[#F3EFEA]"
                      title={track.name}
                    >
                      {idx + 1}. {track.name}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#A8A095]">
                      {formatTime(track.duration)} · {formatFileSize(track.sizeBytes)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSoloPreview(track)}
                    title={isSoloPlaying ? 'Dừng nghe thử' : 'Nghe thử file này'}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#2B2723] text-[#F3EFEA] hover:bg-[#38332E]"
                  >
                    {isSoloPlaying ? (
                      <Pause className="h-3 w-3" />
                    ) : (
                      <Play className="h-3 w-3 translate-x-[0.5px]" />
                    )}
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => onMoveTrack(idx, -1)}
                      title="Đưa lên"
                      className="rounded p-1 text-[#A8A095] hover:bg-[#F3EFEA]/10 hover:text-[#F3EFEA] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === tracks.length - 1}
                      onClick={() => onMoveTrack(idx, 1)}
                      title="Đưa xuống"
                      className="rounded p-1 text-[#A8A095] hover:bg-[#F3EFEA]/10 hover:text-[#F3EFEA] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        if (soloTrackId === track.id) {
                          soloAudioRef.current?.pause();
                          setSoloTrackId(null);
                        }
                        onRemoveTrack(track.id);
                      }}
                      title="Xóa âm thanh"
                      className="rounded p-1 text-[#A8A095] hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Row 2: Role selector + Volume slider */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="grid grid-cols-2 gap-1 rounded bg-[#121110] p-0.5">
                    {(
                      [
                        { value: 'main', label: 'Âm thanh chính' },
                        { value: 'background', label: 'Âm thanh nền' },
                      ] as { value: AudioTrackRole; label: string }[]
                    ).map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onUpdateTrack(track.id, {
                            role: r.value,
                            volume:
                              r.value === 'background' && track.volume === 100
                                ? 45
                                : r.value === 'main' && track.volume <= 50
                                  ? 100
                                  : track.volume,
                          })
                        }
                        className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          track.role === r.value
                            ? r.value === 'main'
                              ? 'bg-[#D99B52] text-[#121110]'
                              : 'bg-[#2E2A25] text-[#F3EFEA]'
                            : 'text-[#A8A095] hover:text-[#F3EFEA]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex min-w-[140px] flex-1 items-center gap-2">
                    <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#A8A095]" />
                    <input
                      type="range"
                      min={0}
                      max={150}
                      step={1}
                      disabled={disabled}
                      value={track.volume}
                      onChange={(e) =>
                        onUpdateTrack(track.id, { volume: Number(e.target.value) })
                      }
                      className="studio-slider flex-1"
                      aria-label={`Âm lượng ${track.name}`}
                    />
                    <span className="font-mono-tabular w-9 text-right text-[11px] text-[#A8A095]">
                      {track.volume}%
                    </span>
                  </div>
                </div>

                {/* Row 3: Layer mode offset/loop OR Anchor image drop/select */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EFEA]/8 pt-2">
                  {mixConfig.mode === 'layer' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[11px] text-[#A8A095]">
                        <span>Bắt đầu lúc:</span>
                        <input
                          type="number"
                          min={0}
                          max={36000}
                          step={0.5}
                          disabled={disabled}
                          value={track.startOffsetSeconds}
                          onChange={(e) =>
                            onUpdateTrack(track.id, {
                              startOffsetSeconds: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="font-mono-tabular w-14 rounded border border-[#F3EFEA]/15 bg-[#121110] px-1.5 py-0.5 text-right text-[11px] text-[#F3EFEA] focus:border-[#D99B52] focus:outline-none"
                        />
                        <span>giây</span>
                      </label>

                      {track.role === 'background' && (
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#A8A095]">
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={track.loopToProjectEnd}
                            onChange={(e) =>
                              onUpdateTrack(track.id, {
                                loopToProjectEnd: e.target.checked,
                              })
                            }
                            className="accent-[#D99B52]"
                          />
                          <span>Lặp hết bài</span>
                        </label>
                      )}
                    </div>
                  )}

                  {/* Image anchor picker (always available for easy drag/drop or click) */}
                  {images.length > 0 && (
                    <div className="flex items-center gap-1.5 ml-auto">
                      {anchoredImg ? (
                        <div className="flex items-center gap-1.5 rounded border border-[#D99B52]/40 bg-[#121110] px-1.5 py-0.5">
                          <img
                            src={anchoredImg.url}
                            alt={anchoredImg.name}
                            className="h-4 w-6 rounded-sm object-cover"
                          />
                          <select
                            disabled={disabled}
                            value={track.anchoredImageId ?? ''}
                            onChange={(e) => {
                              const nextVal = e.target.value || null;
                              onUpdateTrack(track.id, { anchoredImageId: nextVal });
                              if (nextVal && slideTimingMode !== 'audio-track') {
                                onEnableAudioAnchorMode();
                              }
                            }}
                            aria-label={`Chọn ảnh neo cho ${track.name}`}
                            className="bg-transparent text-[11px] text-[#F3EFEA] focus:outline-none"
                          >
                            {images.map((img, iIdx) => (
                              <option
                                key={img.id}
                                value={img.id}
                                className="bg-[#191715] text-[#F3EFEA]"
                              >
                                Neo ảnh #{iIdx + 1}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              onUpdateTrack(track.id, { anchoredImageId: null })
                            }
                            title="Bỏ neo ảnh"
                            className="text-[#A8A095] hover:text-rose-300"
                          >
                            <Link2Off className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-[11px] text-[#A8A095]">
                          <ImageIcon className="h-3 w-3" />
                          <select
                            disabled={disabled}
                            value=""
                            onChange={(e) => {
                              const nextVal = e.target.value || null;
                              onUpdateTrack(track.id, { anchoredImageId: nextVal });
                              if (nextVal && slideTimingMode !== 'audio-track') {
                                onEnableAudioAnchorMode();
                              }
                            }}
                            aria-label={`Gán ảnh neo cho ${track.name}`}
                            className="rounded border border-[#F3EFEA]/10 bg-[#121110] px-1.5 py-0.5 text-[11px] text-[#A8A095] hover:text-[#F3EFEA] focus:outline-none"
                          >
                            <option value="" className="bg-[#191715]">
                              + Gán / kéo ảnh neo
                            </option>
                            {images.map((img, iIdx) => (
                              <option
                                key={img.id}
                                value={img.id}
                                className="bg-[#191715] text-[#F3EFEA]"
                              >
                                Ảnh #{iIdx + 1} · {img.name.slice(0, 18)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mixing Mechanism Settings (Layer vs Sequential + Ducking) */}
      {tracks.length > 0 && (
        <div className="space-y-3 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#E2DDD6]">
              Cơ chế phối trộn âm thanh
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-md bg-[#121110] p-1">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onUpdateMixConfig({ mode: 'layer' })}
                className={`rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mixConfig.mode === 'layer'
                    ? 'bg-[#2E2A25] text-[#F3EFEA]'
                    : 'text-[#A8A095] hover:text-[#F3EFEA]'
                }`}
              >
                Nối đè lên nhau (Layer)
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onUpdateMixConfig({ mode: 'sequential' })}
                className={`rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mixConfig.mode === 'sequential'
                    ? 'bg-[#2E2A25] text-[#F3EFEA]'
                    : 'text-[#A8A095] hover:text-[#F3EFEA]'
                }`}
              >
                Nối liên tiếp (Chain)
              </button>
            </div>
          </div>

          {mixConfig.mode === 'layer' ? (
            <div className="space-y-2">
              <p className="text-[11px] leading-relaxed text-[#A8A095]">
                Xếp chồng nhạc nền/tiếng mưa từ 00:00 và đặt các đoạn giọng kể theo mốc giây bắt đầu.
              </p>
              {mainCount > 1 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onAutoStackMainTracks}
                  className="w-full rounded-md border border-[#D99B52]/40 bg-[#121110] px-3 py-1.5 text-xs font-medium text-[#D99B52] hover:bg-[#D99B52]/10 transition-colors"
                >
                  Tự động xếp nối tiếp các giọng chính trên nền
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 border-t border-[#F3EFEA]/10 pt-2.5">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#A8A095]">
                  <span>Khoảng lặng nghỉ giữa các đoạn (Gap)</span>
                  <span className="font-mono-tabular">
                    {mixConfig.gapSeconds.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.1}
                  disabled={disabled}
                  value={mixConfig.gapSeconds}
                  onChange={(e) =>
                    onUpdateMixConfig({ gapSeconds: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              {mixConfig.gapSeconds <= 0.05 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Crossfade gối đầu khi nối liền</span>
                    <span className="font-mono-tabular">
                      {mixConfig.crossfadeSeconds.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    disabled={disabled}
                    value={mixConfig.crossfadeSeconds}
                    onChange={(e) =>
                      onUpdateMixConfig({
                        crossfadeSeconds: Number(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#A8A095]">
                    <span>Fade-in đầu</span>
                    <span className="font-mono-tabular">
                      {mixConfig.fadeInSeconds.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    disabled={disabled}
                    value={mixConfig.fadeInSeconds}
                    onChange={(e) =>
                      onUpdateMixConfig({ fadeInSeconds: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#A8A095]">
                    <span>Fade-out cuối</span>
                    <span className="font-mono-tabular">
                      {mixConfig.fadeOutSeconds.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    disabled={disabled}
                    value={mixConfig.fadeOutSeconds}
                    onChange={(e) =>
                      onUpdateMixConfig({ fadeOutSeconds: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[#A8A095]">
                  <span>Chống bụp/click đầu-cuối clip (Micro-fade)</span>
                  <span className="font-mono-tabular">{mixConfig.microFadeMs} ms</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={80}
                  step={5}
                  disabled={disabled}
                  value={mixConfig.microFadeMs}
                  onChange={(e) =>
                    onUpdateMixConfig({ microFadeMs: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}

          {/* Auto-Ducking Control */}
          {hasMain && hasBackground && (
            <div className="space-y-2 border-t border-[#F3EFEA]/10 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-medium text-[#F3EFEA]">
                    Tự động hạ nhạc nền khi có lời kể (Ducking)
                  </span>
                  <span className="text-[11px] text-[#A8A095]">
                    Giảm nhẹ âm lượng nền để giọng kể luôn rõ ràng
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mixConfig.duckingEnabled}
                  aria-label="Bật tắt tự động hạ nền Ducking"
                  disabled={disabled}
                  onClick={() =>
                    onUpdateMixConfig({
                      duckingEnabled: !mixConfig.duckingEnabled,
                    })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                    mixConfig.duckingEnabled
                      ? 'border-[#D99B52] bg-[#D99B52]'
                      : 'border-[#F3EFEA]/15 bg-[#121110]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#121110] transition-transform ${
                      mixConfig.duckingEnabled ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {mixConfig.duckingEnabled && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#A8A095]">
                    <span>Mức giảm âm lượng nền</span>
                    <span className="font-mono-tabular">
                      -{mixConfig.duckingAmount}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={85}
                    step={5}
                    disabled={disabled}
                    value={mixConfig.duckingAmount}
                    onChange={(e) =>
                      onUpdateMixConfig({
                        duckingAmount: Number(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
