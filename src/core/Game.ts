import * as THREE from 'three';
import {
  BIOME_LABELS,
  BuildMaterial,
  BuildPieceType,
  DEFAULT_SETTINGS,
  EquippedTool,
  GameMode,
  GameSettings,
  HudSnapshot,
  ITEM_DEFS,
  ItemId,
  LandmarkMarker,
  LocationId,
  LootNotification,
  WATER_LEVEL,
  WORLD_LOCATIONS,
} from '../types/game';
import { createProceduralTextures, ProceduralTextureSet } from '../utils/textures';
import { SceneManager } from './SceneManager';
import { InputManager } from './InputManager';
import { AudioManager } from './AudioManager';
import { WorldManager } from '../world/WorldManager';
import { CreatureManager } from '../world/CreatureManager';
import { HarvestNodesManager } from '../world/HarvestNodesManager';
import { InventorySystem } from '../systems/InventorySystem';
import { BuildingSystem } from '../systems/BuildingSystem';
import { PlayerCamera } from '../player/PlayerCamera';
import { PlayerController } from '../player/PlayerController';
import { PlayerHands } from '../player/PlayerHands';
import { FogOfWar } from '../map/FogOfWar';
import { GraphicsManager } from '../graphics/GraphicsManager';
import type { GraphicsConfig, GraphicsPresetId } from '../graphics/types';
import { clamp } from '../utils/noise';

const _lookDir = new THREE.Vector3();

export class Game {
  public readonly sceneManager: SceneManager;
  public readonly inputManager: InputManager;
  public readonly audioManager: AudioManager;
  public readonly textures: ProceduralTextureSet;
  public readonly world: WorldManager;
  public readonly creatures: CreatureManager;
  public readonly harvestNodes: HarvestNodesManager;
  public readonly inventory: InventorySystem;
  public readonly building: BuildingSystem;
  public readonly playerCamera: PlayerCamera;
  public readonly player: PlayerController;
  public readonly hands: PlayerHands;
  public readonly minimapDataUrl: string;
  public readonly graphicsManager: GraphicsManager;
  public readonly fogOfWar: FogOfWar;

  private mode: GameMode = 'menu';
  private uiOverlayOpen = false;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private readonly discovered = new Set<LocationId>();
  private lastLocationId: LocationId = 'enchanted_forest';
  private toast: { title: string; subtitle: string; key: number; timer: number } | null = null;
  private toastKey = 0;
  private lootToast: (LootNotification & { timer: number }) | null = null;
  private lootToastKey = 0;
  private actionCooldown = 0;
  private fishCooldown = 0;
  private currentTimeOfDay = 0.29; // Always progresses automatically during gameplay
  private lastWeapon: 'axe' | 'sword' = 'axe';

  private rafId = 0;
  private softwareTimerId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private hudSyncAccum = 0;

  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;

    this.sceneManager = new SceneManager(container);
    this.graphicsManager = new GraphicsManager(this.sceneManager.isMobileDevice);
    this.fogOfWar = new FogOfWar();
    this.loadDiscoveries();
    this.textures = createProceduralTextures(this.sceneManager.getMaxAnisotropy());
    this.world = new WorldManager(this.textures, this.sceneManager.isMobileDevice);
    this.minimapDataUrl = this.world.minimapDataUrl;
    this.sceneManager.scene.add(this.world.group);
    this.sceneManager.applyGraphicsConfig(this.graphicsManager.config, this.graphicsManager.dynamicRes);
    this.world.applyGraphicsConfig(this.graphicsManager.config, this.sceneManager.isMobileDevice);

    this.inventory = new InventorySystem();
    this.building = new BuildingSystem(this.world.terrain, this.textures);
    this.sceneManager.scene.add(this.building.group);
    this.world.setDynamicWorldGeometry(
      this.building.placedPlatforms,
      this.building.placedColliders,
      this.building.placedBoxColliders
    );

    this.creatures = new CreatureManager(this.world.terrain);
    this.sceneManager.scene.add(this.creatures.group);

    this.harvestNodes = new HarvestNodesManager(this.world.terrain);
    this.sceneManager.scene.add(this.harvestNodes.group);

    this.audioManager = new AudioManager();
    this.playerCamera = new PlayerCamera();
    this.hands = new PlayerHands();
    this.sceneManager.camera.add(this.hands.group);
    this.sceneManager.scene.add(this.sceneManager.camera);
    this.hands.group.visible = false;

    this.player = new PlayerController(
      this.world,
      this.playerCamera,
      (surface, sprinting) => this.audioManager.playFootstep(surface, sprinting),
      (surface, impact) => this.audioManager.playLand(surface, impact)
    );

    this.inputManager = new InputManager(
      this.sceneManager.renderer.domElement,
      () => this.togglePause(),
      () => this.pushHudSnapshot(),
      () => this.audioManager.unlock(),
      () => this.performPrimaryAction()
    );

    // Apply initial realistic golden morning lighting
    this.sceneManager.applyTimeOfDay(this.currentTimeOfDay);

    // Warm up GPU shaders once on real hardware GPUs
    if (!this.sceneManager.isSoftwareGl) {
      this.sceneManager.renderer.compile(this.sceneManager.scene, this.sceneManager.camera);
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.sceneManager.resize(container.clientWidth, container.clientHeight);
    });
    this.resizeObserver.observe(container);

    // Handle context loss safely
    this.sceneManager.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.updateCameraShowcase(0);
    this.pushHudSnapshot();
    this.scheduleNextFrame();
  }

  public startNewGame(): void {
    this.audioManager.unlock();
    this.mode = 'playing';
    this.uiOverlayOpen = false;
    this.hands.group.visible = true;
    this.inputManager.setActive(true);
    this.inputManager.requestPointerLock();

    // Attempt landscape lock gracefully on mobile browsers
    if (this.sceneManager.isMobileDevice) {
      try {
        const docEl = document.documentElement as HTMLElement & {
          requestFullscreen?: () => Promise<void>;
        };
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient?.lock) {
          void orient.lock('landscape').catch(() => {});
        } else if (docEl.requestFullscreen && !document.fullscreenElement) {
          void docEl.requestFullscreen().catch(() => {});
        }
      } catch {
        // Safe fallback inside iframes / iOS Safari
      }
    }

    if (!this.discovered.has('enchanted_forest')) {
      this.discovered.add('enchanted_forest');
      this.triggerDiscoveryToast('The Enchanted Forest', 'Whispering Canopy Clearing');
    }
    this.pushHudSnapshot();
  }

  public resumeGame(): void {
    if (this.mode !== 'paused') return;
    this.audioManager.unlock();
    this.mode = 'playing';
    this.hands.group.visible = true;
    this.inputManager.setActive(!this.uiOverlayOpen);
    if (!this.uiOverlayOpen) {
      this.inputManager.requestPointerLock();
    }
    this.pushHudSnapshot();
  }

  public setUiOverlayOpen(open: boolean): void {
    this.uiOverlayOpen = open;
    if (this.mode === 'playing') {
      this.inputManager.setActive(!open);
      if (!open) {
        this.inputManager.requestPointerLock();
      }
      this.pushHudSnapshot();
    }
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.inputManager.setActive(false);
      this.pushHudSnapshot();
    } else if (this.mode === 'paused') {
      this.resumeGame();
    }
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    this.uiOverlayOpen = false;
    this.hands.group.visible = false;
    this.building.setActive(false);
    this.hands.setBuildMode(false);
    this.inputManager.setActive(false);
    this.pushHudSnapshot();
  }

  public respawnAtClearing(): void {
    this.player.respawn();
    if (this.mode === 'paused') {
      this.resumeGame();
    } else {
      this.pushHudSnapshot();
    }
  }

  public applyGraphicsConfig(cfg: GraphicsConfig): void {
    this.graphicsManager.updateManual(cfg);
    this.sceneManager.applyGraphicsConfig(this.graphicsManager.config, this.graphicsManager.dynamicRes);
    this.world.applyGraphicsConfig(this.graphicsManager.config, this.sceneManager.isMobileDevice);
    this.pushHudSnapshot();
  }

  public selectGraphicsPreset(preset: GraphicsPresetId): GraphicsConfig {
    const next = this.graphicsManager.selectPreset(preset);
    this.sceneManager.applyGraphicsConfig(next, this.graphicsManager.dynamicRes);
    this.world.applyGraphicsConfig(next, this.sceneManager.isMobileDevice);
    this.pushHudSnapshot();
    return next;
  }

  public restoreGraphicsDefaults(): GraphicsConfig {
    const next = this.graphicsManager.restoreDefaults();
    this.sceneManager.applyGraphicsConfig(next, this.graphicsManager.dynamicRes);
    this.world.applyGraphicsConfig(next, this.sceneManager.isMobileDevice);
    this.pushHudSnapshot();
    return next;
  }

  public getFogOverlayUrl(): string {
    return this.fogOfWar.getOverlayDataUrl();
  }

  public getExploredPercent(): number {
    return this.fogOfWar.getExploredPercent();
  }

  private loadDiscoveries(): void {
    try {
      const raw = localStorage.getItem('eclipse_discoveries_v1');
      if (!raw) return;
      const arr = JSON.parse(raw) as LocationId[];
      if (Array.isArray(arr)) {
        for (const id of arr) this.discovered.add(id);
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveDiscoveries(): void {
    try {
      localStorage.setItem('eclipse_discoveries_v1', JSON.stringify(Array.from(this.discovered)));
    } catch {
      // ignore storage errors
    }
  }

  public applySettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    if (partial.graphics !== undefined) {
      this.sceneManager.applyGraphicsQuality(partial.graphics);
    }
    if (partial.sensitivity !== undefined) {
      this.inputManager.sensitivity = partial.sensitivity;
    }
    if (partial.invertY !== undefined) {
      this.inputManager.invertY = partial.invertY;
    }
    if (partial.muted !== undefined) {
      this.audioManager.setMuted(partial.muted);
    }
    if (partial.volume !== undefined) {
      this.audioManager.setVolume(partial.volume);
    }
  }

  private pushLootToast(itemId: ItemId, amount: number): void {
    this.lootToastKey += 1;
    this.lootToast = { id: this.lootToastKey, itemId, amount, timer: 2.3 };
  }

  private triggerDiscoveryToast(title: string, subtitle: string): void {
    this.toastKey += 1;
    this.toast = { title, subtitle, key: this.toastKey, timer: 4.2 };
    this.audioManager.playDiscoveryChime();
  }

  private isNearFishingWater(): boolean {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const py = this.player.position.y;
    if (py > WATER_LEVEL + 2.8) return false;
    // Check player standing at shoreline or on wooden pier
    const groundHere = this.world.terrain.getHeightAt(px, pz);
    if (groundHere < WATER_LEVEL - 0.1) return true;
    // Sample small ring around player in case standing on bank edge
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (this.world.terrain.getHeightAt(px + Math.cos(a) * 4.5, pz + Math.sin(a) * 4.5) < WATER_LEVEL - 0.35) {
        return true;
      }
    }
    return false;
  }

  public performPrimaryAction(): void {
    if (this.mode !== 'playing' || this.uiOverlayOpen) return;
    this.audioManager.unlock();

    if (this.building.active) {
      const res = this.building.place(this.inventory);
      if (res.ok) {
        if (res.demolished) {
          this.audioManager.playDemolish();
        } else {
          this.audioManager.playBuildPlace();
        }
        this.world.setDynamicWorldGeometry(
          this.building.placedPlatforms,
          this.building.placedColliders,
          this.building.placedBoxColliders
        );
      }
      this.pushHudSnapshot();
      return;
    }

    if (this.actionCooldown > 0) return;
    const isSword = this.hands.getEquippedTool() === 'sword';
    this.actionCooldown = isSword ? 0.25 : 0.34;
    this.hands.triggerSwing();
    this.sceneManager.camera.getWorldDirection(_lookDir);

    // 1. Combat hit check against creatures (Steel Longsword hits harder & slightly farther!)
    const hit = this.creatures.tryHitCreature(
      this.player.position,
      _lookDir,
      isSword ? 38 : 24,
      isSword ? 4.8 : 4.3
    );
    if (hit) {
      this.audioManager.playCreatureHit();
      if (hit.killed) {
        for (const drop of hit.drops) {
          this.inventory.add(drop.id, drop.amount);
        }
        if (hit.drops[0]) {
          this.pushLootToast(hit.drops[0].id, hit.drops[0].amount);
        }
        this.triggerDiscoveryToast(`${hit.name} Defeated`, 'Loot added to backpack');
      }
      this.pushHudSnapshot();
      return;
    }

    // 2. Chop nearby tree trunk with the Forged Axe (or lighter strike with sword)
    if (!isSword) {
      const tree = this.world.findNearestTree(this.player.position, _lookDir, 4.6);
      if (tree) {
        this.audioManager.playAxeChop();
        this.inventory.add('wood', 2);
        if (Math.random() < 0.35) {
          this.inventory.add('fiber', 1);
        }
        this.pushLootToast('wood', 2);
        this.pushHudSnapshot();
        return;
      }
    }

    // 3. Fallback: collect harvest node directly in crosshair
    const node = this.harvestNodes.getNearestPrompt(this.player.position, _lookDir);
    if (node) {
      const collected = this.harvestNodes.collect(node);
      this.inventory.add(collected.itemId, collected.amount);
      this.audioManager.playPickup();
      this.pushLootToast(collected.itemId, collected.amount);
      this.pushHudSnapshot();
      return;
    }

    // Play distinct weapon audio feedback
    if (isSword) this.audioManager.playSwordSlash();
    else this.audioManager.playAxeChop();
  }

  public performInteract(): void {
    if (this.mode !== 'playing' || this.uiOverlayOpen) return;
    this.audioManager.unlock();
    this.sceneManager.camera.getWorldDirection(_lookDir);

    // 1. Collect herbs, berries, stones, crystals, dragon embers
    const node = this.harvestNodes.getNearestPrompt(this.player.position, _lookDir);
    if (node) {
      const collected = this.harvestNodes.collect(node);
      this.inventory.add(collected.itemId, collected.amount);
      this.audioManager.playPickup();
      this.pushLootToast(collected.itemId, collected.amount);
      this.pushHudSnapshot();
      return;
    }

    // 2. Catch fish when near Crystal Lake, Emerald River, or Swamp shoreline
    if (this.isNearFishingWater() && this.fishCooldown <= 0) {
      this.fishCooldown = 1.6;
      this.hands.triggerSwing();
      this.inventory.add('fish', 1);
      this.audioManager.playFishSplash();
      this.pushLootToast('fish', 1);
      this.pushHudSnapshot();
    }
  }

  public equipTool(tool: EquippedTool): void {
    if (this.mode !== 'playing') return;
    if (tool === 'axe' || tool === 'sword') {
      this.lastWeapon = tool;
      this.building.setActive(false);
      this.hands.setEquippedTool(tool);
    } else {
      this.building.setActive(true);
      this.hands.setEquippedTool('build');
    }
    this.pushHudSnapshot();
  }

  public toggleBuildMode(): void {
    if (this.mode !== 'playing') return;
    this.setBuildMode(!this.building.active);
  }

  public setBuildMode(active: boolean): void {
    this.building.setActive(active);
    this.hands.setEquippedTool(active ? 'build' : this.lastWeapon);
    this.pushHudSnapshot();
  }

  public selectBuildPiece(piece: BuildPieceType): void {
    this.building.setPiece(piece);
    if (!this.building.active && this.mode === 'playing') {
      this.setBuildMode(true);
    } else {
      this.pushHudSnapshot();
    }
  }

  public toggleBuildMaterial(): BuildMaterial {
    const next = this.building.toggleMaterial();
    this.pushHudSnapshot();
    return next;
  }

  public toggleDemolishMode(): void {
    if (!this.building.active) {
      this.setBuildMode(true);
    }
    this.building.setDemolishMode(!this.building.demolishMode);
    this.pushHudSnapshot();
  }

  public cycleBuildPiece(): void {
    if (this.mode !== 'playing') return;
    this.building.cyclePiece();
    if (!this.building.active) {
      this.setBuildMode(true);
    } else {
      this.pushHudSnapshot();
    }
  }

  public rotateBuildPiece(): void {
    if (!this.building.active) return;
    this.building.rotate();
    this.pushHudSnapshot();
  }

  public consumeFoodItem(itemId: ItemId): void {
    const res = this.inventory.consumeFood(itemId);
    if (!res) return;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + res.heal);
    this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + res.stamina);
    this.audioManager.playPickup();
    this.pushHudSnapshot();
  }

  private updateCameraShowcase(elapsed: number): void {
    const angle = 0.42 + Math.sin(elapsed * 0.085) * 0.58;
    const radius = 34;
    const cx = 6;
    const cz = -4;
    const camX = cx + Math.sin(angle) * radius;
    const camZ = cz + Math.cos(angle) * radius + 16;
    const camY = Math.max(this.world.getGroundHeightAt(camX, camZ, 20).height + 8.5, 13.5);
    this.sceneManager.camera.position.set(camX, camY, camZ);
    this.sceneManager.camera.lookAt(8, 5.5, -24);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.sceneManager.isSoftwareGl) {
      const gl = this.sceneManager.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.softwareTimerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.softwareTimerId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.softwareTimerId = window.setTimeout(poll, 5);
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = clamp((now - this.lastFrameTime) / 1000, 0.001, 0.05);
    this.lastFrameTime = now;
    this.elapsed += dt;

    this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    this.fishCooldown = Math.max(0, this.fishCooldown - dt);

    const activePlay = this.mode === 'playing' && !this.uiOverlayOpen;

    if (activePlay) {
      this.player.update(dt, this.inputManager);
      const strafe = this.inputManager.getMoveAxes().x;
      this.playerCamera.update(
        dt,
        this.sceneManager.camera,
        this.player.position,
        this.player.horizontalSpeed,
        strafe,
        this.player.isGrounded,
        this.player.isSprinting,
        this.player.isCrouching,
        this.player.isSwimming,
        this.elapsed
      );
      this.hands.update(
        dt,
        this.elapsed,
        this.playerCamera.yaw,
        this.playerCamera.pitch,
        this.player.horizontalSpeed,
        this.player.isGrounded,
        this.player.isSprinting,
        this.player.isSwimming
      );

      this.sceneManager.camera.getWorldDirection(_lookDir);
      this.building.update(this.elapsed, this.player.position, _lookDir, this.inventory);

      // Location discovery + persistent Fog of War reveal
      this.fogOfWar.reveal(this.player.position.x, this.player.position.z, 76);
      const loc = this.world.getLocationAt(this.player.position.x, this.player.position.z);
      if (loc.id !== this.lastLocationId) {
        this.lastLocationId = loc.id;
        if (!this.discovered.has(loc.id)) {
          this.discovered.add(loc.id);
          this.saveDiscoveries();
          this.triggerDiscoveryToast(loc.name, loc.subtitle);
        }
      }

      // Ambience spatial mixing
      const distLake = Math.hypot(this.player.position.x - 52, this.player.position.z - 12);
      const lakeProx = clamp(1 - (distLake - 22) / 36, 0, 1);
      this.audioManager.updateAmbience(dt, this.elapsed, loc.id, lakeProx, this.player.position.y);

      // Automatic continuous day/night progression (~7.5 minutes per full day cycle)
      this.currentTimeOfDay = (this.currentTimeOfDay + dt * 0.0022) % 1;
      this.sceneManager.applyTimeOfDay(this.currentTimeOfDay);
    } else if (this.mode === 'menu') {
      this.updateCameraShowcase(this.elapsed);
    } else {
      // Still animate flames in building system
      this.sceneManager.camera.getWorldDirection(_lookDir);
      this.building.update(this.elapsed, this.player.position, _lookDir, this.inventory);
    }

    this.creatures.update(
      dt,
      this.player.position,
      activePlay,
      this.sceneManager.nightFactor,
      (dmg) => {
        this.player.health = Math.max(0, this.player.health - dmg);
        this.audioManager.playPlayerHit();
        if (this.player.health <= 0) {
          this.player.respawn();
          this.triggerDiscoveryToast('Awakened at Clearing', 'Your journey continues');
        }
      }
    );
    this.harvestNodes.update(dt, this.player.position);

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) {
        this.toast = null;
      }
    }
    if (this.lootToast) {
      this.lootToast.timer -= dt;
      if (this.lootToast.timer <= 0) {
        this.lootToast = null;
      }
    }

    const focusPos = this.mode === 'menu' ? this.sceneManager.camera.position : this.player.position;
    const activeBiome = this.world.getBiomeAt(focusPos.x, focusPos.z);

    // Live FPS tracking & adaptive auto-graphics step-down / step-up
    if (this.graphicsManager.tick(dt)) {
      this.sceneManager.applyGraphicsConfig(this.graphicsManager.config, this.graphicsManager.dynamicRes);
      this.world.applyGraphicsConfig(this.graphicsManager.config, this.sceneManager.isMobileDevice);
    }

    this.sceneManager.update(this.elapsed, focusPos, activePlay && this.player.isUnderwater);
    this.world.update(
      this.elapsed,
      this.sceneManager.sunDirection,
      this.sceneManager.sunColor,
      this.sceneManager.skyHorizonColor,
      this.sceneManager.fog.color,
      this.sceneManager.fog.density,
      this.sceneManager.nightFactor,
      this.sceneManager.duskFactor,
      focusPos,
      activeBiome
    );

    this.sceneManager.render();

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.08) {
      this.hudSyncAccum = 0;
      this.pushHudSnapshot();
    }

    this.scheduleNextFrame();
  }

  private pushHudSnapshot(): void {
    if (!this.player || !this.playerCamera || !this.inputManager || !this.building || !this.creatures || !this.harvestNodes) {
      return;
    }
    const loc = this.world.getLocationAt(this.player.position.x, this.player.position.z);
    const rawHeading = ((-this.playerCamera.yaw * 180) / Math.PI) % 360;
    const headingDeg = (rawHeading + 360) % 360;

    const markers: LandmarkMarker[] = WORLD_LOCATIONS.map((wl) => {
      const dx = wl.x - this.player.position.x;
      const dz = wl.z - this.player.position.z;
      const dist = Math.hypot(dx, dz);
      const targetHeading = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      let rel = targetHeading - headingDeg;
      if (rel > 180) rel -= 360;
      if (rel < -180) rel += 360;
      return {
        id: wl.id,
        label: wl.name.replace(/^The /, ''),
        bearingDeg: rel,
        distance: Math.round(dist),
        kind: wl.kind,
      };
    });

    this.sceneManager.camera.getWorldDirection(_lookDir);
    let lookPrompt: string | null = null;
    if (this.mode === 'playing' && !this.uiOverlayOpen) {
      const crPrompt = this.creatures.getLookPrompt(this.player.position, _lookDir);
      const node = this.harvestNodes.getNearestPrompt(this.player.position, _lookDir);
      if (crPrompt) {
        lookPrompt = crPrompt;
      } else if (node) {
        lookPrompt = `[E] Gather ${ITEM_DEFS[node.itemId].name}`;
      } else if (this.isNearFishingWater()) {
        lookPrompt = '[E] Catch Lake Fish';
      } else {
        const tree = this.world.findNearestTree(this.player.position, _lookDir, 4.6);
        if (tree) {
          lookPrompt = '[F / Click] Chop Tree (+Wood)';
        } else {
          lookPrompt = this.world.getLookPrompt(this.sceneManager.camera.position, _lookDir);
        }
      }
    }

    this.onHudUpdate({
      mode: this.mode,
      pointerLocked: this.inputManager.pointerLocked,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      isSprinting: this.player.isSprinting,
      isCrouching: this.player.isCrouching,
      isSwimming: this.player.isSwimming,
      isUnderwater: this.player.isUnderwater,
      isGrounded: this.player.isGrounded,
      surface: this.player.currentSurface,
      biome: this.world.getBiomeAt(this.player.position.x, this.player.position.z),
      biomeName: BIOME_LABELS[this.world.getBiomeAt(this.player.position.x, this.player.position.z)],
      locationId: loc.id,
      locationName: loc.name,
      discoveredIds: Array.from(this.discovered),
      discoveredCount: this.discovered.size,
      totalLocations: WORLD_LOCATIONS.length,
      position: {
        x: Math.round(this.player.position.x),
        y: Math.round(this.player.position.y),
        z: Math.round(this.player.position.z),
      },
      headingDeg,
      markers,
      toast: this.toast ? { title: this.toast.title, subtitle: this.toast.subtitle, key: this.toast.key } : null,
      lootToast: this.lootToast
        ? { id: this.lootToast.id, itemId: this.lootToast.itemId, amount: this.lootToast.amount }
        : null,
      lookPrompt,
      timeOfDay: this.sceneManager.timeOfDay,
      timeLabel: this.sceneManager.timeLabel,
      inventory: this.inventory.snapshot(),
      equippedTool: this.hands.getEquippedTool(),
      buildMode: this.building.active,
      activeBuildPiece: this.building.activePiece,
      buildMaterial: this.building.activeMaterial,
      buildRotationDeg: this.building.rotationDeg,
      demolishMode: this.building.demolishMode,
      buildCount: this.building.builtCount,
      creatureCount: this.creatures.getAliveCount(),
      graphicsStatus: this.graphicsManager.getStatus(),
      webglError: null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.softwareTimerId);
    this.resizeObserver.disconnect();
    this.inputManager.dispose();
    this.audioManager.dispose();
    this.hands.dispose();
    this.building.dispose();
    this.creatures.dispose();
    this.harvestNodes.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.sceneManager.dispose();
  }
}
