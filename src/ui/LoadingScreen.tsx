interface LoadingScreenProps {
  progress: number; // 0..100
  stage: string;
}

/**
 * Compact dark-fantasy splash & loading screen scaled cleanly for both
 * short landscape phones (Galaxy A05s) and desktop monitors.
 */
export function LoadingScreen({ progress, stage }: LoadingScreenProps) {
  return (
    <div
      className="fixed inset-0 z-[100] flex max-h-[100dvh] flex-col items-center justify-center overflow-hidden p-4 text-[#ebe6dc]"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(28, 36, 48, 0.96) 0%, rgba(8, 12, 17, 1) 70%)',
      }}
    >
      {/* Bespoke Eclipse Emblem */}
      <div className="relative mb-3 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-[#c9a461]/55 shadow-2xl sm:mb-4 sm:h-24 sm:w-24 md:h-28 md:w-28">
        <img
          src="./icon.jpg"
          alt="Eclipse emblem"
          className="h-full w-full scale-105 object-cover"
          draggable={false}
        />
      </div>

      <h1 className="font-display text-xl font-semibold tracking-[0.22em] text-[#f5efe2] sm:text-2xl md:text-3xl">
        ECLIPSE
      </h1>
      <p className="font-display mt-0.5 text-[10px] tracking-[0.24em] text-[#e2b86f]/85 sm:text-[11px]">
        THE FORGOTTEN WILDS
      </p>

      {/* Smooth hairline progress bar */}
      <div className="mt-4 w-56 max-w-[78vw] sm:mt-6 sm:w-72">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-transform duration-200 ease-out"
            style={{
              width: '100%',
              transformOrigin: 'left',
              transform: `scaleX(${Math.max(0.05, Math.min(1, progress / 100))})`,
              background: 'linear-gradient(90deg, #9c7940 0%, #e8c474 100%)',
            }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#ebe6dc]/60">
          <span className="truncate pr-2">{stage}</span>
          <span className="shrink-0 tabular-nums text-[#e2b86f]">{Math.round(progress)}%</span>
        </div>
      </div>
    </div>
  );
}
