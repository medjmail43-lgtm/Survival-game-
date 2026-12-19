import * as THREE from 'three';
import { BUILD_PIECES, BuildPieceType, CircleCollider, WalkablePlatform } from '../types/game';
import type { TerrainManager } from '../world/TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';
import type { InventorySystem } from './InventorySystem';

/**
 * Fortnite / Minecraft-inspired modular wooden building system with translucent
 * ghost placement preview, rotation (R), real material costs, colliders, and
 * glowing campfires & torches.
 */
export class BuildingSystem {
  public readonly group = new THREE.Group();
  public active = false;
  public activePiece: BuildPieceType = 'wall';
  public rotationStep = 0; // 0..3 -> 90 deg steps
  public builtCount = 0;

  public readonly placedPlatforms: WalkablePlatform[] = [];
  public readonly placedColliders: CircleCollider[] = [];

  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly previewMat: THREE.MeshStandardMaterial;
  private readonly previewGroup = new THREE.Group();
  private readonly flames: Array<{ light: THREE.PointLight; base: number; phase: number }> = [];
  private readonly terrain: TerrainManager;
  private validPlacement = false;
  private previewPos = new THREE.Vector3();

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet) {
    this.terrain = terrain;

    this.woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodPlank.map,
      normalMap: textures.woodPlank.normalMap,
      roughnessMap: textures.woodPlank.roughnessMap,
      roughness: 0.85,
      color: '#a9855e',
    });

    this.stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneMoss.map,
      normalMap: textures.stoneMoss.normalMap,
      roughness: 0.9,
      color: '#8f8c84',
    });

    this.previewMat = new THREE.MeshStandardMaterial({
      color: '#4de38f',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.group.add(this.previewGroup);
    this.rebuildPreview();
    this.previewGroup.visible = false;
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.previewGroup.visible = active;
  }

  public setPiece(piece: BuildPieceType): void {
    this.activePiece = piece;
    this.rebuildPreview();
  }

  public cyclePiece(): BuildPieceType {
    const idx = BUILD_PIECES.findIndex((p) => p.id === this.activePiece);
    const next = BUILD_PIECES[(idx + 1) % BUILD_PIECES.length].id;
    this.setPiece(next);
    return next;
  }

  public rotate(): void {
    this.rotationStep = (this.rotationStep + 1) % 4;
  }

  private createPieceMesh(piece: BuildPieceType, preview: boolean): THREE.Group {
    const g = new THREE.Group();
    const mat = preview ? this.previewMat : this.woodMat;

    if (piece === 'wall') {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.8, 0.28), mat);
      panel.position.y = 1.4;
      panel.castShadow = !preview;
      panel.receiveShadow = !preview;
      g.add(panel);
      // Side timber posts
      const postGeo = new THREE.BoxGeometry(0.32, 2.95, 0.36);
      const pL = new THREE.Mesh(postGeo, mat);
      pL.position.set(-1.7, 1.45, 0);
      const pR = pL.clone();
      pR.position.x = 1.7;
      g.add(pL, pR);
    } else if (piece === 'floor') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 3.6), mat);
      deck.position.y = 0.11;
      deck.castShadow = !preview;
      deck.receiveShadow = !preview;
      g.add(deck);
    } else if (piece === 'ramp') {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 4.4), mat);
      ramp.position.set(0, 1.18, 0);
      ramp.rotation.x = -0.56;
      ramp.castShadow = !preview;
      ramp.receiveShadow = !preview;
      g.add(ramp);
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
        const l = new THREE.Mesh(logGeo, mat);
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
        this.flames.push({ light, base: 11.5, phase: Math.random() * 6 });
      }
    } else if (piece === 'torch') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.9, 6), mat);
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
        this.flames.push({ light, base: 8.5, phase: Math.random() * 6 });
      }
    }
    return g;
  }

  private rebuildPreview(): void {
    while (this.previewGroup.children.length > 0) {
      this.previewGroup.remove(this.previewGroup.children[0]);
    }
    this.previewGroup.add(this.createPieceMesh(this.activePiece, true));
  }

  public update(elapsed: number, playerPos: THREE.Vector3, lookDir: THREE.Vector3, inventory: InventorySystem): void {
    // Flicker nearby campfires & torches and disable distant lights to save GPU
    for (const f of this.flames) {
      const p = f.light.parent ? f.light.parent.position : f.light.position;
      const dSq = (p.x - playerPos.x) * (p.x - playerPos.x) + (p.z - playerPos.z) * (p.z - playerPos.z);
      f.light.visible = dSq < 42 * 42;
      if (!f.light.visible) continue;
      f.light.intensity = f.base * (0.85 + Math.sin(elapsed * 8.5 + f.phase) * 0.12 + Math.cos(elapsed * 13 + f.phase) * 0.05);
    }

    if (!this.active) return;

    const dist = this.activePiece === 'torch' || this.activePiece === 'campfire' ? 3.8 : 5.2;
    const rawX = playerPos.x + lookDir.x * dist;
    const rawZ = playerPos.z + lookDir.z * dist;

    // Soft 1.8m grid snap for walls/floors/ramps so structures align smoothly like Fortnite/Minecraft
    const snap = this.activePiece === 'wall' || this.activePiece === 'floor' || this.activePiece === 'ramp';
    const px = snap ? Math.round(rawX / 1.8) * 1.8 : rawX;
    const pz = snap ? Math.round(rawZ / 1.8) * 1.8 : rawZ;
    const py = this.terrain.getHeightAt(px, pz);

    this.previewPos.set(px, py, pz);
    this.previewGroup.position.copy(this.previewPos);
    this.previewGroup.rotation.y = (this.rotationStep * Math.PI) / 2;

    const def = BUILD_PIECES.find((p) => p.id === this.activePiece)!;
    this.validPlacement = inventory.hasAll(def.cost);
    this.previewMat.color.set(this.validPlacement ? '#4de38f' : '#e0534f');
  }

  public place(inventory: InventorySystem): { ok: boolean; piece: BuildPieceType } {
    if (!this.active) return { ok: false, piece: this.activePiece };
    const def = BUILD_PIECES.find((p) => p.id === this.activePiece)!;
    if (!inventory.consume(def.cost)) return { ok: false, piece: this.activePiece };

    const built = this.createPieceMesh(this.activePiece, false);
    built.position.copy(this.previewPos);
    built.rotation.y = (this.rotationStep * Math.PI) / 2;
    this.group.add(built);
    this.builtCount += 1;

    if (this.activePiece === 'floor') {
      this.placedPlatforms.push({
        minX: this.previewPos.x - 1.8,
        maxX: this.previewPos.x + 1.8,
        minZ: this.previewPos.z - 1.8,
        maxZ: this.previewPos.z + 1.8,
        height: this.previewPos.y + 0.24,
        surface: 'wood',
      });
    } else if (this.activePiece === 'wall') {
      const rotEven = this.rotationStep % 2 === 0;
      const offsets = [-1.2, 0, 1.2];
      for (const off of offsets) {
        this.placedColliders.push({
          x: this.previewPos.x + (rotEven ? off : 0),
          z: this.previewPos.z + (rotEven ? 0 : off),
          radius: 0.55,
          tag: 'built_wall',
        });
      }
    } else if (this.activePiece === 'campfire') {
      this.placedColliders.push({ x: this.previewPos.x, z: this.previewPos.z, radius: 0.72, tag: 'campfire' });
    }

    return { ok: true, piece: this.activePiece };
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
