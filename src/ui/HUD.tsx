import React, { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUp,
  Axe,
  Backpack,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  Hammer,
  Hand,
  Pause,
  RotateCw,
  Square,
  Triangle,
  Volume2,
  VolumeX,
  Wind,
  Layers,
} from 'lucide-react';
import {
  BUILD_PIECES,
  BuildPieceType,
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
  onToggleBuildMode: () => void;
  onSelectBuildPiece: (piece: BuildPieceType) => void;
  onRotateBuild: () => void;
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
    case 'floor':
      return <Layers className={className} />;
    case 'ramp':
      return <Triangle className={className} />;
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
  onToggleBuildMode,
  onSelectBuildPiece,
  onRotateBuild,
  onPrimaryAction,
  onInteract,
}: HUDProps) {
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [sprintActive, setSprintActive] = useState(false);
  const [crouchActive, setCrouchActive] = useState(false);
  const joystickCenter = useRef<{ x: number; y: number } | null>(null);
  const lookTouch = useRef<{ x: number; y: number; id: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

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
    const maxR = 40;
    let dx = cx - c.x;
    let dy = cy - c.y;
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

      {/* Top-Left GTA-style circular radar Minimap (clickable -> Full World Map) + compact vitals */}
      <div className="absolute left-3 top-3 flex items-start gap-2.5">
        <Minimap
          mapUrl={mapUrl}
          playerX={hud.position.x}
          playerZ={hud.position.z}
          headingDeg={hud.headingDeg}
          onOpenFullMap={onOpenMap}
        />

        {/* Compact HP/Stamina bars positioned neatly beside the radar */}
        <div
          className="mt-1 flex w-28 flex-col gap-1.5 rounded border border-white/12 p-2 sm:w-36"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.64)' }}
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

      {/* Top center compass ribbon (hidden on very narrow landscape widths if crowded) */}
      <div className="absolute left-1/2 top-3 hidden w-[min(360px,42vw)] -translate-x-1/2 flex-col items-center md:flex">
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

      {/* Top right icon-only utility buttons (NO manual Sun/Moon time toggle!) */}
      <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleBuildMode}
          aria-label="Toggle build mode"
          title="Build Mode (B)"
          className={`flex h-9 w-9 items-center justify-center rounded border transition-colors ${
            hud.buildMode
              ? 'border-[#e2b86f] bg-[#c9a461] text-[#0b1016]'
              : 'border-white/15 text-[#ebe6dc]/85 hover:bg-white/10'
          }`}
          style={hud.buildMode ? undefined : { backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
        >
          <Hammer className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenInventory}
          aria-label="Open backpack"
          title="Backpack (I / Tab)"
          className="relative flex h-9 w-9 items-center justify-center rounded border border-white/15 text-[#e2b86f] transition-colors hover:bg-white/10"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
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
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onPause}
          aria-label="Pause game"
          className="flex h-9 w-9 items-center justify-center rounded border border-white/15 text-[#ebe6dc]/85 transition-colors hover:bg-white/10"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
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
          className="pointer-events-none absolute left-1/2 top-[62%] flex -translate-x-1/2 items-center gap-2 rounded border border-[#c9a461]/45 px-3 py-1 text-xs font-medium text-[#f5efe2] shadow-lg"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.82)' }}
        >
          <ItemIcon itemId={hud.lootToast.itemId} className="h-4 w-4" />
          <span className="font-mono text-[#e2b86f]">+{hud.lootToast.amount}</span>
          <span>{ITEM_DEFS[hud.lootToast.itemId].name}</span>
        </div>
      )}

      {/* Build Mode piece selector strip */}
      {hud.buildMode && (
        <div
          className="pointer-events-auto absolute bottom-20 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-md border border-[#c9a461]/45 p-1.5 shadow-xl"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.82)' }}
        >
          {BUILD_PIECES.map((bp) => {
            const active = hud.activeBuildPiece === bp.id;
            const costText = Object.entries(bp.cost)
              .map(([k, v]) => `${v}${k[0].toUpperCase()}`)
              .join(' ');
            return (
              <button
                key={bp.id}
                type="button"
                onClick={() => onSelectBuildPiece(bp.id)}
                title={`${bp.name} (${costText})`}
                className={`flex flex-col items-center justify-center rounded px-2.5 py-1 text-[9px] transition-colors ${
                  active
                    ? 'bg-[#c9a461] text-[#0b1016]'
                    : 'text-[#ebe6dc]/80 hover:bg-white/10'
                }`}
              >
                <BuildPieceIcon piece={bp.id} className="h-4 w-4" />
                <span className="mt-0.5 font-mono text-[8px] opacity-85">{costText}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onRotateBuild}
            aria-label="Rotate piece"
            title="Rotate (R)"
            className="ml-1 flex h-9 w-9 items-center justify-center rounded border border-white/20 text-[#e2b86f] hover:bg-white/10"
          >
            <RotateCw className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Subtle center reticle */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div
          className={`h-1.5 w-1.5 rounded-full ring-1 ring-black/60 ${
            hud.buildMode ? 'bg-[#4de38f]' : 'bg-[#ebe6dc]/80'
          }`}
        />
      </div>

      {/* Contextual look prompt when targeting trees, herbs, fishing water, creatures, or landmarks */}
      {hud.lookPrompt && (
        <div
          className="absolute left-1/2 top-[56%] -translate-x-1/2 whitespace-nowrap rounded border border-white/15 px-3 py-1 text-[11px] tracking-wide text-[#f0e6cf]"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.72)' }}
        >
          {hud.lookPrompt}
        </div>
      )}

      {/* Desktop bottom-center collapsible controls bar */}
      {!showTouchControls && !hud.buildMode && (
        <div className="pointer-events-auto absolute bottom-4 left-1/2 hidden -translate-x-1/2 flex-col items-center md:flex">
          <button
            type="button"
            onClick={() => setControlsCollapsed((v) => !v)}
            className="mb-1 flex items-center gap-1 rounded-t border border-b-0 border-white/12 px-2.5 py-0.5 text-[10px] text-[#ebe6dc]/70 hover:text-white"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.6)' }}
          >
            {controlsCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            <span>{controlsCollapsed ? 'Controls' : 'Hide'}</span>
          </button>
          {!controlsCollapsed && (
            <div
              className="flex items-center gap-2.5 whitespace-nowrap rounded border border-white/12 px-3.5 py-1.5 text-[10px] text-[#ebe6dc]/78"
              style={{ backgroundColor: 'rgba(8, 12, 17, 0.64)' }}
            >
              <span><strong className="font-mono text-[#e2b86f]">WASD</strong> Move</span>
              <span>·</span>
              <span><strong className="font-mono text-[#e2b86f]">Click/F</strong> Axe</span>
              <span>·</span>
              <span><strong className="font-mono text-[#e2b86f]">E</strong> Gather/Fish</span>
              <span>·</span>
              <span><strong className="font-mono text-[#e2b86f]">B</strong> Build</span>
              <span>·</span>
              <span><strong className="font-mono text-[#e2b86f]">I</strong> Bag</span>
              <span>·</span>
              <span><strong className="font-mono text-[#e2b86f]">M</strong> Map</span>
            </div>
          )}
        </div>
      )}

      {/* Desktop bottom-right minimal coordinates */}
      {!showTouchControls && (
        <div
          className="absolute bottom-4 right-4 hidden items-center gap-2 rounded border border-white/12 px-3 py-1.5 text-[11px] text-[#ebe6dc]/70 sm:flex"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.6)' }}
        >
          <Compass className="h-3.5 w-3.5 text-[#6ec4c7]" />
          <span className="font-mono tabular-nums">
            {hud.position.x}, {hud.position.y}, {hud.position.z}
          </span>
        </div>
      )}

      {/* Landscape Mobile Icon-Only Controls (radial joystick + circular graphical SVG action buttons) */}
      {showTouchControls && (
        <>
          {/* Left-thumb directional joystick */}
          <div
            aria-label="Movement joystick"
            className="pointer-events-auto absolute bottom-5 left-6 flex h-28 w-28 items-center justify-center rounded-full border border-white/25"
            style={{ backgroundColor: 'rgba(8, 12, 17, 0.42)' }}
            onTouchStart={handleJoystickStart}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (t) updateJoystick(t.clientX, t.clientY);
            }}
            onTouchEnd={handleJoystickEnd}
            onTouchCancel={handleJoystickEnd}
          >
            <div className="pointer-events-none absolute top-2 h-1.5 w-1.5 rotate-45 border-l border-t border-white/40" />
            <div className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rotate-45 border-b border-r border-white/40" />
            <div className="pointer-events-none absolute left-2 h-1.5 w-1.5 rotate-45 border-b border-l border-white/40" />
            <div className="pointer-events-none absolute right-2 h-1.5 w-1.5 rotate-45 border-r border-t border-white/40" />
            <div
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#f5e3ba]/60 shadow-lg"
              style={{
                backgroundColor: 'rgba(201, 164, 97, 0.82)',
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            >
              <div className="h-3 w-3 rounded-full bg-[#0b1016]/50" />
            </div>
          </div>

          {/* Right-thumb arc of crisp graphical icon-only action buttons (ZERO text labels!) */}
          <div className="pointer-events-auto absolute bottom-5 right-6 flex flex-col items-end gap-2.5">
            {/* Upper row: Gather/Fish + Axe/Place */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Gather or Fish"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onInteract();
                }}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[#6ec4c7]/60 text-[#6ec4c7] shadow-lg active:scale-95"
                style={{ backgroundColor: 'rgba(8, 12, 17, 0.62)' }}
              >
                <Hand className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label={hud.buildMode ? 'Place structure' : 'Swing axe'}
                onTouchStart={(e) => {
                  e.preventDefault();
                  onPrimaryAction();
                }}
                className={`flex h-14 w-14 items-center justify-center rounded-full border shadow-lg active:scale-95 ${
                  hud.buildMode
                    ? 'border-[#4de38f]/80 text-[#4de38f]'
                    : 'border-[#e2b86f]/75 text-[#f5e3ba]'
                }`}
                style={{
                  backgroundColor: hud.buildMode
                    ? 'rgba(26, 78, 52, 0.68)'
                    : 'rgba(130, 74, 34, 0.62)',
                }}
              >
                {hud.buildMode ? <Hammer className="h-6 w-6" /> : <Axe className="h-6 w-6" />}
              </button>
            </div>

            {/* Lower row: Crouch + Sprint + Jump */}
            <div className="flex items-end gap-2.5">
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
                className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                  crouchActive
                    ? 'border-[#e2b86f] bg-[#c9a461]/80 text-[#0b1016]'
                    : 'border-white/25 text-[#ebe6dc]'
                }`}
                style={crouchActive ? undefined : { backgroundColor: 'rgba(8, 12, 17, 0.56)' }}
              >
                <ArrowDownToLine className="h-5 w-5" />
              </button>

              <button
                type="button"
                aria-label="Sprint"
                onTouchStart={(e) => {
                  e.preventDefault();
                  setSprintActive((prev) => {
                    const next = !prev;
                    if (inputRef.current) inputRef.current.touch.sprint = next;
                    return next;
                  });
                }}
                className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                  sprintActive
                    ? 'border-[#e2b86f] bg-[#c9a461]/80 text-[#0b1016]'
                    : 'border-white/25 text-[#ebe6dc]'
                }`}
                style={sprintActive ? undefined : { backgroundColor: 'rgba(8, 12, 17, 0.56)' }}
              >
                <Wind className="h-5 w-5" />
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
                className="flex h-14 w-14 items-center justify-center rounded-full border border-[#e2b86f]/70 text-[#f5efe2] shadow-lg active:scale-95"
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
