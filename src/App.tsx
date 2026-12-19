import { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { Game } from './core/Game';
import type { InputManager } from './core/InputManager';
import {
  BUILD_PIECES,
  DEFAULT_SETTINGS,
  GameSettings,
  HudSnapshot,
  WORLD_LOCATIONS,
} from './types/game';
import { MainMenu } from './ui/MainMenu';
import { HUD } from './ui/HUD';
import { PauseMenu } from './ui/PauseMenu';
import { SettingsPanel } from './ui/SettingsPanel';
import { FullMapOverlay } from './ui/FullMapOverlay';
import { InventoryPanel } from './ui/InventoryPanel';
import { LoadingScreen } from './ui/LoadingScreen';

const INITIAL_HUD: HudSnapshot = {
  mode: 'menu',
  pointerLocked: false,
  health: 100,
  maxHealth: 100,
  stamina: 100,
  maxStamina: 100,
  isSprinting: false,
  isCrouching: false,
  isSwimming: false,
  isUnderwater: false,
  isGrounded: true,
  surface: 'grass',
  locationId: 'enchanted_forest',
  locationName: 'The Enchanted Forest',
  discoveredCount: 0,
  totalLocations: WORLD_LOCATIONS.length,
  position: { x: 0, y: 2, z: 18 },
  headingDeg: 0,
  markers: [],
  toast: null,
  lootToast: null,
  lookPrompt: null,
  timeOfDay: 0.29,
  timeLabel: 'Morning',
  inventory: { wood: 8, stone: 4, fiber: 3, berries: 2 },
  buildMode: false,
  activeBuildPiece: 'wall',
  buildCount: 0,
  creatureCount: 10,
  webglError: null,
};

function isTouchPhoneOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
      Math.min(window.innerWidth, window.innerHeight) < 900)
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const inputRef = useRef<InputManager | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [bootProgress, setBootProgress] = useState(14);
  const [bootStage, setBootStage] = useState('Initializing engine...');
  const [isLoading, setIsLoading] = useState(true);
  const [minimapUrl, setMinimapUrl] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => {
    const mobile = isTouchPhoneOrTablet();
    return {
      ...DEFAULT_SETTINGS,
      // Optimized light profile for smooth FPS on Galaxy A05s / Snapdragon 680 + 4GB RAM
      graphics: mobile ? 'low' : 'high',
      showTouchControls: mobile,
    };
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth && isTouchPhoneOrTablet();
      setIsPortraitMobile(portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  // Attempt automatic landscape lock smoothly on load/first touch where browser allows
  useEffect(() => {
    if (!isTouchPhoneOrTablet()) return;
    const tryLandscape = () => {
      try {
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient?.lock) void orient.lock('landscape').catch(() => {});
      } catch {
        // Native APK already enforces sensorLandscape immediately at launch
      }
    };
    tryLandscape();
    window.addEventListener('touchend', tryLandscape, { once: true });
    return () => window.removeEventListener('touchend', tryLandscape);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    setBootProgress(28);
    setBootStage('Sculpting terrain & rivers...');

    // Defer heavy WebGL world creation by one frame so the branded LoadingScreen paints immediately
    const bootTimer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        setBootProgress(58);
        setBootStage('Spawning forest, castle & nests...');
        const game = new Game(container, (snapshot) => {
          setHud(snapshot);
        });
        gameRef.current = game;
        inputRef.current = game.inputManager;
        setMinimapUrl(game.minimapDataUrl);
        game.applySettings(settings);

        setBootProgress(92);
        setBootStage('Preparing shaders...');
        window.setTimeout(() => {
          if (cancelled) return;
          setBootProgress(100);
          setBootStage('Ready');
          window.setTimeout(() => {
            if (!cancelled) setIsLoading(false);
          }, 220);
        }, 180);
      } catch (err) {
        setWebglError(
          err instanceof Error ? err.message : 'Unable to initialize WebGL 3D renderer.'
        );
        setIsLoading(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(bootTimer);
      gameRef.current?.dispose();
      gameRef.current = null;
      inputRef.current = null;
    };
    // Intentionally initialize WebGL scene once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync overlay pause flag into Game engine whenever Map/Backpack/Settings opens or closes
  useEffect(() => {
    gameRef.current?.setUiOverlayOpen(mapOpen || inventoryOpen || settingsOpen);
  }, [mapOpen, inventoryOpen, settingsOpen]);

  // Global keyboard shortcuts (hotbar 1-6, map, backpack, rotate, gather, axe)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hud.mode !== 'playing') return;
      if (e.code === 'KeyM') {
        e.preventDefault();
        setInventoryOpen(false);
        setMapOpen((v) => !v);
      } else if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        setMapOpen(false);
        setInventoryOpen((v) => !v);
      } else if (e.code === 'Digit1' && !mapOpen && !inventoryOpen) {
        gameRef.current?.setBuildMode(false);
      } else if (
        ['Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code) &&
        !mapOpen &&
        !inventoryOpen
      ) {
        const idx = Number(e.code.replace('Digit', '')) - 2;
        if (BUILD_PIECES[idx]) {
          gameRef.current?.selectBuildPiece(BUILD_PIECES[idx].id);
        }
      } else if (e.code === 'KeyB' && !mapOpen && !inventoryOpen) {
        gameRef.current?.toggleBuildMode();
      } else if (e.code === 'KeyR' && !mapOpen && !inventoryOpen) {
        gameRef.current?.rotateBuildPiece();
      } else if (e.code === 'KeyQ' && !mapOpen && !inventoryOpen) {
        gameRef.current?.cycleBuildPiece();
      } else if (e.code === 'KeyE' && !mapOpen && !inventoryOpen) {
        gameRef.current?.performInteract();
      } else if (e.code === 'KeyF' && !mapOpen && !inventoryOpen) {
        gameRef.current?.performPrimaryAction();
      } else if (e.code === 'Escape' && (mapOpen || inventoryOpen)) {
        setMapOpen(false);
        setInventoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.mode, mapOpen, inventoryOpen]);

  const updateSettings = (partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      gameRef.current?.applySettings(partial);
      return next;
    });
  };

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#080c11] p-6 text-center text-[#ebe6dc]">
        <div className="max-w-md rounded-lg border border-white/15 bg-[#101720] p-8">
          <h1 className="font-display text-2xl tracking-[0.1em] text-[#e2b86f]">
            Eclipse – The Forgotten Wilds
          </h1>
          <p className="mt-3 text-sm text-[#ebe6dc]/75">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#080c11]">
      {/* Isolated edge-to-edge WebGL canvas host */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Branded Launch / Loading Screen using custom Eclipse emblem */}
      {isLoading && <LoadingScreen progress={bootProgress} stage={bootStage} />}

      {!isLoading && hud.mode === 'menu' && !settingsOpen && (
        <MainMenu
          settings={settings}
          onStart={() => gameRef.current?.startNewGame()}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMute={() => updateSettings({ muted: !settings.muted })}
        />
      )}

      {!isLoading && hud.mode === 'playing' && (
        <HUD
          hud={hud}
          mapUrl={minimapUrl}
          muted={settings.muted}
          showTouchControls={settings.showTouchControls}
          inputRef={inputRef}
          onPause={() => gameRef.current?.togglePause()}
          onToggleMute={() => updateSettings({ muted: !settings.muted })}
          onOpenMap={() => {
            setInventoryOpen(false);
            setMapOpen(true);
          }}
          onOpenInventory={() => {
            setMapOpen(false);
            setInventoryOpen(true);
          }}
          onSelectAxe={() => gameRef.current?.setBuildMode(false)}
          onSelectBuildPiece={(p) => gameRef.current?.selectBuildPiece(p)}
          onRotateBuild={() => gameRef.current?.rotateBuildPiece()}
          onPrimaryAction={() => gameRef.current?.performPrimaryAction()}
          onInteract={() => gameRef.current?.performInteract()}
        />
      )}

      {hud.mode === 'playing' && mapOpen && (
        <FullMapOverlay
          mapUrl={minimapUrl}
          playerX={hud.position.x}
          playerZ={hud.position.z}
          headingDeg={hud.headingDeg}
          locationName={hud.locationName}
          onClose={() => setMapOpen(false)}
        />
      )}

      {hud.mode === 'playing' && inventoryOpen && (
        <InventoryPanel
          inventory={hud.inventory}
          health={hud.health}
          maxHealth={hud.maxHealth}
          stamina={hud.stamina}
          maxStamina={hud.maxStamina}
          onConsume={(id) => gameRef.current?.consumeFoodItem(id)}
          onClose={() => setInventoryOpen(false)}
        />
      )}

      {hud.mode === 'paused' && !settingsOpen && (
        <PauseMenu
          locationName={hud.locationName}
          discoveredCount={hud.discoveredCount}
          totalLocations={hud.totalLocations}
          onResume={() => gameRef.current?.resumeGame()}
          onOpenSettings={() => setSettingsOpen(true)}
          onRespawn={() => gameRef.current?.respawnAtClearing()}
          onMainMenu={() => gameRef.current?.returnToMenu()}
        />
      )}

      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={updateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Landscape-only guard overlay for phones held vertically in browser */}
      {isPortraitMobile && (
        <div
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center p-8 text-center text-[#ebe6dc]"
          style={{ backgroundColor: 'rgba(6, 9, 14, 0.98)' }}
        >
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-[#c9a461]/45 text-[#e2b86f]">
            <RotateCw className="h-8 w-8" />
          </div>
          <h2 className="font-display text-2xl tracking-[0.12em] text-[#f5efe2]">
            Eclipse
          </h2>
          <p className="mt-3 max-w-xs text-sm text-[#ebe6dc]/80">
            Please rotate your device to landscape mode for the best experience.
          </p>
        </div>
      )}
    </div>
  );
}
