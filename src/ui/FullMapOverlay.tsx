import React, { useRef, useState } from 'react';
import {
  Castle,
  Compass,
  Crosshair,
  Droplets,
  Flame,
  Gem,
  Landmark,
  Mountain,
  Trees,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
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
  forest: { color: '#7ed17b', bg: 'rgba(20, 44, 24, 0.92)' },
  water: { color: '#57d4f2', bg: 'rgba(12, 38, 52, 0.92)' },
  ruins: { color: '#e6c980', bg: 'rgba(46, 36, 18, 0.92)' },
  cave: { color: '#b48bff', bg: 'rgba(34, 22, 52, 0.92)' },
  mountain: { color: '#d8dee8', bg: 'rgba(28, 34, 44, 0.92)' },
  swamp: { color: '#66eba6', bg: 'rgba(16, 42, 32, 0.92)' },
  castle: { color: '#f0b289', bg: 'rgba(54, 28, 22, 0.94)' },
  dragon: { color: '#ff6d3b', bg: 'rgba(60, 20, 14, 0.94)' },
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
  const [zoom, setZoom] = useState(1.15);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState<LocationInfo | null>(null);

  const dragRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1.15);

  const half = TERRAIN_SIZE * 0.5;
  const toPct = (coord: number) => ((coord + half) / TERRAIN_SIZE) * 100;

  const clampZoom = (z: number) => Math.max(0.85, Math.min(4.2, z));

  const clampPan = (px: number, py: number, z: number) => {
    const limit = Math.max(80, (z - 0.6) * 210);
    return {
      x: Math.max(-limit, Math.min(limit, px)),
      y: Math.max(-limit, Math.min(limit, py)),
    };
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = clampZoom(prev + delta);
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const centerOnPlayer = () => {
    const nextZoom = 1.9;
    setZoom(nextZoom);
    // Offset map so player's normalized offset moves to center
    const nx = playerX / half;
    const ny = playerZ / half;
    setPan(clampPan(-nx * 130 * nextZoom, -ny * 130 * nextZoom, nextZoom));
  };

  const resetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setSelected(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.25 : -0.25);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { x: e.clientX, y: e.clientY, startPanX: pan.x, startPanY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || pinchDistRef.current !== null) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setPan(clampPan(dragRef.current.startPanX + dx, dragRef.current.startPanY + dy, zoom));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      pinchDistRef.current = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchStartZoomRef.current = zoom;
      dragRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchDistRef.current !== null) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const nextZ = clampZoom(pinchStartZoomRef.current * (dist / pinchDistRef.current));
      setZoom(nextZ);
      setPan((p) => clampPan(p.x, p.y, nextZ));
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  // Counter-scale labels & icons so they stay crisp & readable at every zoom level
  const invScale = 1 / Math.max(0.85, Math.min(2.6, zoom));

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col text-[#ebe6dc]"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.96)' }}
    >
      {/* Top tactical header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#c9a461]/25 px-3 py-2 sm:px-5">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#e2b86f]" />
          <h2 className="font-display text-xs tracking-[0.14em] text-[#f5efe2] sm:text-sm">
            THE FORGOTTEN WILDS
          </h2>
          <span className="hidden text-[11px] text-[#ebe6dc]/55 sm:inline">· {locationName}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] tabular-nums text-[#e2b86f]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={resetView}
            className="rounded border border-white/15 px-2 py-1 font-mono text-[10px] text-[#ebe6dc]/80 hover:bg-white/10"
          >
            FIT
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-8 w-8 items-center justify-center rounded border border-white/20 text-[#f5efe2] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Fullscreen Interactive Pan/Zoom Map Viewport */}
      <div
        className="relative flex-1 touch-none overflow-hidden select-none bg-[#0a1114]"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="absolute left-1/2 top-1/2 aspect-square"
          style={{
            width: 'min(92vw, 82vh)',
            height: 'min(92vw, 82vh)',
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
        >
          <div className="relative h-full w-full overflow-hidden rounded border border-[#c9a461]/40 shadow-2xl">
            {mapUrl && (
              <img
                src={mapUrl}
                alt="Interactive World Map"
                className="h-full w-full object-cover"
                draggable={false}
              />
            )}

            {/* Named interactive landmark pins with counter-scaling */}
            {WORLD_LOCATIONS.map((loc) => {
              const st = KIND_STYLE[loc.kind];
              const isSel = selected?.id === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(loc);
                  }}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                  style={{
                    left: `${toPct(loc.x)}%`,
                    top: `${toPct(loc.z)}%`,
                    transform: `translate(-50%, -50%) scale(${invScale})`,
                  }}
                >
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full border shadow-lg transition-transform ${
                      isSel ? 'scale-125 ring-2 ring-[#f5efe2]' : ''
                    }`}
                    style={{
                      color: st.color,
                      backgroundColor: st.bg,
                      borderColor: st.color,
                    }}
                  >
                    <LandmarkIcon kind={loc.kind} />
                  </div>
                  <span
                    className="mt-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-[#f5efe2] shadow"
                    style={{ backgroundColor: 'rgba(8, 12, 17, 0.86)' }}
                  >
                    {loc.name.replace(/^The /, '')}
                  </span>
                </button>
              );
            })}

            {/* Player Arrow Marker */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${toPct(playerX)}%`,
                top: `${toPct(playerZ)}%`,
                transform: `translate(-50%, -50%) scale(${invScale}) rotate(${headingDeg}deg)`,
              }}
            >
              <svg width="28" height="28" viewBox="0 0 28 28">
                <path
                  d="M14 2 L22 22 L14 17 L6 22 Z"
                  fill="#ffe085"
                  stroke="#080c11"
                  strokeWidth="2.2"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Zoom + Center-on-Player Floating Controls (right side) */}
        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => adjustZoom(0.45)}
            aria-label="Zoom in"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#c9a461]/55 text-[#f5efe2] shadow-lg active:scale-95"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.88)' }}
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(-0.45)}
            aria-label="Zoom out"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#c9a461]/55 text-[#f5efe2] shadow-lg active:scale-95"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.88)' }}
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={centerOnPlayer}
            aria-label="Center on player"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#6ec4c7]/65 text-[#6ec4c7] shadow-lg active:scale-95"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.88)' }}
          >
            <Crosshair className="h-4 w-4" />
          </button>
        </div>

        {/* Selected Landmark Detail Card */}
        {selected && (
          <div
            className="absolute bottom-3 left-3 max-w-xs rounded border border-[#c9a461]/50 px-3 py-2 text-xs shadow-xl"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.92)' }}
          >
            <div className="flex items-center gap-2 font-display text-sm text-[#f5efe2]">
              <span style={{ color: KIND_STYLE[selected.kind].color }}>
                <LandmarkIcon kind={selected.kind} />
              </span>
              <span>{selected.name}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-[#ebe6dc]/70">{selected.subtitle}</div>
            <div className="mt-1 font-mono text-[10px] text-[#e2b86f]">
              {Math.round(Math.hypot(selected.x - playerX, selected.z - playerZ))}m away
            </div>
          </div>
        )}
      </div>

      {/* Compact Legend Strip */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 px-3 py-1.5 text-[10px] text-[#ebe6dc]/75 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <span className="flex items-center gap-1"><Castle className="h-3 w-3 text-[#f0b289]" /> Castle</span>
          <span className="flex items-center gap-1"><Flame className="h-3 w-3 text-[#ff6d3b]" /> Dragons</span>
          <span className="flex items-center gap-1"><Droplets className="h-3 w-3 text-[#66eba6]" /> Swamp</span>
          <span className="flex items-center gap-1"><Waves className="h-3 w-3 text-[#57d4f2]" /> Lake & River</span>
          <span className="flex items-center gap-1"><Gem className="h-3 w-3 text-[#b48bff]" /> Caves</span>
          <span className="flex items-center gap-1"><Landmark className="h-3 w-3 text-[#e6c980]" /> Ruins</span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 bg-[#dac08a]" /> Trails
          </span>
        </div>
        <span className="font-mono tabular-nums text-[#e2b86f]">
          {Math.round(playerX)}, {Math.round(playerZ)}
        </span>
      </div>
    </div>
  );
}
