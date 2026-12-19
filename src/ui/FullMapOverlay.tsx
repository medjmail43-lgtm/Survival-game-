import {
  Castle,
  Compass,
  Droplets,
  Flame,
  Gem,
  Landmark,
  Mountain,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import { LocationInfo, TERRAIN_SIZE, WORLD_LOCATIONS } from '../types/game';

interface FullMapOverlayProps {
  mapUrl: string;
  playerX: number;
  playerZ: number;
  headingDeg: number;
  locationName: string;
  onClose: () => void;
}

const KIND_STYLE: Record<LocationInfo['kind'], { color: string; bg: string }> = {
  forest: { color: '#7ed17b', bg: 'rgba(20, 44, 24, 0.88)' },
  water: { color: '#57d4f2', bg: 'rgba(12, 38, 52, 0.88)' },
  ruins: { color: '#e6c980', bg: 'rgba(46, 36, 18, 0.88)' },
  cave: { color: '#b48bff', bg: 'rgba(34, 22, 52, 0.88)' },
  mountain: { color: '#d8dee8', bg: 'rgba(28, 34, 44, 0.88)' },
  swamp: { color: '#66eba6', bg: 'rgba(16, 42, 32, 0.88)' },
  castle: { color: '#f0b289', bg: 'rgba(54, 28, 22, 0.9)' },
  dragon: { color: '#ff6d3b', bg: 'rgba(60, 20, 14, 0.9)' },
};

function LandmarkIcon({ kind }: { kind: LocationInfo['kind'] }) {
  const cls = 'h-3.5 w-3.5';
  switch (kind) {
    case 'forest':
      return <Trees className={cls} />;
    case 'water':
      return <Waves className={cls} />;
    case 'ruins':
      return <Landmark className={cls} />;
    case 'cave':
      return <Gem className={cls} />;
    case 'mountain':
      return <Mountain className={cls} />;
    case 'swamp':
      return <Droplets className={cls} />;
    case 'castle':
      return <Castle className={cls} />;
    case 'dragon':
      return <Flame className={cls} />;
  }
}

export function FullMapOverlay({
  mapUrl,
  playerX,
  playerZ,
  headingDeg,
  locationName,
  onClose,
}: FullMapOverlayProps) {
  const half = TERRAIN_SIZE * 0.5;
  const toPct = (coord: number) => ((coord + half) / TERRAIN_SIZE) * 100;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.88)' }}
      onClick={onClose}
    >
      <div
        className="relative flex h-full max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#c9a461]/45 text-[#ebe6dc] shadow-2xl"
        style={{ backgroundColor: 'rgba(11, 16, 23, 0.97)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Compass className="h-4 w-4 text-[#e2b86f]" />
            <h2 className="font-display text-sm tracking-[0.14em] text-[#f5efe2] sm:text-base">
              THE FORGOTTEN WILDS
            </h2>
            <span className="hidden text-xs text-[#ebe6dc]/55 sm:inline">· {locationName}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-8 w-8 items-center justify-center rounded border border-white/15 text-[#ebe6dc]/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Map Canvas Body */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
          <div className="relative aspect-square h-full max-h-full max-w-full overflow-hidden rounded border border-white/15 bg-[#101815]">
            {mapUrl && (
              <img
                src={mapUrl}
                alt="World Terrain Map"
                className="h-full w-full select-none object-cover"
                draggable={false}
              />
            )}

            {/* Named landmark markers with distinct biome icons */}
            {WORLD_LOCATIONS.map((loc) => {
              const st = KIND_STYLE[loc.kind];
              return (
                <div
                  key={loc.id}
                  className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                  style={{ left: `${toPct(loc.x)}%`, top: `${toPct(loc.z)}%` }}
                >
                  <div
                    className="flex h-6 w-6 items-center justify-center rounded-full border shadow-md"
                    style={{
                      color: st.color,
                      backgroundColor: st.bg,
                      borderColor: st.color,
                    }}
                  >
                    <LandmarkIcon kind={loc.kind} />
                  </div>
                  <span
                    className="mt-0.5 whitespace-nowrap rounded px-1 py-0.5 text-[9px] font-medium tracking-wide text-[#f5efe2] shadow"
                    style={{ backgroundColor: 'rgba(8, 12, 17, 0.8)' }}
                  >
                    {loc.name.replace(/^The /, '')}
                  </span>
                </div>
              );
            })}

            {/* Player Marker Arrow */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${toPct(playerX)}%`, top: `${toPct(playerZ)}%` }}
            >
              <div style={{ transform: `rotate(${headingDeg}deg)` }}>
                <svg width="26" height="26" viewBox="0 0 26 26">
                  <path
                    d="M13 2 L20 20 L13 15.5 L6 20 Z"
                    fill="#f8d27d"
                    stroke="#080c11"
                    strokeWidth="2"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Legend strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2 text-[10px] text-[#ebe6dc]/75">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1"><Castle className="h-3 w-3 text-[#f0b289]" /> Castle</span>
            <span className="flex items-center gap-1"><Flame className="h-3 w-3 text-[#ff6d3b]" /> Dragon Nests</span>
            <span className="flex items-center gap-1"><Droplets className="h-3 w-3 text-[#66eba6]" /> Swamp</span>
            <span className="flex items-center gap-1"><Waves className="h-3 w-3 text-[#57d4f2]" /> Lake & River</span>
            <span className="flex items-center gap-1"><Gem className="h-3 w-3 text-[#b48bff]" /> Dark Caves</span>
            <span className="flex items-center gap-1"><Landmark className="h-3 w-3 text-[#e6c980]" /> Ruins</span>
          </div>
          <span className="font-mono tabular-nums text-[#e2b86f]">
            {Math.round(playerX)}, {Math.round(playerZ)}
          </span>
        </div>
      </div>
    </div>
  );
}
