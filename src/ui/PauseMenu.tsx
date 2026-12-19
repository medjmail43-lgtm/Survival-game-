interface PauseMenuProps {
  locationName: string;
  discoveredCount: number;
  totalLocations: number;
  onResume: () => void;
  onOpenSettings: () => void;
  onRespawn: () => void;
  onMainMenu: () => void;
}

export function PauseMenu({
  locationName,
  discoveredCount,
  totalLocations,
  onResume,
  onOpenSettings,
  onRespawn,
  onMainMenu,
}: PauseMenuProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.68)' }}
    >
      <div
        className="w-full max-w-sm rounded-lg border border-white/15 p-7 text-center text-[#ebe6dc] shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 19, 27, 0.94)' }}
      >
        <h2 className="font-display text-2xl tracking-[0.12em] text-[#f0e6cf]">Paused</h2>
        <p className="mt-2 text-xs text-[#ebe6dc]/60">
          {locationName} · {discoveredCount} / {totalLocations} discovered
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full rounded-md bg-[#c9a461] px-4 py-2.5 text-sm font-semibold text-[#0b1016] transition-colors hover:bg-[#e2b86f]"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full rounded-md border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-[#ebe6dc] transition-colors hover:bg-white/10"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={onRespawn}
            className="w-full rounded-md border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-[#ebe6dc] transition-colors hover:bg-white/10"
          >
            Return to Clearing
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="mt-1 w-full rounded-md px-4 py-2 text-xs font-medium text-[#ebe6dc]/60 transition-colors hover:text-[#ebe6dc]"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
