import { TERRAIN_SIZE, WORLD_LOCATIONS, LocationInfo } from '../types/game';

interface MinimapProps {
  mapUrl: string;
  playerX: number;
  playerZ: number;
  headingDeg: number;
  onOpenFullMap: () => void;
}

const KIND_COLOR: Record<LocationInfo['kind'], string> = {
  forest: '#7ed17b',
  water: '#57d4f2',
  ruins: '#e6c980',
  cave: '#b48bff',
  mountain: '#d8dee8',
  swamp: '#66eba6',
  castle: '#e8a282',
  dragon: '#ff6433',
  temple: '#ffd26b',
  volcano: '#ff5226',
  frozen: '#9ee6ff',
  dungeon: '#c4b8e8',
  village: '#f2c96d',
  hollow_tree: '#5eeeff',
};

/**
 * GTA-style circular radar minimap anchored in the top-left corner.
 * Clicking or tapping opens the full interactive World Map overlay.
 */
export function Minimap({ mapUrl, playerX, playerZ, headingDeg, onOpenFullMap }: MinimapProps) {
  const viewSize = 112; // Diameter in CSS pixels
  const radarRange = 175; // World meters visible from center to edge
  const halfTerrain = TERRAIN_SIZE * 0.5;
  const imgScale = TERRAIN_SIZE / (radarRange * 2);
  const bgSizePx = viewSize * imgScale;

  // Player normalized coordinates (0..1) inside terrain texture
  const pNormX = (playerX + halfTerrain) / TERRAIN_SIZE;
  const pNormZ = (playerZ + halfTerrain) / TERRAIN_SIZE;
  const bgLeft = viewSize * 0.5 - pNormX * bgSizePx;
  const bgTop = viewSize * 0.5 - pNormZ * bgSizePx;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpenFullMap();
      }}
      aria-label="Open world map"
      title="Open World Map (M)"
      className="pointer-events-auto group relative flex items-center justify-center rounded-full border-2 border-[#c9a461]/70 shadow-xl transition-transform active:scale-95"
      style={{
        width: viewSize,
        height: viewSize,
        backgroundColor: 'rgba(8, 12, 17, 0.85)',
      }}
    >
      {/* Clipped radar map viewport */}
      <div className="relative h-full w-full overflow-hidden rounded-full">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: mapUrl ? `url(${mapUrl})` : undefined,
            backgroundRepeat: 'no-repeat',
            backgroundSize: `${bgSizePx}px ${bgSizePx}px`,
            backgroundPosition: `${bgLeft}px ${bgTop}px`,
          }}
        />

        {/* Subtle circular radar rings */}
        <div className="pointer-events-none absolute inset-4 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute inset-9 rounded-full border border-white/10" />

        {/* Landmark blips clamped inside circular perimeter */}
        {WORLD_LOCATIONS.map((loc) => {
          const dx = loc.x - playerX;
          const dz = loc.z - playerZ;
          const dist = Math.hypot(dx, dz);
          const maxDotR = viewSize * 0.43;
          const scaledR = (dist / radarRange) * (viewSize * 0.5);
          const clampedR = Math.min(scaledR, maxDotR);
          const ang = Math.atan2(dz, dx);
          const ox = Math.cos(ang) * clampedR;
          const oy = Math.sin(ang) * clampedR;
          return (
            <span
              key={loc.id}
              className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/80"
              style={{
                left: viewSize * 0.5 + ox,
                top: viewSize * 0.5 + oy,
                backgroundColor: KIND_COLOR[loc.kind],
                opacity: scaledR > maxDotR ? 0.72 : 1,
              }}
            />
          );
        })}

        {/* Player heading cone + directional arrow */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ transform: `translate(-50%, -50%) rotate(${headingDeg}deg)` }}
        >
          <svg width="26" height="26" viewBox="0 0 26 26">
            <path d="M13 3 L19 18 L13 14.5 L7 18 Z" fill="#f5efe2" stroke="#080c11" strokeWidth="1.6" />
          </svg>
        </div>
      </div>

      {/* Crisp North indicator pinned to outer rim */}
      <span
        className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm border border-[#c9a461]/60 px-1 font-mono text-[9px] font-bold leading-tight text-[#f0e6cf]"
        style={{ backgroundColor: 'rgba(8, 12, 17, 0.94)' }}
      >
        N
      </span>
    </button>
  );
}
