import { useEffect, useState } from 'react';
import { RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import type { GameSettings } from '../types/game';
import type {
  GraphicsConfig,
  GraphicsPresetId,
  GraphicsStatus,
  LodTier,
  PostProcessTier,
  QualityTier3,
  ToggleQualityTier,
  ViewDistanceTier,
} from '../graphics/types';
import { PRESET_CONFIGS } from '../graphics/QualityPresets';

interface SettingsPanelProps {
  settings: GameSettings;
  graphicsConfig: GraphicsConfig;
  graphicsStatus: GraphicsStatus;
  onChangeSettings: (partial: Partial<GameSettings>) => void;
  onApplyGraphics: (next: GraphicsConfig) => void;
  onSelectPreset: (preset: GraphicsPresetId) => void;
  onRestoreDefaults: () => void;
  onClose: () => void;
}

const PRESETS: Array<{ id: GraphicsPresetId; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded bg-black/25 px-2.5 py-1.5">
      <span className="truncate text-[11px] text-[#ebe6dc]/85">{label}</span>
      <div className="flex shrink-0 items-center gap-0.5 rounded bg-black/40 p-0.5">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onPick(opt.value)}
            className={`whitespace-nowrap rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
              value === opt.value
                ? 'bg-[#c9a461] text-[#0b1016]'
                : 'text-[#ebe6dc]/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const TIER3_OPTS: Array<{ value: QualityTier3; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Med' },
  { value: 'high', label: 'High' },
];

const SHADOW_OPTS: Array<{ value: ToggleQualityTier; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Med' },
  { value: 'high', label: 'High' },
];

const VIEW_OPTS: Array<{ value: ViewDistanceTier; label: string }> = [
  { value: 'near', label: 'Near' },
  { value: 'medium', label: 'Med' },
  { value: 'far', label: 'Far' },
];

const PP_OPTS: Array<{ value: PostProcessTier; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
];

const LOD_OPTS: Array<{ value: LodTier; label: string }> = [
  { value: 'performance', label: 'Perf' },
  { value: 'balanced', label: 'Bal' },
  { value: 'quality', label: 'Qual' },
];

export function SettingsPanel({
  settings,
  graphicsConfig,
  graphicsStatus,
  onChangeSettings,
  onApplyGraphics,
  onSelectPreset,
  onRestoreDefaults,
  onClose,
}: SettingsPanelProps) {
  const [tab, setTab] = useState<'graphics' | 'controls'>('graphics');
  const [draft, setDraft] = useState<GraphicsConfig>(graphicsConfig);

  useEffect(() => {
    setDraft(graphicsConfig);
  }, [graphicsConfig]);

  const setField = <K extends keyof GraphicsConfig>(key: K, val: GraphicsConfig[K]) => {
    setDraft((prev) => ({
      ...prev,
      [key]: val,
      preset: key === 'preset' ? (val as GraphicsPresetId) : prev.preset,
    }));
  };

  const handlePresetClick = (preset: GraphicsPresetId) => {
    if (preset === 'auto') {
      onSelectPreset('auto');
      return;
    }
    const next: GraphicsConfig = {
      preset,
      adaptiveEnabled: false,
      ...PRESET_CONFIGS[preset],
    };
    setDraft(next);
    onApplyGraphics(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.78)' }}
    >
      {/* Strictly bounded to viewport height with flex header / scrollable body / flex footer */}
      <div
        className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#c9a461]/30 text-[#ebe6dc] shadow-2xl sm:max-h-[calc(100dvh-32px)]"
        style={{ backgroundColor: 'rgba(13, 19, 27, 0.97)' }}
      >
        {/* Fixed Compact Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5 sm:px-5 sm:py-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-[#e2b86f]" />
            <h2 className="font-display text-sm tracking-[0.1em] text-[#f0e6cf] sm:text-base">
              Settings
            </h2>
            <div className="ml-1 flex items-center gap-1 rounded bg-black/40 p-0.5">
              <button
                type="button"
                onClick={() => setTab('graphics')}
                className={`rounded px-2.5 py-1 text-[10px] font-medium transition-colors sm:text-[11px] ${
                  tab === 'graphics' ? 'bg-[#c9a461] text-[#0b1016]' : 'text-[#ebe6dc]/75 hover:text-white'
                }`}
              >
                Graphics
              </button>
              <button
                type="button"
                onClick={() => setTab('controls')}
                className={`rounded px-2.5 py-1 text-[10px] font-medium transition-colors sm:text-[11px] ${
                  tab === 'controls' ? 'bg-[#c9a461] text-[#0b1016]' : 'text-[#ebe6dc]/75 hover:text-white'
                }`}
              >
                Audio & Controls
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[10px] text-[#e2b86f] sm:inline">
              {graphicsStatus.fps} FPS · {graphicsStatus.activePreset.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="flex h-7 w-7 items-center justify-center rounded text-[#ebe6dc]/75 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Inner Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 sm:px-5 sm:py-4">
          {tab === 'graphics' ? (
            <div className="space-y-3">
              {/* Live Preset & Telemetry Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-black/30 px-3 py-2 text-[10px] sm:text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="text-[#ebe6dc]/65">Active:</span>
                  <span className="font-mono font-semibold text-[#e2b86f]">
                    {draft.preset.toUpperCase()}
                    {draft.preset === 'auto' ? ` → ${graphicsStatus.activePreset.toUpperCase()}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-[#7ed17b]">{graphicsStatus.fps} FPS</span>
                  <span className="text-[#ebe6dc]/55">{graphicsStatus.avgFrameMs} ms</span>
                </div>
              </div>

              {/* Preset Selector Row */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#ebe6dc]/80">Graphics Preset</span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-[#ebe6dc]/75">
                    <input
                      type="checkbox"
                      checked={draft.adaptiveEnabled}
                      onChange={(e) => setField('adaptiveEnabled', e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#c9a461]"
                    />
                    <span>Adaptive Auto-Tune</span>
                  </label>
                </div>
                <div className="grid grid-cols-5 gap-1 rounded bg-black/35 p-1">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePresetClick(p.id)}
                      className={`whitespace-nowrap rounded py-1.5 text-[11px] font-medium transition-colors ${
                        draft.preset === p.id
                          ? 'bg-[#c9a461] text-[#0b1016]'
                          : 'text-[#ebe6dc]/75 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Resolution Scale Slider */}
              <div className="rounded bg-black/25 px-3 py-2">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-[#ebe6dc]/85">Resolution Scale</span>
                  <span className="font-mono text-[10px] tabular-nums text-[#e2b86f]">
                    {Math.round(draft.resolutionScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.55}
                  max={1.4}
                  step={0.05}
                  value={draft.resolutionScale}
                  onChange={(e) => setField('resolutionScale', Number(e.target.value))}
                  className="eclipse-slider w-full"
                />
              </div>

              {/* Responsive 2-column Manual Quality Controls */}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <SegmentedRow label="Shadows" value={draft.shadows} options={SHADOW_OPTS} onPick={(v) => setField('shadows', v)} />
                <SegmentedRow label="View Distance" value={draft.viewDistance} options={VIEW_OPTS} onPick={(v) => setField('viewDistance', v)} />
                <SegmentedRow label="Vegetation" value={draft.vegetationDensity} options={TIER3_OPTS} onPick={(v) => setField('vegetationDensity', v)} />
                <SegmentedRow label="Grass Quality" value={draft.grassQuality} options={TIER3_OPTS} onPick={(v) => setField('grassQuality', v)} />
                <SegmentedRow label="Textures" value={draft.textureQuality} options={TIER3_OPTS} onPick={(v) => setField('textureQuality', v)} />
                <SegmentedRow label="Water Quality" value={draft.waterQuality} options={TIER3_OPTS} onPick={(v) => setField('waterQuality', v)} />
                <SegmentedRow label="Particles" value={draft.particles} options={TIER3_OPTS} onPick={(v) => setField('particles', v)} />
                <SegmentedRow label="Post-Process" value={draft.postProcessing} options={PP_OPTS} onPick={(v) => setField('postProcessing', v)} />
                <SegmentedRow label="Ambient Occl." value={draft.ambientOcclusion} options={PP_OPTS} onPick={(v) => setField('ambientOcclusion', v)} />
                <SegmentedRow label="LOD Mode" value={draft.lod} options={LOD_OPTS} onPick={(v) => setField('lod', v)} />
              </div>

              {/* Anti-Aliasing Toggle */}
              <label className="flex cursor-pointer items-center justify-between rounded bg-black/25 px-3 py-2 text-[11px]">
                <span className="text-[#ebe6dc]/85">Anti-Aliasing (applied on next reload)</span>
                <input
                  type="checkbox"
                  checked={draft.antiAliasing}
                  onChange={(e) => setField('antiAliasing', e.target.checked)}
                  className="h-4 w-4 accent-[#c9a461]"
                />
              </label>

              <div className="truncate font-mono text-[9px] text-[#ebe6dc]/40">
                GPU: {graphicsStatus.gpuName}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded bg-black/25 p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#ebe6dc]/85">Look sensitivity</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#e2b86f]">
                    {settings.sensitivity.toFixed(1)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.4}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) => onChangeSettings({ sensitivity: Number(e.target.value) })}
                  className="eclipse-slider w-full"
                />
              </div>

              <div className="rounded bg-black/25 p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#ebe6dc]/85">Audio volume</span>
                  <button
                    type="button"
                    onClick={() => onChangeSettings({ muted: !settings.muted })}
                    className="flex items-center gap-1 text-[11px] text-[#e2b86f]"
                  >
                    {settings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}</span>
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) => onChangeSettings({ volume: Number(e.target.value), muted: false })}
                  className="eclipse-slider w-full"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded bg-black/25 px-3 py-2.5 text-xs">
                <span className="text-[#ebe6dc]/85">Invert vertical look</span>
                <input
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => onChangeSettings({ invertY: e.target.checked })}
                  className="h-4 w-4 accent-[#c9a461]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded bg-black/25 px-3 py-2.5 text-xs">
                <span className="text-[#ebe6dc]/85">Show touch controls</span>
                <input
                  type="checkbox"
                  checked={settings.showTouchControls}
                  onChange={(e) => onChangeSettings({ showTouchControls: e.target.checked })}
                  className="h-4 w-4 accent-[#c9a461]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Fixed Compact Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRestoreDefaults}
              className="flex items-center gap-1 rounded border border-white/15 px-2.5 py-1.5 text-[10px] text-[#ebe6dc]/80 hover:bg-white/10 sm:text-xs"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Auto</span>
            </button>
            <button
              type="button"
              onClick={() => handlePresetClick('medium')}
              className="rounded border border-white/15 px-2.5 py-1.5 text-[10px] text-[#ebe6dc]/80 hover:bg-white/10 sm:text-xs"
            >
              Defaults
            </button>
          </div>
          <div className="flex items-center gap-2">
            {tab === 'graphics' && (
              <button
                type="button"
                onClick={() => onApplyGraphics(draft)}
                className="rounded bg-[#28483c] px-3.5 py-1.5 text-[11px] font-semibold text-[#9ff5cb] hover:bg-[#335e4e] sm:text-xs"
              >
                Apply
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-[#c9a461] px-4 py-1.5 text-[11px] font-semibold text-[#0b1016] hover:bg-[#e2b86f] sm:text-xs"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
