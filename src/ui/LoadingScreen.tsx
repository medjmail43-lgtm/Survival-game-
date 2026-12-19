interface LoadingScreenProps {
  progress: number; // 0..100
  stage: string;
}

/**
 * Polished dark-fantasy launch & loading splash screen featuring the custom
 * Eclipse emblem while the 3D world and procedural map bake smoothly.
 */
export function LoadingScreen({ progress, stage }: LoadingScreenProps) {
  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 text-[#ebe6dc]"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(28, 36, 48, 0.96) 0%, rgba(8, 12, 17, 1) 70%)',
      }}
    >
      {/* Bespoke Eclipse Emblem */}
      <div className="relative mb-5 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-[#c9a461]/55 shadow-2xl sm:h-32 sm:w-32">
        <img
          src="./icon.jpg"
          alt="Eclipse emblem"
          className="h-full w-full scale-105 object-cover"
          draggable={false}
        />
      </div>

      <h1 className="font-display text-2xl font-semibold tracking-[0.22em] text-[#f5efe2] sm:text-3xl">
        ECLIPSE
      </h1>
      <p className="font-display mt-1 text-[11px] tracking-[0.26em] text-[#e2b86f]/85">
        THE FORGOTTEN WILDS
      </p>

      {/* Smooth hairline progress bar */}
      <div className="mt-7 w-60 max-w-[78vw] sm:w-72">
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
        <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#ebe6dc]/60">
          <span>{stage}</span>
          <span className="tabular-nums text-[#e2b86f]">{Math.round(progress)}%</span>
        </div>
      </div>
    </div>
  );
}
