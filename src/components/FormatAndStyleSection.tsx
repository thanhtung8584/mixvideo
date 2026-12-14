import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  ASPECT_RATIO_CONFIG,
  AspectRatioKey,
  ContainBackgroundMode,
  ExportFps,
  ImageFitMode,
  MotionEffect,
  OverlayPosition,
  RenderSettings,
  ResolutionTier,
  SunPreset,
  TransitionStyle,
} from '../types/video';

interface FormatAndStyleSectionProps {
  settings: RenderSettings;
  hasMultipleImages: boolean;
  onUpdateSettings: (patch: Partial<RenderSettings>) => void;
  disabled?: boolean;
}

const ASPECT_KEYS: AspectRatioKey[] = ['16:9', '9:16'];

const MOTION_OPTIONS: { value: MotionEffect; label: string }[] = [
  { value: 'zoom_in', label: 'Zoom vào siêu chậm' },
  { value: 'zoom_out', label: 'Zoom ra siêu chậm' },
  { value: 'pan_horizontal', label: 'Trôi ngang nhẹ' },
];

const TRANSITION_OPTIONS: { value: TransitionStyle; label: string }[] = [
  { value: 'dissolve', label: 'Hòa tan chậm' },
  { value: 'dip_dark', label: 'Mờ tối rồi sáng' },
  { value: 'slide_zoom', label: 'Trượt & zoom nhẹ' },
];

const OVERLAY_POSITIONS: { value: OverlayPosition; label: string }[] = [
  { value: 'top', label: 'Phía trên' },
  { value: 'center', label: 'Giữa khung' },
  { value: 'bottom', label: 'Phía dưới' },
];

const SUN_PRESET_OPTIONS: {
  value: SunPreset;
  name: string;
  enHint: string;
  desc: string;
}[] = [
  {
    value: 'window_grid',
    name: 'Nắng qua khung cửa',
    enHint: 'Window Grid Rays',
    desc: 'Dải sáng vàng ấm xen kẽ bóng rèm/khung cửa rõ rệt',
  },
  {
    value: 'cross_sunbeams',
    name: 'Tia nắng cắt & bụi sáng',
    enHint: 'Cross Sunbeams & Dust',
    desc: 'Vệt nắng chéo sắc nét kèm hạt bụi sáng lơ lửng',
  },
  {
    value: 'golden_flare',
    name: 'Nắng chiều vàng ấm',
    enHint: 'Golden Flare',
    desc: 'Quầng sáng cam ấm tỏa từ góc khung + lóa nhẹ',
  },
  {
    value: 'canopy_rays',
    name: 'Nắng xuyên tán lá',
    enHint: 'Canopy Rays',
    desc: 'Chùm tia mảnh mềm mại rung nhẹ qua kẽ lá',
  },
  {
    value: 'soft_morning',
    name: 'Nắng sớm dịu nhẹ',
    enHint: 'Soft Morning Glow',
    desc: 'Ánh vàng nhạt trong trẻo, giữ nguyên độ tương phản nền',
  },
];

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={onChange}
    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
      checked
        ? 'border-[#D99B52] bg-[#D99B52]'
        : 'border-[#F3EFEA]/15 bg-[#121110]'
    } disabled:cursor-not-allowed disabled:opacity-50`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#121110] transition-transform ${
        checked ? 'translate-x-4' : 'translate-x-0.5'
      }`}
    />
  </button>
);

export const FormatAndStyleSection: React.FC<FormatAndStyleSectionProps> = ({
  settings,
  hasMultipleImages,
  onUpdateSettings,
  disabled = false,
}) => {
  const activeConfig = ASPECT_RATIO_CONFIG[settings.aspectRatio];

  const updateFilters = (patch: Partial<RenderSettings['filters']>) => {
    onUpdateSettings({
      filters: {
        ...settings.filters,
        ...patch,
      },
    });
  };

  const updateAmbient = (patch: Partial<RenderSettings['ambient']>) => {
    onUpdateSettings({
      ambient: {
        ...settings.ambient,
        ...patch,
      },
    });
  };

  const updateOverlay = (patch: Partial<RenderSettings['overlay']>) => {
    onUpdateSettings({
      overlay: {
        ...settings.overlay,
        ...patch,
      },
    });
  };

  const turnOffAllLayeredEffects = () => {
    onUpdateSettings({
      motionEnabled: false,
      crossfadeEnabled: false,
      filters: {
        ...settings.filters,
        brightnessEnabled: false,
        warmthEnabled: false,
        vignetteEnabled: false,
      },
      ambient: {
        ...settings.ambient,
        dustEnabled: false,
        rainEnabled: false,
        sunEnabled: false,
      },
      overlay: {
        ...settings.overlay,
        enabled: false,
      },
    });
  };

  const restoreDefaultEffects = () => {
    onUpdateSettings({
      motionEnabled: true,
      motionEffect: 'zoom_in',
      crossfadeEnabled: true,
      transitionStyle: 'dissolve',
      transitionDuration: 1.2,
      filters: {
        brightnessEnabled: true,
        brightness: 94,
        warmthEnabled: true,
        warmth: 25,
        vignetteEnabled: true,
        vignette: 28,
      },
    });
  };

  const anyEffectActive =
    settings.motionEnabled ||
    settings.crossfadeEnabled ||
    settings.filters.brightnessEnabled ||
    settings.filters.warmthEnabled ||
    settings.filters.vignetteEnabled ||
    settings.ambient.dustEnabled ||
    settings.ambient.rainEnabled ||
    settings.ambient.sunEnabled ||
    settings.overlay.enabled;

  return (
    <section className="space-y-6">
      {/* 3. Tỷ lệ khung hình, độ phân giải & FPS */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#F3EFEA]">
          3. Tỷ lệ khung hình &amp; chất lượng xuất
        </h2>

        <div className="grid grid-cols-2 gap-2">
          {ASPECT_KEYS.map((key) => {
            const preset = ASPECT_RATIO_CONFIG[key];
            const isSelected = settings.aspectRatio === key;
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => onUpdateSettings({ aspectRatio: key })}
                className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[#D99B52] bg-[#D99B52]/12 text-[#F3EFEA]'
                    : 'border-[#F3EFEA]/10 bg-[#1E1C19] text-[#E2DDD6] hover:border-[#F3EFEA]/25 hover:bg-[#24211D]'
                } disabled:opacity-50`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono-tabular text-sm font-semibold">
                    {preset.label}
                  </span>
                  <span
                    className={`inline-block border ${
                      isSelected ? 'border-[#D99B52]' : 'border-[#F3EFEA]/30'
                    }`}
                    style={{
                      width: key === '16:9' ? 18 : 10,
                      height: key === '16:9' ? 10 : 18,
                      borderRadius: 2,
                    }}
                  />
                </div>
                <span className="mt-1 text-[11px] text-[#A8A095]">
                  {preset.platformHint}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="block text-xs text-[#A8A095]">Độ phân giải</span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-[#F3EFEA]/10 bg-[#1E1C19] p-1">
              {(['720p', '1080p'] as ResolutionTier[]).map((tier) => {
                const active = settings.resolutionTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    disabled={disabled}
                    onClick={() => onUpdateSettings({ resolutionTier: tier })}
                    className={`rounded py-1.5 font-mono-tabular text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#2E2A25] text-[#F3EFEA]'
                        : 'text-[#A8A095] hover:text-[#F3EFEA]'
                    }`}
                  >
                    {tier}
                  </button>
                );
              })}
            </div>
            <p className="font-mono-tabular text-[11px] text-[#A8A095]">
              {activeConfig.resolutions[settings.resolutionTier].label}
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs text-[#A8A095]">Tốc độ khung hình</span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-[#F3EFEA]/10 bg-[#1E1C19] p-1">
              {([24, 30] as ExportFps[]).map((fpsVal) => {
                const active = settings.fps === fpsVal;
                return (
                  <button
                    key={fpsVal}
                    type="button"
                    disabled={disabled}
                    onClick={() => onUpdateSettings({ fps: fpsVal })}
                    className={`rounded py-1.5 font-mono-tabular text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#2E2A25] text-[#F3EFEA]'
                        : 'text-[#A8A095] hover:text-[#F3EFEA]'
                    }`}
                  >
                    {fpsVal} fps
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#A8A095]">
              {settings.fps === 24 ? 'Nhẹ máy, hợp clip dài' : 'Chuyển động mượt hơn'}
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-[#F3EFEA]/10" />

      {/* 4. Bố cục khung hình ảnh */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#F3EFEA]">
          4. Bố cục khung hình ảnh
        </h2>

        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-1">
          {(
            [
              { value: 'cover', label: 'Lấp đầy (Cover)' },
              { value: 'contain', label: 'Vừa khung + Nền mờ' },
            ] as { value: ImageFitMode; label: string }[]
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              onClick={() => onUpdateSettings({ fitMode: opt.value })}
              className={`rounded-md px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                settings.fitMode === opt.value
                  ? 'bg-[#2E2A25] text-[#F3EFEA]'
                  : 'text-[#A8A095] hover:text-[#F3EFEA]'
              } disabled:opacity-50`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {settings.fitMode === 'cover' ? (
          <div className="space-y-3 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#E2DDD6]">
                Điều chỉnh vị trí cắt (X / Y)
              </span>
              {(settings.cropX !== 50 || settings.cropY !== 50) && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onUpdateSettings({ cropX: 50, cropY: 50 })}
                  className="inline-flex items-center gap-1 text-[11px] text-[#A8A095] hover:text-[#F3EFEA]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Giữa khung
                </button>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[#A8A095]">
                <span>Ngang (X)</span>
                <span className="font-mono-tabular">{settings.cropX}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={disabled}
                value={settings.cropX}
                onChange={(e) => onUpdateSettings({ cropX: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[#A8A095]">
                <span>Dọc (Y)</span>
                <span className="font-mono-tabular">{settings.cropY}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={disabled}
                value={settings.cropY}
                onChange={(e) => onUpdateSettings({ cropY: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <span className="block text-xs font-medium text-[#E2DDD6]">
              Kiểu nền lấp khoảng trống
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { value: 'blur', label: 'Nền mờ từ chính ảnh' },
                  { value: 'dark', label: 'Nền than tối dịu mắt' },
                ] as { value: ContainBackgroundMode; label: string }[]
              ).map((bg) => (
                <button
                  key={bg.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => onUpdateSettings({ containBackground: bg.value })}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    settings.containBackground === bg.value
                      ? 'border-[#D99B52]/70 bg-[#2E2A25] text-[#F3EFEA]'
                      : 'border-[#F3EFEA]/10 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA]'
                  } disabled:opacity-50`}
                >
                  {bg.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[#F3EFEA]/10" />

      {/* 5. Hiệu ứng lồng vào & Chuyển tiếp ảnh */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F3EFEA]">
              5. Hiệu ứng lồng vào (Bật / tắt tùy thích)
            </h2>
            <p className="text-xs text-[#A8A095]">
              Bật hoặc tắt độc lập từng lớp chuyển động, chuyển cảnh và bộ lọc
            </p>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={anyEffectActive ? turnOffAllLayeredEffects : restoreDefaultEffects}
            className="shrink-0 text-[11px] font-medium text-[#D99B52] hover:underline disabled:opacity-40"
          >
            {anyEffectActive ? 'Tắt hết' : 'Khôi phục'}
          </button>
        </div>

        <div className="space-y-2.5">
          {/* Chuyển động chậm trên ảnh */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Chuyển động chậm trên ảnh
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  {settings.motionEnabled ? 'Đang bật chuyển động nhẹ' : 'Đang tắt (ảnh tĩnh)'}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.motionEnabled}
                onChange={() =>
                  onUpdateSettings({ motionEnabled: !settings.motionEnabled })
                }
                disabled={disabled}
                ariaLabel="Bật tắt chuyển động ảnh"
              />
            </div>

            {settings.motionEnabled && (
              <div className="mt-3 grid grid-cols-1 gap-1.5 border-t border-[#F3EFEA]/10 pt-2.5 sm:grid-cols-3">
                {MOTION_OPTIONS.map((opt) => {
                  const active = settings.motionEffect === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabled}
                      onClick={() => onUpdateSettings({ motionEffect: opt.value })}
                      className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#D99B52] bg-[#D99B52]/12 text-[#F3EFEA]'
                          : 'border-[#F3EFEA]/10 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA]'
                      }`}
                    >
                      <div className="text-[11px] font-medium leading-snug">
                        {opt.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Chuyển tiếp mượt mà giữa nhiều ảnh */}
          {hasMultipleImages && (
            <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="block text-xs font-medium text-[#F3EFEA]">
                    Chuyển tiếp ảnh mượt mà
                  </span>
                  <span className="text-[11px] text-[#A8A095]">
                    {settings.crossfadeEnabled
                      ? 'Hòa tan / Mờ tối / Trượt nhẹ khi đổi ảnh'
                      : 'Chuyển ảnh tức thì'}
                  </span>
                </div>
                <ToggleSwitch
                  checked={settings.crossfadeEnabled}
                  onChange={() =>
                    onUpdateSettings({ crossfadeEnabled: !settings.crossfadeEnabled })
                  }
                  disabled={disabled}
                  ariaLabel="Bật tắt chuyển tiếp ảnh mượt mà"
                />
              </div>

              {settings.crossfadeEnabled && (
                <div className="mt-3 space-y-2.5 border-t border-[#F3EFEA]/10 pt-2.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    {TRANSITION_OPTIONS.map((opt) => {
                      const active = settings.transitionStyle === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            onUpdateSettings({ transitionStyle: opt.value })
                          }
                          className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#D99B52] bg-[#D99B52]/12 text-[#F3EFEA]'
                              : 'border-[#F3EFEA]/10 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#A8A095]">
                      <span>Thời lượng chuyển tiếp</span>
                      <span className="font-mono-tabular">
                        {settings.transitionDuration.toFixed(1)} giây
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      disabled={disabled}
                      value={settings.transitionDuration}
                      onChange={(e) =>
                        onUpdateSettings({
                          transitionDuration: Number(e.target.value),
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Làm dịu độ sáng */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Điều chỉnh độ sáng dịu mắt
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  Giảm chói khi xem vào buổi tối
                </span>
              </div>
              <ToggleSwitch
                checked={settings.filters.brightnessEnabled}
                onChange={() =>
                  updateFilters({
                    brightnessEnabled: !settings.filters.brightnessEnabled,
                  })
                }
                disabled={disabled}
                ariaLabel="Bật tắt điều chỉnh độ sáng"
              />
            </div>

            {settings.filters.brightnessEnabled && (
              <div className="mt-2.5 space-y-1 border-t border-[#F3EFEA]/10 pt-2.5">
                <div className="flex justify-between text-xs text-[#A8A095]">
                  <span>Mức sáng</span>
                  <span className="font-mono-tabular">
                    {settings.filters.brightness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={110}
                  step={1}
                  disabled={disabled}
                  value={settings.filters.brightness}
                  onChange={(e) =>
                    updateFilters({ brightness: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            )}
          </div>

          {/* Sắc ấm ban đêm */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Tông màu ấm (Warmth)
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  Phủ sắc hổ phách nhẹ giúp thư giãn mắt
                </span>
              </div>
              <ToggleSwitch
                checked={settings.filters.warmthEnabled}
                onChange={() =>
                  updateFilters({ warmthEnabled: !settings.filters.warmthEnabled })
                }
                disabled={disabled}
                ariaLabel="Bật tắt sắc ấm"
              />
            </div>

            {settings.filters.warmthEnabled && (
              <div className="mt-2.5 space-y-1 border-t border-[#F3EFEA]/10 pt-2.5">
                <div className="flex justify-between text-xs text-[#A8A095]">
                  <span>Độ ấm</span>
                  <span className="font-mono-tabular">
                    {settings.filters.warmth}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  disabled={disabled}
                  value={settings.filters.warmth}
                  onChange={(e) => updateFilters({ warmth: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            )}
          </div>

          {/* Phủ tối viền (Vignette) */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Lớp phủ tối dịu (Vignette)
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  Làm tối nhẹ 4 góc, giữ tập trung vào giữa khung
                </span>
              </div>
              <ToggleSwitch
                checked={settings.filters.vignetteEnabled}
                onChange={() =>
                  updateFilters({
                    vignetteEnabled: !settings.filters.vignetteEnabled,
                  })
                }
                disabled={disabled}
                ariaLabel="Bật tắt phủ tối Vignette"
              />
            </div>

            {settings.filters.vignetteEnabled && (
              <div className="mt-2.5 space-y-1 border-t border-[#F3EFEA]/10 pt-2.5">
                <div className="flex justify-between text-xs text-[#A8A095]">
                  <span>Độ đậm lớp phủ</span>
                  <span className="font-mono-tabular">
                    {settings.filters.vignette}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={75}
                  step={1}
                  disabled={disabled}
                  value={settings.filters.vignette}
                  onChange={(e) =>
                    updateFilters({ vignette: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            )}
          </div>

          {/* Hạt sáng ấm trôi nhẹ */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Hạt sáng ấm bay nhẹ (Đom đóm)
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  Đốm sáng lơ lửng chậm rãi tạo chiều sâu không gian
                </span>
              </div>
              <ToggleSwitch
                checked={settings.ambient.dustEnabled}
                onChange={() =>
                  updateAmbient({ dustEnabled: !settings.ambient.dustEnabled })
                }
                disabled={disabled}
                ariaLabel="Bật tắt hạt sáng ấm"
              />
            </div>

            {settings.ambient.dustEnabled && (
              <div className="mt-2.5 space-y-1 border-t border-[#F3EFEA]/10 pt-2.5">
                <div className="flex justify-between text-xs text-[#A8A095]">
                  <span>Độ rõ hạt sáng</span>
                  <span className="font-mono-tabular">
                    {settings.ambient.dustOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={5}
                  disabled={disabled}
                  value={settings.ambient.dustOpacity}
                  onChange={(e) =>
                    updateAmbient({ dustOpacity: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            )}
          </div>

          {/* Mưa lớn điện ảnh (3 lớp chiều sâu) */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Mưa lớn (Heavy Rain — 3 lớp chiều sâu)
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  Hạt mưa chuyển sắc nét hòa trộn Screen + sương mù
                </span>
              </div>
              <ToggleSwitch
                checked={settings.ambient.rainEnabled}
                onChange={() =>
                  updateAmbient({ rainEnabled: !settings.ambient.rainEnabled })
                }
                disabled={disabled}
                ariaLabel="Bật tắt hiệu ứng mưa lớn"
              />
            </div>

            {settings.ambient.rainEnabled && (
              <div className="mt-2.5 space-y-2.5 border-t border-[#F3EFEA]/10 pt-2.5">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Độ rõ hạt mưa</span>
                    <span className="font-mono-tabular">
                      {settings.ambient.rainOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    step={5}
                    disabled={disabled}
                    value={settings.ambient.rainOpacity}
                    onChange={(e) =>
                      updateAmbient({ rainOpacity: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Mật độ mưa (Density)</span>
                    <span className="font-mono-tabular">
                      {settings.ambient.rainDensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    disabled={disabled}
                    value={settings.ambient.rainDensity}
                    onChange={(e) =>
                      updateAmbient({ rainDensity: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Góc gió (Wind Angle)</span>
                    <span className="font-mono-tabular">
                      {settings.ambient.rainWindAngle > 0
                        ? `+${settings.ambient.rainWindAngle}°`
                        : `${settings.ambient.rainWindAngle}°`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-35}
                    max={35}
                    step={1}
                    disabled={disabled}
                    value={settings.ambient.rainWindAngle}
                    onChange={(e) =>
                      updateAmbient({ rainWindAngle: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Độ sắc nét giọt mưa (Sharpness)</span>
                    <span className="font-mono-tabular">
                      {settings.ambient.rainSharpness}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    disabled={disabled}
                    value={settings.ambient.rainSharpness}
                    onChange={(e) =>
                      updateAmbient({ rainSharpness: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Lớp sương mù nhẹ (Rain Mist)</span>
                    <span className="font-mono-tabular">
                      {settings.ambient.rainMist}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={disabled}
                    value={settings.ambient.rainMist}
                    onChange={(e) =>
                      updateAmbient({ rainMist: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Nắng vàng chiều — Bộ 5 Preset ánh nắng */}
          <div className="rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#F3EFEA]">
                  Nắng vàng (Golden Sunlight Presets)
                </span>
                <span className="text-[11px] text-[#A8A095]">
                  5 kiểu ánh nắng điện ảnh hòa trộn Screen / Soft-Light
                </span>
              </div>
              <ToggleSwitch
                checked={settings.ambient.sunEnabled}
                onChange={() =>
                  updateAmbient({ sunEnabled: !settings.ambient.sunEnabled })
                }
                disabled={disabled}
                ariaLabel="Bật tắt hiệu ứng nắng vàng"
              />
            </div>

            {settings.ambient.sunEnabled && (
              <div className="mt-3 space-y-3 border-t border-[#F3EFEA]/10 pt-3">
                {/* Quick Preset Selector */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-[#E2DDD6]">
                    Chọn kiểu ánh nắng
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SUN_PRESET_OPTIONS.map((preset) => {
                      const active = settings.ambient.sunPreset === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            updateAmbient({ sunPreset: preset.value })
                          }
                          className={`flex flex-col items-start rounded-md border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#D99B52] bg-[#D99B52]/12'
                              : 'border-[#F3EFEA]/10 bg-[#121110] hover:border-[#F3EFEA]/25'
                          }`}
                        >
                          <div className="flex w-full items-baseline justify-between gap-2">
                            <span
                              className={`text-xs font-medium ${
                                active ? 'text-[#F3EFEA]' : 'text-[#E2DDD6]'
                              }`}
                            >
                              {preset.name}
                            </span>
                            <span className="text-[10px] text-[#8D857B] whitespace-nowrap">
                              {preset.enHint}
                            </span>
                          </div>
                          <span className="mt-0.5 text-[11px] text-[#A8A095]">
                            {preset.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-[#F3EFEA]/10 pt-2.5">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#A8A095]">
                      <span>Cường độ nắng (Intensity)</span>
                      <span className="font-mono-tabular">
                        {settings.ambient.sunIntensity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      step={5}
                      disabled={disabled}
                      value={settings.ambient.sunIntensity}
                      onChange={(e) =>
                        updateAmbient({ sunIntensity: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#A8A095]">
                      <span>Góc chiếu sáng (Angle)</span>
                      <span className="font-mono-tabular">
                        {settings.ambient.sunAngle < 35
                          ? 'Góc trái'
                          : settings.ambient.sunAngle > 65
                            ? 'Góc phải'
                            : 'Chính giữa'}{' '}
                        ({settings.ambient.sunAngle}%)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      disabled={disabled}
                      value={settings.ambient.sunAngle}
                      onChange={(e) =>
                        updateAmbient({ sunAngle: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#A8A095]">
                      <span>Độ ấm ánh nắng (Warmth)</span>
                      <span className="font-mono-tabular">
                        {settings.ambient.sunWarmth}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={disabled}
                      value={settings.ambient.sunWarmth}
                      onChange={(e) =>
                        updateAmbient({ sunWarmth: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>

                  {(settings.ambient.sunPreset === 'window_grid' ||
                    settings.ambient.sunPreset === 'cross_sunbeams') && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[#A8A095]">
                        <span>Độ sắc viền bóng (Shadow Edge)</span>
                        <span className="font-mono-tabular">
                          {settings.ambient.sunShadowSharpness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        step={5}
                        disabled={disabled}
                        value={settings.ambient.sunShadowSharpness}
                        onChange={(e) =>
                          updateAmbient({
                            sunShadowSharpness: Number(e.target.value),
                          })
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                  )}

                  {settings.ambient.sunPreset === 'golden_flare' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[#A8A095]">
                        <span>Độ lóa ống kính (Soft Flare)</span>
                        <span className="font-mono-tabular">
                          {settings.ambient.sunFlare}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        disabled={disabled}
                        value={settings.ambient.sunFlare}
                        onChange={(e) =>
                          updateAmbient({ sunFlare: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#A8A095]">
                      <span>Bụi nắng lơ lửng</span>
                      <span className="font-mono-tabular">
                        {settings.ambient.sunDust}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={disabled}
                      value={settings.ambient.sunDust}
                      onChange={(e) =>
                        updateAmbient({ sunDust: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {settings.ambient.rainEnabled && settings.ambient.sunEnabled && (
            <div className="rounded-lg border border-[#D99B52]/35 bg-[#D99B52]/10 px-3 py-2 text-xs leading-relaxed text-[#F3EFEA]">
              Chế độ <strong className="font-semibold text-[#D99B52]">Mưa nắng (Sunshower)</strong> đang hoạt động: hạt mưa và sương mù tự động bắt ánh sáng vàng ấm từ hướng tia nắng.
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-[#F3EFEA]/10" />

      {/* 6. Lớp chữ kể chuyện */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F3EFEA]">
              6. Lớp chữ kể chuyện
            </h2>
            <p className="text-xs text-[#A8A095]">
              Thêm tiêu đề hoặc câu trích dẫn ngắn trên khung hình
            </p>
          </div>
          <ToggleSwitch
            checked={settings.overlay.enabled}
            onChange={() => updateOverlay({ enabled: !settings.overlay.enabled })}
            disabled={disabled}
            ariaLabel="Bật tắt lớp chữ kể chuyện"
          />
        </div>

        {settings.overlay.enabled && (
          <div className="space-y-3 rounded-lg border border-[#F3EFEA]/10 bg-[#1E1C19] p-3">
            <div className="space-y-1.5">
              <label htmlFor="overlay-text" className="block text-xs text-[#A8A095]">
                Tiêu đề / câu trích dẫn
              </label>
              <textarea
                id="overlay-text"
                rows={2}
                maxLength={140}
                disabled={disabled}
                placeholder="Ví dụ: Đêm nay, hãy cho phép mình nghỉ ngơi một chút..."
                value={settings.overlay.text}
                onChange={(e) => updateOverlay({ text: e.target.value })}
                className="w-full resize-none rounded-md border border-[#F3EFEA]/15 bg-[#121110] px-3 py-2 text-sm text-[#F3EFEA] placeholder-[#6E675F] focus:border-[#D99B52] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs text-[#A8A095]">Vị trí hiển thị</span>
              <div className="grid grid-cols-3 gap-1.5">
                {OVERLAY_POSITIONS.map((pos) => (
                  <button
                    key={pos.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => updateOverlay({ position: pos.value })}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      settings.overlay.position === pos.value
                        ? 'border-[#D99B52]/70 bg-[#2E2A25] text-[#F3EFEA]'
                        : 'border-[#F3EFEA]/10 bg-[#121110] text-[#A8A095] hover:text-[#F3EFEA]'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs text-[#A8A095]">Cỡ chữ</span>
                <div className="grid grid-cols-3 gap-1 rounded-md bg-[#121110] p-1">
                  {(
                    [
                      { value: 'small', label: 'Nhỏ' },
                      { value: 'medium', label: 'Vừa' },
                      { value: 'large', label: 'Lớn' },
                    ] as const
                  ).map((sz) => (
                    <button
                      key={sz.value}
                      type="button"
                      disabled={disabled}
                      onClick={() => updateOverlay({ fontSize: sz.value })}
                      className={`rounded py-1 text-[11px] font-medium transition-colors ${
                        settings.overlay.fontSize === sz.value
                          ? 'bg-[#2E2A25] text-[#F3EFEA]'
                          : 'text-[#A8A095] hover:text-[#F3EFEA]'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs text-[#A8A095]">Kiểu chữ</span>
                <div className="grid grid-cols-2 gap-1 rounded-md bg-[#121110] p-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => updateOverlay({ fontStyle: 'serif' })}
                    className={`rounded py-1 text-[11px] font-medium transition-colors ${
                      settings.overlay.fontStyle === 'serif'
                        ? 'bg-[#2E2A25] text-[#F3EFEA]'
                        : 'text-[#A8A095] hover:text-[#F3EFEA]'
                    }`}
                  >
                    Có chân
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => updateOverlay({ fontStyle: 'sans' })}
                    className={`rounded py-1 text-[11px] font-medium transition-colors ${
                      settings.overlay.fontStyle === 'sans'
                        ? 'bg-[#2E2A25] text-[#F3EFEA]'
                        : 'text-[#A8A095] hover:text-[#F3EFEA]'
                    }`}
                  >
                    Không chân
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#F3EFEA]/10 pt-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-[#E2DDD6]">Nền mờ sau chữ</span>
                <ToggleSwitch
                  checked={settings.overlay.backdropEnabled}
                  onChange={() =>
                    updateOverlay({
                      backdropEnabled: !settings.overlay.backdropEnabled,
                    })
                  }
                  disabled={disabled}
                  ariaLabel="Bật tắt nền mờ sau chữ"
                />
              </div>

              {settings.overlay.backdropEnabled && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#A8A095]">
                    <span>Độ mờ nền</span>
                    <span className="font-mono-tabular">
                      {settings.overlay.backdropOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={5}
                    disabled={disabled}
                    value={settings.overlay.backdropOpacity}
                    onChange={(e) =>
                      updateOverlay({ backdropOpacity: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
