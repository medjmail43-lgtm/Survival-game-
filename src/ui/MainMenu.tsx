import { Play, Settings2, Volume2, VolumeX } from 'lucide-react';
import type { GameSettings } from '../types/game';

interface MainMenuProps {
  settings: GameSettings;
  onStart: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export function MainMenu({ settings, onStart, onOpenSettings, onToggleMute }: MainMenuProps) {
  const graphicsLabel =
    settings.graphics === 'high' ? 'High' : settings.graphics === 'medium' ? 'Balanced' : 'Low';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-12">
      {/* Top quiet header row */}
      <div className="pointer-events-auto flex items-center justify-between">
        <div className="text-[11px] tracking-[0.2em] text-[#ebe6dc]/75">
          Single Player · Open World Survival
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 text-[#ebe6dc]/85 transition-colors hover:bg-white/10 hover:text-white"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.52)' }}
          >
            {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-2 whitespace-nowrap rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#ebe6dc]/90 transition-colors hover:bg-white/10 hover:text-white"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.52)' }}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Left-aligned title lockup tuned for both desktop and short landscape phone heights */}
      <div
        className="pointer-events-auto max-w-md rounded-lg p-4 sm:max-w-lg sm:p-6 md:p-8"
        style={{
          background: 'linear-gradient(125deg, rgba(8, 12, 17, 0.72) 0%, rgba(8, 12, 17, 0.25) 100%)',
        }}
      >
        <div className="mb-2 flex items-center gap-2.5 text-[11px] tracking-[0.16em] text-[#e2b86f]">
          <span>Enchanted Forest</span>
          <span aria-hidden="true">·</span>
          <span>Crystal Lake</span>
          <span aria-hidden="true">·</span>
          <span>Ancient Ruins</span>
        </div>

        <div className="mb-3 flex items-center gap-3.5">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[#c9a461]/60 shadow-lg sm:h-14 sm:w-14">
            <img
              src="./icon.jpg"
              alt="Eclipse logo"
              className="h-full w-full scale-105 object-cover"
              draggable={false}
            />
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold leading-none tracking-[0.14em] text-[#f5efe2] sm:text-5xl md:text-6xl">
              ECLIPSE
            </h1>
            <p className="font-display mt-1 text-xs tracking-[0.22em] text-[#ebe6dc]/85 sm:text-base md:text-lg">
              The Forgotten Wilds
            </p>
          </div>
        </div>

        <p className="mt-2.5 hidden max-w-md text-sm leading-relaxed text-[#ebe6dc]/75 sm:block md:mt-4">
          Step beneath a dimmed sun into an ancient wilderness. Explore moss-draped sanctuaries,
          crystal-lit caverns, lakeside shores, and high mountain ridges.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5 md:mt-7">
          <button
            type="button"
            onClick={onStart}
            className="flex items-center gap-2.5 whitespace-nowrap rounded-md bg-[#c9a461] px-6 py-2.5 text-sm font-semibold tracking-wide text-[#0b1016] shadow-lg transition-colors hover:bg-[#e2b86f] md:px-7 md:py-3"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Play</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="whitespace-nowrap rounded-md border border-white/20 px-4 py-2.5 text-sm font-medium text-[#ebe6dc] transition-colors hover:bg-white/10 md:px-5 md:py-3"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.5)' }}
          >
            Graphics: {graphicsLabel}
          </button>
        </div>
      </div>

      {/* Bottom quiet hint */}
      <div className="hidden items-center justify-between text-xs text-[#ebe6dc]/60 md:flex">
        <span>WASD move · Mouse look · Shift sprint · Space jump · C crouch</span>
        <span>Esc pause</span>
      </div>
    </div>
  );
}
