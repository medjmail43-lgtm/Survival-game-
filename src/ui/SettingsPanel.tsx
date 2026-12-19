import type { GameSettings, GraphicsQuality } from '../types/game';
import { Volume2, VolumeX, X } from 'lucide-react';

interface SettingsPanelProps {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ value: GraphicsQuality; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Balanced' },
  { value: 'high', label: 'High' },
];

export function SettingsPanel({ settings, onChange, onClose }: SettingsPanelProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.72)' }}
    >
      <div
        className="w-full max-w-md rounded-lg border border-white/15 p-6 text-[#ebe6dc] shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 19, 27, 0.96)' }}
      >
        <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="font-display text-xl tracking-[0.08em] text-[#f0e6cf]">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#ebe6dc]/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 text-sm">
          {/* Graphics Quality */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[#ebe6dc]/85">Graphics quality</span>
              <span className="font-mono text-xs text-[#e2b86f]">{settings.graphics}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-md bg-black/30 p-1">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ graphics: opt.value })}
                  className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.graphics === opt.value
                      ? 'bg-[#c9a461] text-[#0b1016]'
                      : 'text-[#ebe6dc]/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mouse Sensitivity */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[#ebe6dc]/85">Look sensitivity</span>
              <span className="font-mono text-xs tabular-nums text-[#ebe6dc]/60">
                {settings.sensitivity.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.4}
              step={0.1}
              value={settings.sensitivity}
              onChange={(e) => onChange({ sensitivity: Number(e.target.value) })}
              className="eclipse-slider w-full"
            />
          </div>

          {/* Master Audio */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[#ebe6dc]/85">Audio volume</span>
              <button
                type="button"
                onClick={() => onChange({ muted: !settings.muted })}
                className="flex items-center gap-1.5 text-xs text-[#e2b86f] transition-opacity hover:opacity-80"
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
              onChange={(e) => onChange({ volume: Number(e.target.value), muted: false })}
              className="eclipse-slider w-full"
            />
          </div>

          {/* Toggles */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-[#ebe6dc]/85">Invert vertical look</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => onChange({ invertY: e.target.checked })}
                className="h-4 w-4 accent-[#c9a461]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-[#ebe6dc]/85">Show touch controls</span>
              <input
                type="checkbox"
                checked={settings.showTouchControls}
                onChange={(e) => onChange({ showTouchControls: e.target.checked })}
                className="h-4 w-4 accent-[#c9a461]"
              />
            </label>
          </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-md bg-[#c9a461] px-5 py-2 text-xs font-semibold text-[#0b1016] transition-colors hover:bg-[#e2b86f]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
