import React, { useRef, useState } from 'react';
import {
  Castle,
  Compass,
  Crosshair,
  Droplets,
  Flame,
  Gem,
  Home,
  Landmark,
  Mountain,
  Skull,
  Snowflake,
  Sun,
  Trees,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LocationId, LocationInfo, TERRAIN_SIZE, WORLD_LOCATIONS } from '../types/game';

interface FullMapOverlayProps {
  mapUrl: string;
  fogUrl: string;
  exploredPct: number;
  discoveredIds: LocationId[];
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
  temple: { color: '#ffd26b', bg: 'rgba(56, 42, 16, 0.94)' },
  volcano: { color: '#ff5226', bg: 'rgba(58, 18, 12, 0.94)' },
  frozen: { color: '#9ee6ff', bg: 'rgba(16, 44, 62, 0.94)' },
  dungeon: { color: '#c4b8e8', bg: 'rgba(34, 26, 46, 0.94)' },
  village: { color: '#f7d288', bg: 'rgba(54, 40, 20, 0.94)' },
  hollow_tree: { color: '#7ef5ff', bg: 'rgba(16, 50, 56, 0.94)' },
};

function LandmarkIcon({ kind }: { kind: LocationInfo['kind'] }) {
  const cls = 'h-3.5 w-3.5';
  switch (kind) {
    case 'forest': return <Trees className={cls} />;
    case 'water': return <Waves className={cls} />;
    case 'ruins': return <Landmark className={cls} />;
    case 'cave': return <Gem className={cls} />;
    case 'mountain': return <Mountain className={cls} />;
    case 'swamp': return <Droplets className={cls} />;
    case 'castle': return <Castle className={cls} />;
    case 'dragon': return <Flame className={cls} />;
    case 'temple': return <Sun className={cls} />;
    case 'volcano': return <Flame className={cls} />;
    case 'frozen': return <Snowflake className={cls} />;
    case 'dungeon': return <Skull className={cls} />;
    case 'village': return <Home className={cls} />;
    case 'hollow_tree': return <Gem className={cls} />;
  }
}

export function FullMapOverlay({
  mapUrl,
  fogUrl,
  exploredPct,
  discoveredIds,
  playerX,
  playerZ,
  headingDeg,
  locationName,
  onClose,
}: FullMapOverlayProps) {
  const [zoom, setZoom] = useState(1.2);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState<LocationInfo | null>(null);
  const discoveredSet = new Set(discoveredIds);

  const dragRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1.2);

  const half = TERRAIN_SIZE * 0.5;
  const toPct = (coord: number) => ((coord + half) / TERRAIN_SIZE) * 100;
  const clampZoom = (z: number) => Math.max(0.85, Math.min(4.4, z));
  const clampPan = (px: number, py: number, z: number) => {
    const limit = Math.max(100, (z - 0.55) * 240);
    return { x: Math.max(-limit, Math.min(limit, px)), y: Math.max(-limit, Math.min(limit, py)) };
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = clampZoom(prev + delta);
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const centerOnPlayer = () => {
    const nextZoom = 2.0;
    setZoom(nextZoom);
    setPan(clampPan(-(playerX / half) * 135 * nextZoom, -(playerZ / half) * 135 * nextZoom, nextZoom));
  };

  const resetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setSelected(null);
  };

  const invScale = 1 / Math.max(0.85, Math.min(2.7, zoom));

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col text-[#ebe6dc]"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.97)' }}
    >
      {/* Fantasy Cartographic Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#c9a461]/30 px-3 py-1.5 sm:px-5 sm:py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Compass className="h-4 w-4 shrink-0 text-[#e2b86f]" />
          <h2 className="truncate font-display text-xs tracking-[0.14em] text-[#f5efe2] sm:text-sm">
            ATLAS OF ECLIPSE
          </h2>
          <span className="hidden text-[10px] text-[#ebe6dc]/55 sm:inline">
            · {locationName} · {exploredPct}% explored
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-[10px] tabular-nums text-[#e2b86f]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={resetView}
            className="rounded border border-white/15 px-2 py-0.5 font-mono text-[10px] text-[#ebe6dc]/85 hover:bg-white/10"
          >
            FIT
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-7 w-7 items-center justify-center rounded border border-white/20 text-[#f5efe2] hover:bg-white/10 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Pan/Zoom Interactive Map Viewport */}
      <div
        className="relative flex-1 touch-none overflow-hidden select-none bg-[#090d11]"
        onWheel={(e) => { e.preventDefault(); adjustZoom(e.deltaY < 0 ? 0.28 : -0.28); }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragRef.current = { x: e.clientX, y: e.clientY, startPanX: pan.x, startPanY: pan.y };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current || pinchDistRef.current !== null) return;
          setPan(clampPan(dragRef.current.startPanX + (e.clientX - dragRef.current.x), dragRef.current.startPanY + (e.clientY - dragRef.current.y), zoom));
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onPointerCancel={() => { dragRef.current = null; }}
        onPointerLeave={() => { dragRef.current = null; }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            pinchDistRef.current = Math.hypot(e.touches[1].clientX - e.touches[0].clientX, e.touches[1].clientY - e.touches[0].clientY);
            pinchStartZoomRef.current = zoom;
            dragRef.current = null;
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchDistRef.current !== null) {
            const dist = Math.hypot(e.touches[1].clientX - e.touches[0].clientX, e.touches[1].clientY - e.touches[0].clientY);
            const nextZ = clampZoom(pinchStartZoomRef.current * (dist / pinchDistRef.current));
            setZoom(nextZ);
            setPan((p) => clampPan(p.x, p.y, nextZ));
          }
        }}
        onTouchEnd={() => { pinchDistRef.current = null; }}
      >
        <div
          className="absolute left-1/2 top-1/2 aspect-square"
          style={{
            width: 'min(90vw, 82vh)',
            height: 'min(90vw, 82vh)',
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
        >
          <div className="relative h-full w-full overflow-hidden rounded border border-[#c9a461]/50 shadow-2xl">
            {mapUrl && (
              <img src={mapUrl} alt="Fantasy World Map" className="h-full w-full object-cover" draggable={false} />
            )}

            {/* Dynamic Feathered Fog of War Overlay */}
            {fogUrl && (
              <img
                src={fogUrl}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                draggable={false}
              />
            )}

            {/* Discovered Landmark Pins (hidden lands stay mysterious until explored!) */}
            {WORLD_LOCATIONS.map((loc) => {
              const isDiscovered = discoveredSet.has(loc.id) || loc.id === 'enchanted_forest' || loc.id === 'crystal_lake';
              if (!isDiscovered) return null;
              const st = KIND_STYLE[loc.kind];
              const isSel = selected?.id === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setSelected(loc); }}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                  style={{
                    left: `${toPct(loc.x)}%`,
                    top: `${toPct(loc.z)}%`,
                    transform: `translate(-50%, -50%) scale(${invScale})`,
                  }}
                >
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full border shadow-lg ${isSel ? 'scale-125 ring-2 ring-[#f5efe2]' : ''}`}
                    style={{ color: st.color, backgroundColor: st.bg, borderColor: st.color }}
                  >
                    <LandmarkIcon kind={loc.kind} />
                  </div>
                  <span
                    className="mt-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-semibold text-[#f5efe2] shadow"
                    style={{ backgroundColor: 'rgba(8, 12, 17, 0.88)' }}
                  >
                    {loc.name.replace(/^The /, '')}
                  </span>
                </button>
              );
            })}

            {/* Player Arrow */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${toPct(playerX)}%`,
                top: `${toPct(playerZ)}%`,
                transform: `translate(-50%, -50%) scale(${invScale}) rotate(${headingDeg}deg)`,
              }}
            >
              <svg width="26" height="26" viewBox="0 0 28 28">
                <path d="M14 2 L22 22 L14 17 L6 22 Z" fill="#ffe085" stroke="#080c11" strokeWidth="2.2" />
              </svg>
            </div>
          </div>
        </div>

        {/* Zoom + Recenter Controls */}
        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => adjustZoom(0.45)}
            aria-label="Zoom in"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#c9a461]/55 text-[#f5efe2] shadow-lg active:scale-95"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.9)' }}
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(-0.45)}
            aria-label="Zoom out"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#c9a461]/55 text-[#f5efe2] shadow-lg active:scale-95"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.9)' }}
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={centerOnPlayer}
            aria-label="Center on player"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#6ec4c7]/65 text-[#6ec4c7] shadow-lg active:scale-95"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.9)' }}
          >
            <Crosshair className="h-4 w-4" />
          </button>
        </div>

        {/* Selected Discovered Landmark Card */}
        {selected && (
          <div
            className="absolute bottom-3 left-3 max-w-xs rounded border border-[#c9a461]/50 px-3 py-2 text-xs shadow-xl"
            style={{ backgroundColor: 'rgba(10, 15, 22, 0.94)' }}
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
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 px-3 py-1 text-[10px] text-[#ebe6dc]/75 sm:px-5">
        <span>{discoveredIds.length}/{WORLD_LOCATIONS.length} landmarks discovered · {exploredPct}% mapped</span>
        <span className="font-mono tabular-nums text-[#e2b86f]">
          {Math.round(playerX)}, {Math.round(playerZ)}
        </span>
      </div>
    </div>
  );
}
