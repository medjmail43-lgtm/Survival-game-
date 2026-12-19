import * as THREE from 'three';
import {
  BUILD_PIECES,
  BoxCollider,
  BuildMaterial,
  BuildPieceType,
  CircleCollider,
  ItemId,
  WalkablePlatform,
} from '../types/game';
import type { TerrainManager } from '../world/TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';
import type { InventorySystem } from './InventorySystem';

interface PlacedStructure {
  id: number;
  piece: BuildPieceType;
  material: BuildMaterial;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  rotY: number;
  cost: Partial<Record<ItemId, number>>;
  boxColliders: BoxCollider[];
  circleColliders: CircleCollider[];
  platforms: WalkablePlatform[];
  flameIndices: number[];
}

/**
 * Upgraded Fortnite / ARK / Minecraft-inspired modular building system:
 * - Wood & Stone materials with distinct textures and costs
 * - 10 piece types & sizes (Wall, Half Wall, Doorway, Window, Floor, Half Floor, Ramp, Roof, Campfire, Torch)
 * - 45-degree rotation steps (8 directions)
 * - Smart edge snapping to nearby placed pieces
 * - Demolish mode with 50% resource refund
 * - Solid oriented BoxColliders (doorways remain walkable!) and sloped walkable ramps
 */
export class BuildingSystem {
  public readonly group = new THREE.Group();
  public active = false;
  public activePiece: BuildPieceType = 'wall';
  public activeMaterial: BuildMaterial = 'wood';
  public rotationStep = 0; // 0..7 -> 45 deg steps
  public demolishMode = false;
  public builtCount = 0;

  public readonly placedPlatforms: WalkablePlatform[] = [];
  public readonly placedColliders: CircleCollider[] = [];
  public readonly placedBoxColliders: BoxCollider[] = [];

  private readonly placed: PlacedStructure[] = [];
  private nextId = 1;
  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly trimWoodMat: THREE.MeshStandardMaterial;
  private readonly previewMat: THREE.MeshStandardMaterial;
  private readonly previewGroup = new THREE.Group();
  private readonly flames: Array<{ light: THREE.PointLight; base: number; phase: number; active: boolean }> = [];
  private readonly terrain: TerrainManager;
  private validPlacement = false;
  private previewPos = new THREE.Vector3();
  private targetedForDemolish: PlacedStructure | null = null;
  private readonly demolishRing: THREE.Mesh;

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet) {
    this.terrain = terrain;

    this.woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodPlank.map,
      normalMap: textures.woodPlank.normalMap,
      roughnessMap: textures.woodPlank.roughnessMap,
      roughness: 0.85,
      color: '#a9855e',
    });

    this.trimWoodMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      roughness: 0.9,
      color: '#5a3e28',
    });

    this.stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneMoss.map,
      normalMap: textures.stoneMoss.normalMap,
      roughnessMap: textures.stoneMoss.roughnessMap,
      roughness: 0.9,
      color: '#9b9890',
    });

    this.previewMat = new THREE.MeshStandardMaterial({
      color: '#4de38f',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    // Subtle red marker ring shown when demolishing a targeted piece
    this.demolishRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.08, 8, 20),
      new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0.85 })
    );
    this.demolishRing.rotation.x = Math.PI * 0.5;
    this.demolishRing.visible = false;

    this.group.add(this.previewGroup, this.demolishRing);
    this.rebuildPreview();
    this.previewGroup.visible = false;
  }

  public get rotationDeg(): number {
    return this.rotationStep * 45;
  }

  public getActiveCost(piece: BuildPieceType = this.activePiece, mat: BuildMaterial = this.activeMaterial): Partial<Record<ItemId, number>> {
    const def = BUILD_PIECES.find((p) => p.id === piece)!;
    if (def.supportsMaterial && mat === 'stone' && def.stoneCost) {
      return def.stoneCost;
    }
    return def.cost;
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.demolishMode = false;
      this.demolishRing.visible = false;
    }
    this.previewGroup.visible = active && !this.demolishMode;
  }

  public setPiece(piece: BuildPieceType): void {
    this.activePiece = piece;
    this.demolishMode = false;
    this.demolishRing.visible = false;
    this.rebuildPreview();
    this.previewGroup.visible = this.active;
  }

  public setMaterial(mat: BuildMaterial): void {
    this.activeMaterial = mat;
    this.rebuildPreview();
  }

  public toggleMaterial(): BuildMaterial {
    this.activeMaterial = this.activeMaterial === 'wood' ? 'stone' : 'wood';
    this.rebuildPreview();
    return this.activeMaterial;
  }

  public setDemolishMode(enabled: boolean): void {
    this.demolishMode = enabled;
    this.previewGroup.visible = this.active && !enabled;
    if (!enabled) this.demolishRing.visible = false;
  }

  public cyclePiece(): BuildPieceType {
    const idx = BUILD_PIECES.findIndex((p) => p.id === this.activePiece);
    const next = BUILD_PIECES[(idx + 1) % BUILD_PIECES.length].id;
    this.setPiece(next);
    return next;
  }

  public rotate(): void {
    this.rotationStep = (this.rotationStep + 1) % 8; // 45-degree precision steps!
  }

  private getMaterial(matType: BuildMaterial, preview: boolean): THREE.Material {
    if (preview) return this.previewMat;
    return matType === 'stone' ? this.stoneMat : this.woodMat;
  }

  private createPieceMesh(piece: BuildPieceType, matType: BuildMaterial, preview: boolean): { group: THREE.Group; flameIndices: number[] } {
    const g = new THREE.Group();
    const mat = this.getMaterial(matType, preview);
    const trim = preview ? this.previewMat : matType === 'stone' ? this.stoneMat : this.trimWoodMat;
    const flameIndices: number[] = [];

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = mat) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = !preview;
      mesh.receiveShadow = !preview;
      g.add(mesh);
      return mesh;
    };

    if (piece === 'wall') {
      addBox(3.6, 2.8, 0.3, 0, 1.4, 0, mat);
      addBox(0.32, 2.95, 0.38, -1.7, 1.45, 0, trim);
      addBox(0.32, 2.95, 0.38, 1.7, 1.45, 0, trim);
      addBox(3.7, 0.18, 0.36, 0, 2.84, 0, trim);
    } else if (piece === 'half_wall') {
      addBox(3.6, 1.4, 0.3, 0, 0.7, 0, mat);
      addBox(0.3, 1.5, 0.36, -1.7, 0.75, 0, trim);
      addBox(0.3, 1.5, 0.36, 1.7, 0.75, 0, trim);
      addBox(3.7, 0.16, 0.38, 0, 1.46, 0, trim);
    } else if (piece === 'door_wall') {
      // Wide open doorway (1.5m clear width x 2.2m height!) so player walks right through
      addBox(1.05, 2.8, 0.3, -1.275, 1.4, 0, mat);
      addBox(1.05, 2.8, 0.3, 1.275, 1.4, 0, mat);
      addBox(1.52, 0.62, 0.32, 0, 2.49, 0, mat);
      addBox(0.24, 2.95, 0.38, -1.7, 1.45, 0, trim);
      addBox(0.24, 2.95, 0.38, 1.7, 1.45, 0, trim);
      // Door jamb trim
      addBox(0.14, 2.24, 0.36, -0.78, 1.12, 0, trim);
      addBox(0.14, 2.24, 0.36, 0.78, 1.12, 0, trim);
      addBox(1.74, 0.14, 0.36, 0, 2.22, 0, trim);
    } else if (piece === 'window_wall') {
      // Bottom sill, top lintel, and two flanking piers leaving crisp window opening
      addBox(3.6, 1.05, 0.3, 0, 0.525, 0, mat);
      addBox(3.6, 0.7, 0.3, 0, 2.45, 0, mat);
      addBox(1.05, 1.05, 0.3, -1.275, 1.575, 0, mat);
      addBox(1.05, 1.05, 0.3, 1.275, 1.575, 0, mat);
      addBox(0.26, 2.95, 0.38, -1.7, 1.45, 0, trim);
      addBox(0.26, 2.95, 0.38, 1.7, 1.45, 0, trim);
      // Window frame cross mullion
      addBox(1.62, 0.12, 0.38, 0, 1.06, 0, trim);
      addBox(0.08, 1.05, 0.1, 0, 1.575, 0, trim);
    } else if (piece === 'floor') {
      addBox(3.6, 0.22, 3.6, 0, 0.11, 0, mat);
      addBox(3.66, 0.1, 0.18, 0, 0.16, -1.74, trim);
      addBox(3.66, 0.1, 0.18, 0, 0.16, 1.74, trim);
    } else if (piece === 'half_floor') {
      addBox(3.6, 0.22, 1.8, 0, 0.11, 0, mat);
      addBox(3.66, 0.1, 0.16, 0, 0.16, -0.84, trim);
      addBox(3.66, 0.1, 0.16, 0, 0.16, 0.84, trim);
    } else if (piece === 'ramp') {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 4.4), mat);
      ramp.position.set(0, 1.22, 0);
      ramp.rotation.x = -0.58;
      ramp.castShadow = !preview;
      ramp.receiveShadow = !preview;
      g.add(ramp);
      // Side stringer rails for architectural realism
      for (const sx of [-1.62, 1.62]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 4.4), trim);
        rail.position.set(sx, 1.24, 0);
        rail.rotation.x = -0.58;
        g.add(rail);
      }
    } else if (piece === 'roof') {
      // Pitched protective gable roof canopy supported by sturdy beams
      const slopeL = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 2.35), mat);
      slopeL.position.set(0, 3.35, -0.95);
      slopeL.rotation.x = 0.56;
      slopeL.castShadow = !preview;
      slopeL.receiveShadow = !preview;
      const slopeR = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 2.35), mat);
      slopeR.position.set(0, 3.35, 0.95);
      slopeR.rotation.x = -0.56;
      slopeR.castShadow = !preview;
      slopeR.receiveShadow = !preview;
      const ridge = addBox(3.98, 0.22, 0.24, 0, 4.02, 0, trim);
      void ridge;
      g.add(slopeL, slopeR);
      // Subtle corner eaves overhang stays open underneath for walking inside!
    } else if (piece === 'campfire') {
      const ringGeo = new THREE.DodecahedronGeometry(0.24, 0);
      const sm = preview ? this.previewMat : this.stoneMat;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = new THREE.Mesh(ringGeo, sm);
        r.position.set(Math.cos(a) * 0.65, 0.14, Math.sin(a) * 0.65);
        g.add(r);
      }
      const logGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.9, 6);
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(logGeo, preview ? this.previewMat : this.woodMat);
        l.position.set(0, 0.26, 0);
        l.rotation.set(0.95, (i * Math.PI * 2) / 3, 0);
        g.add(l);
      }
      if (!preview) {
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.26, 0.65, 6),
          new THREE.MeshStandardMaterial({ color: '#ffbb55', emissive: '#ff5e14', emissiveIntensity: 2.2 })
        );
        flame.position.y = 0.48;
        g.add(flame);
        const light = new THREE.PointLight('#ff9848', 11.5, 18, 1.6);
        light.position.y = 1.1;
        g.add(light);
        flameIndices.push(this.flames.length);
        this.flames.push({ light, base: 11.5, phase: Math.random() * 6, active: true });
      }
    } else if (piece === 'torch') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.9, 6), preview ? this.previewMat : this.trimWoodMat);
      pole.position.y = 0.95;
      pole.castShadow = !preview;
      g.add(pole);
      if (!preview) {
        const ember = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshStandardMaterial({ color: '#ffdc85', emissive: '#ff8a24', emissiveIntensity: 2.4 })
        );
        ember.position.y = 1.98;
        g.add(ember);
        const light = new THREE.PointLight('#ffaa55', 8.5, 15, 1.6);
        light.position.y = 2.1;
        g.add(light);
        flameIndices.push(this.flames.length);
        this.flames.push({ light, base: 8.5, phase: Math.random() * 6, active: true });
      }
    }
    return { group: g, flameIndices };
  }

  private rebuildPreview(): void {
    while (this.previewGroup.children.length > 0) {
      this.previewGroup.remove(this.previewGroup.children[0]);
    }
    this.previewGroup.add(this.createPieceMesh(this.activePiece, this.activeMaterial, true).group);
  }

  private syncFlattenedArrays(): void {
    this.placedPlatforms.length = 0;
    this.placedColliders.length = 0;
    this.placedBoxColliders.length = 0;
    for (const s of this.placed) {
      this.placedPlatforms.push(...s.platforms);
      this.placedColliders.push(...s.circleColliders);
      this.placedBoxColliders.push(...s.boxColliders);
    }
    this.builtCount = this.placed.length;
  }

  private computeSnappedPosition(rawX: number, rawZ: number): { x: number; y: number; z: number } {
    const isStructural = this.activePiece !== 'campfire' && this.activePiece !== 'torch';
    if (!isStructural) {
      return { x: rawX, y: this.terrain.getHeightAt(rawX, rawZ), z: rawZ };
    }

    // 1. Smart edge/corner snapping against nearby placed pieces
    let bestDist = 2.35;
    let snapped: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i < this.placed.length; i++) {
      const p = this.placed[i];
      if (p.piece === 'campfire' || p.piece === 'torch') continue;
      // Candidate neighbor offsets spaced cleanly by half/full module width (1.8m / 3.6m)
      const cos = Math.cos(p.rotY);
      const sin = Math.sin(p.rotY);
      const offsets: Array<[number, number]> = [
        [3.6, 0],
        [-3.6, 0],
        [0, 3.6],
        [0, -3.6],
        [1.8, 1.8],
        [-1.8, 1.8],
        [1.8, -1.8],
        [-1.8, -1.8],
        [0, 0],
      ];
      for (const [ox, oz] of offsets) {
        if (ox === 0 && oz === 0 && p.piece === this.activePiece) continue;
        const cx = p.pos.x + ox * cos + oz * sin;
        const cz = p.pos.z - ox * sin + oz * cos;
        const d = Math.hypot(rawX - cx, rawZ - cz);
        if (d < bestDist) {
          bestDist = d;
          snapped = { x: cx, y: p.pos.y, z: cz };
        }
      }
    }
    if (snapped) {
      // Keep placed foundation/wall grounded if terrain is higher
      const th = this.terrain.getHeightAt(snapped.x, snapped.z);
      return { x: snapped.x, y: Math.max(th, snapped.y), z: snapped.z };
    }

    // 2. Fallback clean 1.8m world grid snap
    const px = Math.round(rawX / 1.8) * 1.8;
    const pz = Math.round(rawZ / 1.8) * 1.8;
    return { x: px, y: this.terrain.getHeightAt(px, pz), z: pz };
  }

  public update(elapsed: number, playerPos: THREE.Vector3, lookDir: THREE.Vector3, inventory: InventorySystem): void {
    // Flicker nearby campfires & torches and disable distant lights to save GPU
    for (const f of this.flames) {
      if (!f.active) {
        f.light.visible = false;
        continue;
      }
      const p = f.light.parent ? f.light.parent.position : f.light.position;
      const dSq = (p.x - playerPos.x) * (p.x - playerPos.x) + (p.z - playerPos.z) * (p.z - playerPos.z);
      f.light.visible = dSq < 42 * 42;
      if (!f.light.visible) continue;
      f.light.intensity = f.base * (0.85 + Math.sin(elapsed * 8.5 + f.phase) * 0.12 + Math.cos(elapsed * 13 + f.phase) * 0.05);
    }

    if (!this.active) return;

    if (this.demolishMode) {
      // Find nearest built structure directly in front of player
      let best: PlacedStructure | null = null;
      let bestDist = 7.2;
      for (const s of this.placed) {
        const dx = s.pos.x - playerPos.x;
        const dz = s.pos.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > bestDist) continue;
        const dot = (dx * lookDir.x + dz * lookDir.z) / Math.max(dist, 0.001);
        if (dot > 0.5) {
          best = s;
          bestDist = dist;
        }
      }
      this.targetedForDemolish = best;
      if (best) {
        this.demolishRing.visible = true;
        this.demolishRing.position.set(best.pos.x, best.pos.y + 1.0, best.pos.z);
        this.demolishRing.rotation.z = elapsed * 2.2;
      } else {
        this.demolishRing.visible = false;
      }
      return;
    }

    const dist = this.activePiece === 'torch' || this.activePiece === 'campfire' ? 3.8 : 5.4;
    const rawX = playerPos.x + lookDir.x * dist;
    const rawZ = playerPos.z + lookDir.z * dist;
    const snap = this.computeSnappedPosition(rawX, rawZ);

    this.previewPos.set(snap.x, snap.y, snap.z);
    this.previewGroup.position.copy(this.previewPos);
    this.previewGroup.rotation.y = (this.rotationStep * Math.PI) / 4; // 45-deg precision!

    const cost = this.getActiveCost();
    this.validPlacement = inventory.hasAll(cost);
    this.previewMat.color.set(this.validPlacement ? '#4de38f' : '#e0534f');
  }

  public place(inventory: InventorySystem): { ok: boolean; piece: BuildPieceType; demolished?: boolean } {
    if (!this.active) return { ok: false, piece: this.activePiece };

    // Handle demolish action if in remove mode
    if (this.demolishMode) {
      return this.demolishTargeted(inventory);
    }

    const cost = this.getActiveCost();
    if (!inventory.consume(cost)) return { ok: false, piece: this.activePiece };

    const rotY = (this.rotationStep * Math.PI) / 4;
    const built = this.createPieceMesh(this.activePiece, this.activeMaterial, false);
    built.group.position.copy(this.previewPos);
    built.group.rotation.y = rotY;
    this.group.add(built.group);

    const boxColliders: BoxCollider[] = [];
    const circleColliders: CircleCollider[] = [];
    const platforms: WalkablePlatform[] = [];
    const surf = this.activeMaterial === 'stone' ? 'stone' : 'wood';

    const px = this.previewPos.x;
    const py = this.previewPos.y;
    const pz = this.previewPos.z;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const toWorld = (lx: number, lz: number) => ({
      x: px + lx * cos + lz * sin,
      z: pz - lx * sin + lz * cos,
    });

    if (this.activePiece === 'wall' || this.activePiece === 'half_wall' || this.activePiece === 'window_wall') {
      boxColliders.push({
        cx: px,
        cz: pz,
        halfW: 1.82,
        halfD: 0.22,
        rotY,
        tag: `built_${this.activePiece}`,
      });
    } else if (this.activePiece === 'door_wall') {
      // Two flanking oriented box colliders leaving the central 1.5m doorway wide open!
      const left = toWorld(-1.275, 0);
      const right = toWorld(1.275, 0);
      boxColliders.push(
        { cx: left.x, cz: left.z, halfW: 0.54, halfD: 0.22, rotY, tag: 'built_door_l' },
        { cx: right.x, cz: right.z, halfW: 0.54, halfD: 0.22, rotY, tag: 'built_door_r' }
      );
    } else if (this.activePiece === 'floor') {
      platforms.push({
        minX: px - 2.6,
        maxX: px + 2.6,
        minZ: pz - 2.6,
        maxZ: pz + 2.6,
        cx: px,
        cz: pz,
        halfW: 1.85,
        halfD: 1.85,
        rotY,
        height: py + 0.24,
        surface: surf,
      });
    } else if (this.activePiece === 'half_floor') {
      platforms.push({
        minX: px - 2.6,
        maxX: px + 2.6,
        minZ: pz - 2.6,
        maxZ: pz + 2.6,
        cx: px,
        cz: pz,
        halfW: 1.85,
        halfD: 0.95,
        rotY,
        height: py + 0.24,
        surface: surf,
      });
    } else if (this.activePiece === 'ramp') {
      // Walkable sloped ramp ascending cleanly toward local -Z!
      platforms.push({
        minX: px - 3.2,
        maxX: px + 3.2,
        minZ: pz - 3.2,
        maxZ: pz + 3.2,
        cx: px,
        cz: pz,
        halfW: 1.75,
        halfD: 2.2,
        rotY,
        height: py + 2.45,
        slopeAxis: 'z',
        heightStart: py + 2.45,
        heightEnd: py + 0.08,
        surface: surf,
      });
    } else if (this.activePiece === 'campfire') {
      circleColliders.push({ x: px, z: pz, radius: 0.72, tag: 'campfire' });
    }

    const record: PlacedStructure = {
      id: this.nextId++,
      piece: this.activePiece,
      material: this.activeMaterial,
      mesh: built.group,
      pos: this.previewPos.clone(),
      rotY,
      cost: { ...cost },
      boxColliders,
      circleColliders,
      platforms,
      flameIndices: built.flameIndices,
    };
    this.placed.push(record);
    this.syncFlattenedArrays();
    return { ok: true, piece: this.activePiece };
  }

  public demolishTargeted(inventory: InventorySystem): { ok: boolean; piece: BuildPieceType; demolished: boolean } {
    const target = this.targetedForDemolish;
    if (!target) return { ok: false, piece: this.activePiece, demolished: false };

    const idx = this.placed.indexOf(target);
    if (idx !== -1) this.placed.splice(idx, 1);

    this.group.remove(target.mesh);
    target.mesh.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    for (const fi of target.flameIndices) {
      if (this.flames[fi]) {
        this.flames[fi].active = false;
        this.flames[fi].light.visible = false;
      }
    }

    // Refund ~50% of build cost rounded up to at least 1
    for (const [k, v] of Object.entries(target.cost)) {
      if (v && v > 0) {
        inventory.add(k as ItemId, Math.max(1, Math.floor(v * 0.5)));
      }
    }

    this.targetedForDemolish = null;
    this.demolishRing.visible = false;
    this.syncFlattenedArrays();
    return { ok: true, piece: target.piece, demolished: true };
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
