import * as THREE from 'three';
import { CHUNK_GRID, CHUNK_SIZE, TERRAIN_SIZE } from '../types/game';
import type { TerrainManager } from './TerrainManager';

interface TerrainChunk {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  mesh: THREE.Mesh;
  segments: number;
}

/**
 * Seamless chunk-based terrain streaming system.
 * Divides the continuous 960x960 heightmap into an 8x8 grid of 120m chunks.
 * Neighboring chunks sample the exact same deterministic world coordinates on
 * shared edges so there are ZERO gaps or cracks between chunks.
 */
export class ChunkManager {
  public readonly group = new THREE.Group();
  private readonly chunks = new Map<string, TerrainChunk>();
  private readonly terrain: TerrainManager;
  private readonly segmentsPerChunk: number;
  private activeRadiusChunks: number;
  private readonly pendingBuild: Array<{ cx: number; cz: number; key: string; distSq: number }> = [];
  private lastCenterCx = 999;
  private lastCenterCz = 999;

  constructor(terrain: TerrainManager, segmentsPerChunk = 24, activeRadiusChunks = 2) {
    this.terrain = terrain;
    this.segmentsPerChunk = segmentsPerChunk;
    this.activeRadiusChunks = activeRadiusChunks;
  }

  public setActiveRadius(radiusChunks: number): void {
    this.activeRadiusChunks = Math.max(1, Math.min(4, radiusChunks));
    this.lastCenterCx = 999;
  }

  private keyOf(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  /**
   * Pre-builds the immediate surrounding chunks synchronously at launch so the
   * player spawns onto complete terrain with zero pop-in.
   */
  public warmUpAround(x: number, z: number, radiusChunks = 1): void {
    const half = TERRAIN_SIZE * 0.5;
    const pcx = Math.floor((x + half) / CHUNK_SIZE);
    const pcz = Math.floor((z + half) / CHUNK_SIZE);
    for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
      for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        if (cx < 0 || cz < 0 || cx >= CHUNK_GRID || cz >= CHUNK_GRID) continue;
        this.ensureChunk(cx, cz);
      }
    }
    this.lastCenterCx = pcx;
    this.lastCenterCz = pcz;
  }

  /**
   * Progressively streams nearby chunks (max 1-2 built per frame to protect
   * mobile FPS) and hides/disposes far distant chunks to save RAM on 4GB phones.
   */
  public update(playerX: number, playerZ: number, budgetPerFrame = 1): void {
    const half = TERRAIN_SIZE * 0.5;
    const pcx = Math.max(0, Math.min(CHUNK_GRID - 1, Math.floor((playerX + half) / CHUNK_SIZE)));
    const pcz = Math.max(0, Math.min(CHUNK_GRID - 1, Math.floor((playerZ + half) / CHUNK_SIZE)));

    if (pcx !== this.lastCenterCx || pcz !== this.lastCenterCz) {
      this.lastCenterCx = pcx;
      this.lastCenterCz = pcz;
      this.pendingBuild.length = 0;

      const keepRadius = this.activeRadiusChunks + 1;
      for (const [key, ch] of this.chunks.entries()) {
        const dist = Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz));
        if (dist > keepRadius) {
          this.group.remove(ch.mesh);
          ch.mesh.geometry.dispose();
          this.chunks.delete(key);
        } else {
          ch.mesh.visible = dist <= this.activeRadiusChunks;
        }
      }

      for (let dz = -this.activeRadiusChunks; dz <= this.activeRadiusChunks; dz++) {
        for (let dx = -this.activeRadiusChunks; dx <= this.activeRadiusChunks; dx++) {
          const cx = pcx + dx;
          const cz = pcz + dz;
          if (cx < 0 || cz < 0 || cx >= CHUNK_GRID || cz >= CHUNK_GRID) continue;
          const key = this.keyOf(cx, cz);
          const existing = this.chunks.get(key);
          if (existing) {
            existing.mesh.visible = true;
          } else {
            this.pendingBuild.push({ cx, cz, key, distSq: dx * dx + dz * dz });
          }
        }
      }
      this.pendingBuild.sort((a, b) => a.distSq - b.distSq);
    }

    let built = 0;
    while (built < budgetPerFrame && this.pendingBuild.length > 0) {
      const next = this.pendingBuild.shift()!;
      if (!this.chunks.has(next.key)) {
        this.ensureChunk(next.cx, next.cz);
        built++;
      }
    }
  }

  private ensureChunk(cx: number, cz: number): void {
    const key = this.keyOf(cx, cz);
    if (this.chunks.has(key)) return;

    const half = TERRAIN_SIZE * 0.5;
    const minX = -half + cx * CHUNK_SIZE;
    const minZ = -half + cz * CHUNK_SIZE;
    const centerX = minX + CHUNK_SIZE * 0.5;
    const centerZ = minZ + CHUNK_SIZE * 0.5;

    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, this.segmentsPerChunk, this.segmentsPerChunk);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const col = new THREE.Color();

    // Step 1: exact world-coordinate height sampling so shared chunk edges match bit-for-bit
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + centerX;
      const wz = pos.getZ(i) + centerZ;
      pos.setY(i, this.terrain.getHeightAt(wx, wz));
      // Continuous world-space UV tiling prevents seams in normal/roughness maps
      uv.setXY(i, wx / 24, wz / 24);
    }
    geo.computeVertexNormals();

    // Step 2: compute biome-blended vertex colors using smooth analytical world normals
    const nVec = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + centerX;
      const wy = pos.getY(i);
      const wz = pos.getZ(i) + centerZ;
      this.terrain.getNormalAt(wx, wz, nVec);
      this.terrain.computeVertexColor(wx, wy, wz, 1 - nVec.y, col);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mesh = new THREE.Mesh(geo, this.terrain.material);
    mesh.position.set(centerX, 0, centerZ);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = `TerrainChunk_${cx}_${cz}`;
    this.group.add(mesh);

    this.chunks.set(key, {
      key,
      cx,
      cz,
      centerX,
      centerZ,
      mesh,
      segments: this.segmentsPerChunk,
    });
  }

  public getLoadedCount(): number {
    return this.chunks.size;
  }

  public dispose(): void {
    for (const ch of this.chunks.values()) {
      ch.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.pendingBuild.length = 0;
  }
}
