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
import { createDefaultAutoConfig } from './graphics/QualityPresets';
import type { GraphicsConfig, GraphicsPresetId } from './graphics/types';
import { MainMenu } from './ui/MainMenu';
import { HUD } from './ui/HUD';
import { PauseMenu } from './ui/PauseMenu';
import { SettingsPanel } from './ui/SettingsPanel';
import { FullMapOverlay } from './ui/FullMapOverlay';
import { InventoryPanel } from './ui/InventoryPanel';
import { LoadingScreen } from './ui/LoadingScreen';

function isTouchPhoneOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
      Math.min(window.innerWidth, window.innerHeight) < 900)
  );
}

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
  biome: 'forest',
  biomeName: 'Enchanted Forest',
  locationId: 'enchanted_forest',
  locationName: 'The Enchanted Forest',
  discoveredIds: ['enchanted_forest'],
  discoveredCount: 1,
  totalLocations: WORLD_LOCATIONS.length,
  position: { x: 0, y: 2, z: 18 },
  headingDeg: 0,
  markers: [],
  toast: null,
  lootToast: null,
  lookPrompt: null,
  timeOfDay: 0.29,
  timeLabel: 'Morning',
  inventory: { wood: 14, stone: 8, fiber: 4, berries: 2 },
  equippedTool: 'axe',
  buildMode: false,
  activeBuildPiece: 'wall',
  buildMaterial: 'wood',
  buildRotationDeg: 0,
  demolishMode: false,
  buildCount: 0,
  creatureCount: 30,
  graphicsStatus: {
    fps: 60,
    avgFrameMs: 16.6,
    activePreset: 'low',
    effectiveResolutionScale: 0.8,
    mode: 'auto',
    gpuName: 'Detecting...',
  },
  webglError: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const inputRef = useRef<InputManager | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [bootProgress, setBootProgress] = useState(14);
  const [bootStage, setBootStage] = useState('Detecting GPU...');
  const [isLoading, setIsLoading] = useState(true);
  const [minimapUrl, setMinimapUrl] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => {
    const mobile = isTouchPhoneOrTablet();
    return {
      ...DEFAULT_SETTINGS,
      graphics: mobile ? 'low' : 'high',
      showTouchControls: mobile,
    };
  });
  const [graphicsConfig, setGraphicsConfig] = useState<GraphicsConfig>(() =>
    createDefaultAutoConfig(isTouchPhoneOrTablet())
  );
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

  useEffect(() => {
    if (!isTouchPhoneOrTablet()) return;
    const tryLandscape = () => {
      try {
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient?.lock) void orient.lock('landscape').catch(() => {});
      } catch {
        // Native APK enforces sensorLandscape immediately at launch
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
    setBootStage('Streaming 6-biome world...');

    const bootTimer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        setBootProgress(58);
        setBootStage('Sculpting landmarks & ecology...');
        const game = new Game(container, (snapshot) => {
          setHud(snapshot);
        });
        gameRef.current = game;
        inputRef.current = game.inputManager;
        setMinimapUrl(game.minimapDataUrl);
        setGraphicsConfig({ ...game.graphicsManager.config });
        game.applySettings({
          sensitivity: settings.sensitivity,
          invertY: settings.invertY,
          muted: settings.muted,
          volume: settings.volume,
        });

        setBootProgress(92);
        setBootStage('Baking atlas & shaders...');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    gameRef.current?.setUiOverlayOpen(mapOpen || inventoryOpen || settingsOpen);
  }, [mapOpen, inventoryOpen, settingsOpen]);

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
        gameRef.current?.equipTool('axe');
      } else if (e.code === 'Digit2' && !mapOpen && !inventoryOpen) {
        gameRef.current?.equipTool('sword');
      } else if (
        ['Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'].includes(e.code) &&
        !mapOpen &&
        !inventoryOpen
      ) {
        const idx = Number(e.code.replace('Digit', '')) - 3;
        if (BUILD_PIECES[idx]) {
          gameRef.current?.selectBuildPiece(BUILD_PIECES[idx].id);
        }
      } else if (e.code === 'KeyB' && !mapOpen && !inventoryOpen) {
        gameRef.current?.toggleBuildMode();
      } else if (e.code === 'KeyR' && !mapOpen && !inventoryOpen) {
        gameRef.current?.rotateBuildPiece();
      } else if (e.code === 'KeyG' && !mapOpen && !inventoryOpen) {
        gameRef.current?.toggleBuildMaterial();
      } else if (e.code === 'KeyX' && !mapOpen && !inventoryOpen) {
        gameRef.current?.toggleDemolishMode();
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

  const applyGraphics = (next: GraphicsConfig) => {
    setGraphicsConfig(next);
    gameRef.current?.applyGraphicsConfig(next);
  };

  const selectPreset = (preset: GraphicsPresetId) => {
    const next = gameRef.current?.selectGraphicsPreset(preset);
    if (next) setGraphicsConfig(next);
  };

  const restoreDefaults = () => {
    const next = gameRef.current?.restoreGraphicsDefaults();
    if (next) setGraphicsConfig(next);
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
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {isLoading && <LoadingScreen progress={bootProgress} stage={bootStage} />}

      {!isLoading && hud.mode === 'menu' && !settingsOpen && (
        <MainMenu
          settings={settings}
          graphicsConfig={graphicsConfig}
          graphicsStatus={hud.graphicsStatus}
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
          onEquipTool={(tool) => gameRef.current?.equipTool(tool)}
          onSelectBuildPiece={(p) => gameRef.current?.selectBuildPiece(p)}
          onToggleBuildMaterial={() => gameRef.current?.toggleBuildMaterial()}
          onRotateBuild={() => gameRef.current?.rotateBuildPiece()}
          onToggleDemolish={() => gameRef.current?.toggleDemolishMode()}
          onPrimaryAction={() => gameRef.current?.performPrimaryAction()}
          onInteract={() => gameRef.current?.performInteract()}
        />
      )}

      {hud.mode === 'playing' && mapOpen && (
        <FullMapOverlay
          mapUrl={minimapUrl}
          fogUrl={gameRef.current?.getFogOverlayUrl() ?? ''}
          exploredPct={gameRef.current?.getExploredPercent() ?? 10}
          discoveredIds={hud.discoveredIds}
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
          graphicsConfig={graphicsConfig}
          graphicsStatus={hud.graphicsStatus}
          onChangeSettings={updateSettings}
          onApplyGraphics={applyGraphics}
          onSelectPreset={selectPreset}
          onRestoreDefaults={restoreDefaults}
          onClose={() => setSettingsOpen(false)}
        />
      )}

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
