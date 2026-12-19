import { Play, Settings2, Volume2, VolumeX } from 'lucide-react';
import type { GameSettings } from '../types/game';
import type { GraphicsConfig, GraphicsStatus } from '../graphics/types';

interface MainMenuProps {
  settings: GameSettings;
  graphicsConfig: GraphicsConfig;
  graphicsStatus: GraphicsStatus;
  onStart: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export function MainMenu({
  settings,
  graphicsConfig,
  graphicsStatus,
  onStart,
  onOpenSettings,
  onToggleMute,
}: MainMenuProps) {
  const modeLabel =
    graphicsConfig.preset === 'auto'
      ? `Auto (${graphicsStatus.activePreset.toUpperCase()})`
      : graphicsConfig.preset.toUpperCase();

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex max-h-[100dvh] flex-col justify-between overflow-hidden px-4 py-3 sm:px-6 sm:py-4 md:p-10">
      {/* Top quiet header row */}
      <div className="pointer-events-auto flex shrink-0 items-center justify-between gap-2">
        <div className="truncate text-[10px] tracking-[0.18em] text-[#ebe6dc]/75 sm:text-[11px]">
          Single Player · Open World Survival
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-[#ebe6dc]/85 transition-colors hover:bg-white/10 hover:text-white sm:h-9 sm:w-9"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.56)' }}
          >
            {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 px-3 text-[11px] font-medium text-[#ebe6dc]/90 transition-colors hover:bg-white/10 hover:text-white sm:h-9 sm:px-3.5 sm:text-xs"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.56)' }}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Compact responsive title card guaranteed to fit short landscape phone heights (~360px) */}
      <div
        className="pointer-events-auto my-auto max-h-[calc(100dvh-76px)] w-full max-w-[390px] overflow-hidden rounded-lg border border-[#c9a461]/20 p-3.5 sm:max-w-md sm:p-5 md:max-w-lg md:p-7"
        style={{
          background: 'linear-gradient(128deg, rgba(8, 12, 17, 0.78) 0%, rgba(8, 12, 17, 0.36) 100%)',
        }}
      >
        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] tracking-[0.14em] text-[#e2b86f] sm:mb-2 sm:text-[10px]">
          <span>Forest</span>
          <span aria-hidden="true">·</span>
          <span>Desert</span>
          <span aria-hidden="true">·</span>
          <span>Volcano</span>
          <span aria-hidden="true">·</span>
          <span>Swamp</span>
          <span aria-hidden="true">·</span>
          <span>Frozen Peaks</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[#c9a461]/65 shadow-lg sm:h-14 sm:w-14 md:h-16 md:w-16">
            <img
              src="./icon.jpg"
              alt="Eclipse logo"
              className="h-full w-full scale-105 object-cover"
              draggable={false}
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-none tracking-[0.14em] text-[#f5efe2] sm:text-4xl md:text-5xl">
              ECLIPSE
            </h1>
            <p className="font-display mt-1 text-[10px] tracking-[0.2em] text-[#ebe6dc]/85 sm:text-sm md:text-base">
              The Forgotten Wilds
            </p>
          </div>
        </div>

        <p className="mt-3 hidden max-w-md text-xs leading-relaxed text-[#ebe6dc]/75 md:block md:text-sm">
          Journey across a seamless living realm of enchanted canopies, sunlit ruins, arid dunes,
          volcanic calderas, cursed swamps, and frozen caverns beneath an eclipsed sun.
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2 sm:mt-4 md:mt-6">
          <button
            type="button"
            onClick={onStart}
            className="flex h-9 items-center gap-2 whitespace-nowrap rounded-md bg-[#c9a461] px-5 text-xs font-semibold tracking-wide text-[#0b1016] shadow-lg transition-colors hover:bg-[#e2b86f] sm:h-10 sm:px-6 sm:text-sm"
          >
            <Play className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
            <span>Play</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-9 whitespace-nowrap rounded-md border border-white/20 px-3.5 text-[11px] font-medium text-[#ebe6dc] transition-colors hover:bg-white/10 sm:h-10 sm:px-4 sm:text-xs"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.56)' }}
          >
            Graphics: {modeLabel}
          </button>
        </div>
      </div>

      {/* Bottom quiet desktop hint */}
      <div className="hidden shrink-0 items-center justify-between text-xs text-[#ebe6dc]/60 lg:flex">
        <span>WASD move · Mouse look · Shift sprint · Space jump · M map · I bag</span>
        <span>Esc pause</span>
      </div>
    </div>
  );
}
