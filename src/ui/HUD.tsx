import React, { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUp,
  Axe,
  Backpack,
  Columns2,
  Compass,
  DoorOpen,
  Flame,
  Hammer,
  Hand,
  Home,
  Layers,
  LayoutGrid,
  Minus,
  Mountain,
  Pause,
  RotateCw,
  Square,
  Sword,
  Trash2,
  Trees,
  Triangle,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  BUILD_PIECES,
  BuildPieceType,
  EquippedTool,
  HudSnapshot,
  ITEM_DEFS,
} from '../types/game';
import type { InputManager } from '../core/InputManager';
import { Minimap } from './Minimap';
import { ItemIcon } from './InventoryPanel';

interface HUDProps {
  hud: HudSnapshot;
  mapUrl: string;
  muted: boolean;
  showTouchControls: boolean;
  inputRef: React.MutableRefObject<InputManager | null>;
  onPause: () => void;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onOpenInventory: () => void;
  onEquipTool: (tool: EquippedTool) => void;
  onSelectBuildPiece: (piece: BuildPieceType) => void;
  onToggleBuildMaterial: () => void;
  onRotateBuild: () => void;
  onToggleDemolish: () => void;
  onPrimaryAction: () => void;
  onInteract: () => void;
}

const CARDINALS: Array<{ label: string; deg: number }> = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
];

function relDeg(target: number, heading: number): number {
  let d = target - heading;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function BuildPieceIcon({ piece, className = 'h-4 w-4' }: { piece: BuildPieceType; className?: string }) {
  switch (piece) {
    case 'wall':
      return <Square className={className} />;
    case 'half_wall':
      return <Minus className={className} />;
    case 'door_wall':
      return <DoorOpen className={className} />;
    case 'window_wall':
      return <LayoutGrid className={className} />;
    case 'floor':
      return <Layers className={className} />;
    case 'half_floor':
      return <Columns2 className={className} />;
    case 'ramp':
      return <Triangle className={className} />;
    case 'roof':
      return <Home className={className} />;
    case 'campfire':
      return <Flame className={className} />;
    case 'torch':
      return <Hammer className={className} />;
  }
}

export function HUD({
  hud,
  mapUrl,
  muted,
  showTouchControls,
  inputRef,
  onPause,
  onToggleMute,
  onOpenMap,
  onOpenInventory,
  onEquipTool,
  onSelectBuildPiece,
  onToggleBuildMaterial,
  onRotateBuild,
  onToggleDemolish,
  onPrimaryAction,
  onInteract,
}: HUDProps) {
  const [autoRunLocked, setAutoRunLocked] = useState(false);
  const [dragIntoSprintLock, setDragIntoSprintLock] = useState(false);
  const [crouchActive, setCrouchActive] = useState(false);
  const joystickCenter = useRef<{ x: number; y: number } | null>(null);
  const lookTouch = useRef<{ x: number; y: number; id: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const dragLockArmed = useRef(false);

  const setAutoRun = (next: boolean) => {
    setAutoRunLocked(next);
    if (inputRef.current) {
      inputRef.current.touch.autoRun = next;
    }
  };

  const handleJoystickStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joystickCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(t.clientX, t.clientY);
  };

  const updateJoystick = (cx: number, cy: number) => {
    const c = joystickCenter.current;
    if (!c || !inputRef.current) return;
    const maxR = 38;
    const rawDx = cx - c.x;
    const rawDy = cy - c.y;

    // PUBG-style: pulling upward beyond the top rim arms the Sprint-Lock zone
    const overSprintZone = rawDy < -54 && Math.abs(rawDx) < 42;
    dragLockArmed.current = overSprintZone;
    setDragIntoSprintLock(overSprintZone);

    // Pulling joystick down cancels active auto-run immediately
    if (rawDy > 18 && autoRunLocked) {
      setAutoRun(false);
    }

    let dx = rawDx;
    let dy = rawDy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    inputRef.current.touch.moveX = dx / maxR;
    inputRef.current.touch.moveY = -dy / maxR;
  };

  const handleJoystickEnd = () => {
    joystickCenter.current = null;
    if (dragLockArmed.current) {
      setAutoRun(true);
    }
    dragLockArmed.current = false;
    setDragIntoSprintLock(false);
    setKnobOffset({ x: 0, y: 0 });
    if (inputRef.current) {
      inputRef.current.touch.moveX = 0;
      inputRef.current.touch.moveY = 0;
    }
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouch.current = { x: t.clientX, y: t.clientY, id: t.identifier };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!lookTouch.current || !inputRef.current) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouch.current.id) {
        const dx = t.clientX - lookTouch.current.x;
        const dy = t.clientY - lookTouch.current.y;
        lookTouch.current.x = t.clientX;
        lookTouch.current.y = t.clientY;
        inputRef.current.addTouchLook(dx, dy);
      }
    }
  };

  const handleLookEnd = () => {
    lookTouch.current = null;
  };

  const totalItems = Object.values(hud.inventory).reduce((sum, v) => sum + (v ?? 0), 0);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden text-[#ebe6dc]">
      {/* Subtle underwater teal tint overlay */}
      {hud.isUnderwater && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundColor: 'rgba(12, 68, 86, 0.34)' }}
        />
      )}

      {/* Touch camera look zone (right half) when mobile controls are active */}
      {showTouchControls && (
        <div
          className="pointer-events-auto absolute bottom-0 right-0 top-14 w-1/2"
          onTouchStart={handleLookStart}
          onTouchMove={handleLookMove}
          onTouchEnd={handleLookEnd}
          onTouchCancel={handleLookEnd}
        />
      )}

      {/* Top-Left GTA-style circular radar Minimap + compact HP/SP bars */}
      <div className="absolute left-3 top-2.5 flex items-start gap-2.5">
        <Minimap
          mapUrl={mapUrl}
          playerX={hud.position.x}
          playerZ={hud.position.z}
          headingDeg={hud.headingDeg}
          onOpenFullMap={onOpenMap}
        />

        <div
          className="mt-1 flex w-28 flex-col gap-1.5 rounded border border-white/12 p-2 sm:w-36"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.66)' }}
        >
          <div>
            <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] text-[#ebe6dc]/75">
              <span>HP</span>
              <span className="tabular-nums">{Math.round(hud.health)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#c8564b] transition-transform duration-150"
                style={{
                  width: '100%',
                  transformOrigin: 'left',
                  transform: `scaleX(${hud.health / hud.maxHealth})`,
                }}
              />
            </div>
          </div>
          <div>
            <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] text-[#ebe6dc]/75">
              <span>SP</span>
              <span className="tabular-nums">{Math.round(hud.stamina)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#c9a461] transition-transform duration-100"
                style={{
                  width: '100%',
                  transformOrigin: 'left',
                  transform: `scaleX(${hud.stamina / hud.maxStamina})`,
                }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between font-mono text-[9px] text-[#ebe6dc]/60">
            <span>{hud.timeLabel}</span>
            <span>{hud.discoveredCount}/{hud.totalLocations}</span>
          </div>
        </div>
      </div>

      {/* Top center compass ribbon (desktop/wide landscape) */}
      <div className="absolute left-1/2 top-2.5 hidden w-[min(360px,42vw)] -translate-x-1/2 flex-col items-center md:flex">
        <div
          className="relative h-6 w-full overflow-hidden rounded border border-white/15"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
        >
          <div className="absolute left-1/2 top-0 h-2 w-px -translate-x-1/2 bg-[#e2b86f]" />
          {CARDINALS.map((c) => {
            const rel = relDeg(c.deg, hud.headingDeg);
            if (Math.abs(rel) > 90) return null;
            const leftPct = 50 + (rel / 90) * 48;
            return (
              <span
                key={c.label}
                style={{ left: `${leftPct}%` }}
                className={`absolute top-0.5 -translate-x-1/2 font-mono text-[9px] font-medium ${
                  c.label.length === 1 ? 'text-[#f0e6cf]' : 'text-[#ebe6dc]/45'
                }`}
              >
                {c.label}
              </span>
            );
          })}
          {hud.markers.map((m) => {
            if (Math.abs(m.bearingDeg) > 85 || m.distance < 18) return null;
            const leftPct = 50 + (m.bearingDeg / 90) * 48;
            return (
              <span
                key={m.id}
                style={{ left: `${leftPct}%` }}
                title={m.label}
                className="absolute bottom-1 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-[#6ec4c7]"
              />
            );
          })}
        </div>
        <div className="mt-0.5 text-[10px] tracking-wide text-[#ebe6dc]/80">
          {hud.locationName}
        </div>
      </div>

      {/* Top right utility cluster */}
      <div className="pointer-events-auto absolute right-3 top-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenInventory}
          aria-label="Open backpack"
          title="Backpack (I / Tab)"
          className="relative flex h-9 w-9 items-center justify-center rounded border border-white/15 text-[#e2b86f] transition-colors hover:bg-white/10"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.64)' }}
        >
          <Backpack className="h-4 w-4" />
          <span className="absolute -bottom-1 -right-1 rounded-sm bg-[#c9a461] px-1 font-mono text-[8px] font-bold text-[#0b1016]">
            {totalItems}
          </span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-9 w-9 items-center justify-center rounded border border-white/15 text-[#ebe6dc]/85 transition-colors hover:bg-white/10"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.64)' }}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onPause}
          aria-label="Pause game"
          className="flex h-9 w-9 items-center justify-center rounded border border-white/15 text-[#ebe6dc]/85 transition-colors hover:bg-white/10"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.64)' }}
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Discovery Toast Banner */}
      {hud.toast && (
        <div
          key={hud.toast.key}
          className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded border border-[#c9a461]/40 px-5 py-1.5 text-center shadow-xl"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.84)' }}
        >
          <div className="font-display text-sm tracking-[0.1em] text-[#f5efe2]">
            {hud.toast.title}
          </div>
          <div className="text-[10px] text-[#ebe6dc]/70">{hud.toast.subtitle}</div>
        </div>
      )}

      {/* Loot pickup toast */}
      {hud.lootToast && (
        <div
          key={hud.lootToast.id}
          className="pointer-events-none absolute left-1/2 top-[60%] flex -translate-x-1/2 items-center gap-2 rounded border border-[#c9a461]/45 px-3 py-1 text-xs font-medium text-[#f5efe2] shadow-lg"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.82)' }}
        >
          <ItemIcon itemId={hud.lootToast.itemId} className="h-4 w-4" />
          <span className="font-mono text-[#e2b86f]">+{hud.lootToast.amount}</span>
          <span>{ITEM_DEFS[hud.lootToast.itemId].name}</span>
        </div>
      )}

      {/* Subtle center reticle */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div
          className={`h-1.5 w-1.5 rounded-full ring-1 ring-black/60 ${
            hud.demolishMode
              ? 'bg-[#ff5252]'
              : hud.buildMode
                ? 'bg-[#4de38f]'
                : hud.equippedTool === 'sword'
                  ? 'bg-[#a6ecff]'
                  : 'bg-[#ebe6dc]/80'
          }`}
        />
      </div>

      {/* Contextual look prompt */}
      {hud.lookPrompt && (
        <div
          className="absolute left-1/2 top-[54%] -translate-x-1/2 whitespace-nowrap rounded border border-white/15 px-3 py-1 text-[10px] tracking-wide text-[#f0e6cf] sm:text-[11px]"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.72)' }}
        >
          {hud.lookPrompt}
        </div>
      )}

      {/* BOTTOM HORIZONTAL HOTBAR + COMPACT BUILD DRAWER */}
      <div className="pointer-events-auto absolute bottom-2.5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-3.5">
        {/* Expanded Build Piece Row (appears smoothly above hotbar when Build mode is active) */}
        {hud.buildMode && (
          <div
            className="flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-lg border border-[#4de38f]/40 p-1 shadow-xl"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.84)' }}
          >
            {/* Wood / Stone Material Toggle */}
            <button
              type="button"
              onClick={onToggleBuildMaterial}
              aria-label="Toggle Wood or Stone"
              title="Material (G)"
              className={`flex h-9 shrink-0 items-center justify-center gap-1 rounded border px-2 font-mono text-[9px] font-bold active:scale-95 ${
                hud.buildMaterial === 'stone'
                  ? 'border-[#b9c2d0] bg-[#4a5568]/65 text-[#e8eef7]'
                  : 'border-[#c9a461] bg-[#6e4a2a]/65 text-[#f7ddb2]'
              }`}
            >
              {hud.buildMaterial === 'stone' ? (
                <Mountain className="h-3.5 w-3.5" />
              ) : (
                <Trees className="h-3.5 w-3.5" />
              )}
              <span>{hud.buildMaterial === 'stone' ? 'S' : 'W'}</span>
            </button>

            {BUILD_PIECES.map((bp) => {
              const activeCost =
                bp.supportsMaterial && hud.buildMaterial === 'stone' && bp.stoneCost
                  ? bp.stoneCost
                  : bp.cost;
              const costNum = Object.values(activeCost).reduce((a, b) => a + (b ?? 0), 0);
              const isSelected = !hud.demolishMode && hud.activeBuildPiece === bp.id;
              return (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => onSelectBuildPiece(bp.id)}
                  aria-label={`Build ${bp.name}`}
                  title={bp.name}
                  className={`relative flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded border transition-transform active:scale-95 ${
                    isSelected
                      ? 'border-[#4de38f] bg-[#246142]/65 text-[#92f8be]'
                      : 'border-white/12 bg-black/30 text-[#ebe6dc]/75 hover:bg-white/10'
                  }`}
                >
                  <BuildPieceIcon piece={bp.id} className="h-3.5 w-3.5" />
                  <span className="font-mono text-[7px] leading-none opacity-80">{costNum}</span>
                </button>
              );
            })}

            {/* 45° Rotation button */}
            <button
              type="button"
              onClick={onRotateBuild}
              aria-label="Rotate 45 degrees"
              title="Rotate 45° (R)"
              className="flex h-9 shrink-0 flex-col items-center justify-center rounded border border-[#e2b86f]/55 bg-black/40 px-1.5 text-[#e2b86f] active:scale-95"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="font-mono text-[7px] leading-none">{hud.buildRotationDeg}°</span>
            </button>

            {/* Demolish / Remove button */}
            <button
              type="button"
              onClick={onToggleDemolish}
              aria-label="Demolish structure"
              title="Demolish (X)"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border active:scale-95 ${
                hud.demolishMode
                  ? 'border-[#ff6b6b] bg-[#7f1d1d]/75 text-[#ffb4b4]'
                  : 'border-white/15 bg-black/35 text-[#ebe6dc]/75 hover:bg-white/10'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Primary Compact Hotbar: Slot 1 Axe | Slot 2 Steel Longsword | Slot 3 Build */}
        <div
          className="flex items-center gap-1.5 rounded-lg border border-[#c9a461]/35 p-1 shadow-2xl sm:p-1.5"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.78)' }}
        >
          {/* Slot 1: Forged Axe */}
          <button
            type="button"
            onClick={() => onEquipTool('axe')}
            aria-label="Equip Forged Axe"
            title="Forged Axe (1)"
            className={`relative flex h-10 w-11 items-center justify-center rounded border transition-transform active:scale-95 sm:h-11 sm:w-12 ${
              hud.equippedTool === 'axe'
                ? 'border-[#f0cf82] bg-[#c9a461]/32 text-[#ffe08c]'
                : 'border-white/12 bg-black/30 text-[#ebe6dc]/75 hover:bg-white/10'
            }`}
          >
            <span className="absolute left-1 top-0.5 font-mono text-[8px] opacity-60">1</span>
            <Axe className="h-5 w-5" />
          </button>

          {/* Slot 2: Steel Longsword */}
          <button
            type="button"
            onClick={() => onEquipTool('sword')}
            aria-label="Equip Steel Longsword"
            title="Steel Longsword (2)"
            className={`relative flex h-10 w-11 items-center justify-center rounded border transition-transform active:scale-95 sm:h-11 sm:w-12 ${
              hud.equippedTool === 'sword'
                ? 'border-[#9ce8ff] bg-[#1e526b]/55 text-[#d4f7ff]'
                : 'border-white/12 bg-black/30 text-[#ebe6dc]/75 hover:bg-white/10'
            }`}
          >
            <span className="absolute left-1 top-0.5 font-mono text-[8px] opacity-60">2</span>
            <Sword className="h-5 w-5" />
          </button>

          {/* Slot 3: Build Mode Toggle */}
          <button
            type="button"
            onClick={() => onEquipTool(hud.buildMode ? 'axe' : 'build')}
            aria-label="Toggle Build Mode"
            title="Build (B)"
            className={`relative flex h-10 w-11 items-center justify-center rounded border transition-transform active:scale-95 sm:h-11 sm:w-12 ${
              hud.buildMode
                ? 'border-[#4de38f] bg-[#246142]/60 text-[#92f8be]'
                : 'border-white/12 bg-black/30 text-[#ebe6dc]/75 hover:bg-white/10'
            }`}
          >
            <span className="absolute left-1 top-0.5 font-mono text-[8px] opacity-60">B</span>
            <Hammer className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Desktop bottom-right minimal coordinates */}
      {!showTouchControls && (
        <div
          className="absolute bottom-4 right-4 hidden items-center gap-2 rounded border border-white/12 px-3 py-1.5 text-[11px] text-[#ebe6dc]/70 lg:flex"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.6)' }}
        >
          <Compass className="h-3.5 w-3.5 text-[#6ec4c7]" />
          <span className="font-mono tabular-nums">
            {hud.position.x}, {hud.position.y}, {hud.position.z}
          </span>
        </div>
      )}

      {/* Landscape Mobile Icon-Only Controls */}
      {showTouchControls && (
        <>
          {/* PUBG-STYLE SPRINT-LOCK BUTTON DIRECTLY ABOVE LEFT JOYSTICK */}
          <button
            type="button"
            aria-label="Sprint Lock"
            onTouchStart={(e) => {
              e.preventDefault();
              setAutoRun(!autoRunLocked);
            }}
            className={`pointer-events-auto absolute bottom-[132px] left-[46px] flex h-10 w-10 items-center justify-center rounded-full border shadow-lg transition-all sm:bottom-[146px] sm:left-[54px] sm:h-11 sm:w-11 ${
              autoRunLocked || dragIntoSprintLock
                ? 'scale-110 border-[#ffe08c] bg-[#c9a461]/90 text-[#0b1016]'
                : 'border-white/30 text-[#f5efe2]'
            }`}
            style={
              autoRunLocked || dragIntoSprintLock
                ? undefined
                : { backgroundColor: 'rgba(8, 12, 17, 0.56)' }
            }
          >
            <Wind className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>

          {/* Left-thumb directional joystick */}
          <div
            aria-label="Movement joystick"
            className="pointer-events-auto absolute bottom-5 left-5 flex h-24 w-24 items-center justify-center rounded-full border border-white/25 sm:h-28 sm:w-28"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.42)' }}
            onTouchStart={handleJoystickStart}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (t) updateJoystick(t.clientX, t.clientY);
            }}
            onTouchEnd={handleJoystickEnd}
            onTouchCancel={handleJoystickEnd}
          >
            <div className="pointer-events-none absolute top-1.5 h-1.5 w-1.5 rotate-45 border-l border-t border-white/40" />
            <div className="pointer-events-none absolute bottom-1.5 h-1.5 w-1.5 rotate-45 border-b border-r border-white/40" />
            <div className="pointer-events-none absolute left-1.5 h-1.5 w-1.5 rotate-45 border-b border-l border-white/40" />
            <div className="pointer-events-none absolute right-1.5 h-1.5 w-1.5 rotate-45 border-r border-t border-white/40" />
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#f5e3ba]/60 shadow-lg"
              style={{
                backgroundColor: autoRunLocked
                  ? 'rgba(240, 207, 130, 0.92)'
                  : 'rgba(201, 164, 97, 0.82)',
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            >
              <div className="h-2.5 w-2.5 rounded-full bg-[#0b1016]/50" />
            </div>
          </div>

          {/* Right-thumb arc of crisp graphical icon-only action buttons (ZERO text labels!) */}
          <div className="pointer-events-auto absolute bottom-5 right-5 flex flex-col items-end gap-2">
            {/* Upper row: Gather/Fish + Primary Attack/Place/Demolish */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Gather or Fish"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onInteract();
                }}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#6ec4c7]/60 text-[#6ec4c7] shadow-lg active:scale-95"
                style={{ backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
              >
                <Hand className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label={
                  hud.demolishMode
                    ? 'Demolish'
                    : hud.buildMode
                      ? 'Place structure'
                      : hud.equippedTool === 'sword'
                        ? 'Slash sword'
                        : 'Swing axe'
                }
                onTouchStart={(e) => {
                  e.preventDefault();
                  onPrimaryAction();
                }}
                className={`flex h-13 w-13 items-center justify-center rounded-full border shadow-lg active:scale-95 ${
                  hud.demolishMode
                    ? 'border-[#ff6b6b]/85 text-[#ff8a8a]'
                    : hud.buildMode
                      ? 'border-[#4de38f]/80 text-[#4de38f]'
                      : hud.equippedTool === 'sword'
                        ? 'border-[#9ce8ff]/80 text-[#d4f7ff]'
                        : 'border-[#e2b86f]/75 text-[#f5e3ba]'
                }`}
                style={{
                  backgroundColor: hud.demolishMode
                    ? 'rgba(110, 26, 26, 0.72)'
                    : hud.buildMode
                      ? 'rgba(26, 78, 52, 0.72)'
                      : hud.equippedTool === 'sword'
                        ? 'rgba(26, 68, 92, 0.72)'
                        : 'rgba(130, 74, 34, 0.64)',
                }}
              >
                {hud.demolishMode ? (
                  <Trash2 className="h-6 w-6" />
                ) : hud.buildMode ? (
                  <Hammer className="h-6 w-6" />
                ) : hud.equippedTool === 'sword' ? (
                  <Sword className="h-6 w-6" />
                ) : (
                  <Axe className="h-6 w-6" />
                )}
              </button>
            </div>

            {/* Lower row: Crouch + Jump */}
            <div className="flex items-end gap-2">
              <button
                type="button"
                aria-label="Crouch"
                onTouchStart={(e) => {
                  e.preventDefault();
                  setCrouchActive((prev) => {
                    const next = !prev;
                    if (inputRef.current) inputRef.current.touch.crouch = next;
                    return next;
                  });
                }}
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                  crouchActive
                    ? 'border-[#e2b86f] bg-[#c9a461]/80 text-[#0b1016]'
                    : 'border-white/25 text-[#ebe6dc]'
                }`}
                style={crouchActive ? undefined : { backgroundColor: 'rgba(8, 12, 17, 0.56)' }}
              >
                <ArrowDownToLine className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="Jump"
                onTouchStart={(e) => {
                  e.preventDefault();
                  if (inputRef.current) inputRef.current.touch.jump = true;
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  if (inputRef.current) inputRef.current.touch.jump = false;
                }}
                onTouchCancel={() => {
                  if (inputRef.current) inputRef.current.touch.jump = false;
                }}
                className="flex h-13 w-13 items-center justify-center rounded-full border border-[#e2b86f]/70 text-[#f5efe2] shadow-lg active:scale-95"
                style={{ backgroundColor: 'rgba(201, 164, 97, 0.34)' }}
              >
                <ArrowUp className="h-6 w-6 stroke-[2.4]" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
