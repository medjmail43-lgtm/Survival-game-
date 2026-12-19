import * as THREE from 'three';
import {
  BiomeId,
  BoxCollider,
  CircleCollider,
  LocationId,
  SurfaceType,
  WalkablePlatform,
  WORLD_RADIUS,
} from '../types/game';
import type { ProceduralTextureSet } from '../utils/textures';
import { TerrainManager } from './TerrainManager';
import { ChunkManager } from './ChunkManager';
import { WaterSystem } from './WaterSystem';
import { LandmarksManager } from './LandmarksManager';
import { VillagesManager } from './VillagesManager';
import { VegetationManager } from './VegetationManager';
import { DynamicGrassSystem } from './DynamicGrassSystem';
import { BiomeFlora } from './BiomeFlora';
import { AtmosphereParticles } from './AtmosphereParticles';
import type { GraphicsConfig } from '../graphics/types';

function samplePlatformHeight(p: WalkablePlatform, x: number, z: number): number | null {
  if (p.cx !== undefined && p.cz !== undefined && p.halfW !== undefined && p.halfD !== undefined) {
    const dx = x - p.cx;
    const dz = z - p.cz;
    const rot = p.rotY ?? 0;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    // Transform world delta into platform local space (inverse Three.js Y-rotation)
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) > p.halfW || Math.abs(lz) > p.halfD) return null;

    if (p.slopeAxis === 'z' && p.heightStart !== undefined && p.heightEnd !== undefined) {
      const t = (lz + p.halfD) / Math.max(p.halfD * 2, 0.001);
      return p.heightStart + (p.heightEnd - p.heightStart) * t;
    }
    if (p.slopeAxis === 'x' && p.heightStart !== undefined && p.heightEnd !== undefined) {
      const t = (lx + p.halfW) / Math.max(p.halfW * 2, 0.001);
      return p.heightStart + (p.heightEnd - p.heightStart) * t;
    }
    return p.height;
  }

  if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
    if (p.slopeAxis === 'z' && p.heightStart !== undefined && p.heightEnd !== undefined) {
      const t = (z - p.minZ) / Math.max(p.maxZ - p.minZ, 0.001);
      return p.heightStart + (p.heightEnd - p.heightStart) * t;
    }
    return p.height;
  }
  return null;
}

function resolveBoxList(pos: THREE.Vector3, radius: number, list: BoxCollider[]): void {
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.minY !== undefined && pos.y + 1.5 < b.minY) continue;
    if (b.maxY !== undefined && pos.y > b.maxY) continue;

    // Fast broad-phase circle reject
    const dx = pos.x - b.cx;
    const dz = pos.z - b.cz;
    const maxR = b.halfW + b.halfD + radius;
    if (dx * dx + dz * dz > maxR * maxR) continue;

    const rot = b.rotY || 0;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    // Transform player pos into box local space (inverse Three.js Y rotation)
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const cx = Math.max(-b.halfW, Math.min(b.halfW, lx));
    const cz = Math.max(-b.halfD, Math.min(b.halfD, lz));
    const rx = lx - cx;
    const rz = lz - cz;
    const distSq = rx * rx + rz * rz;

    if (distSq >= radius * radius) continue;

    let nlx = lx;
    let nlz = lz;
    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      nlx += (rx / dist) * push;
      nlz += (rz / dist) * push;
    } else {
      // Player center is strictly inside the solid box -> push out along nearest edge
      const penX = b.halfW - Math.abs(lx);
      const penZ = b.halfD - Math.abs(lz);
      if (penX < penZ) {
        nlx = (lx >= 0 ? b.halfW + radius : -b.halfW - radius);
      } else {
        nlz = (lz >= 0 ? b.halfD + radius : -b.halfD - radius);
      }
    }

    // Rotate pushed position back into world space
    pos.x = b.cx + nlx * cos + nlz * sin;
    pos.z = b.cz - nlx * sin + nlz * cos;
  }
}

export class WorldManager {
  public readonly group = new THREE.Group();
  public readonly terrain: TerrainManager;
  public readonly chunks: ChunkManager;
  public readonly water: WaterSystem;
  public readonly landmarks: LandmarksManager;
  public readonly villages: VillagesManager;
  public readonly vegetation: VegetationManager;
  public readonly dynamicGrass: DynamicGrassSystem;
  public readonly biomeFlora: BiomeFlora;
  public readonly particles: AtmosphereParticles;
  public readonly minimapDataUrl: string;

  private readonly isMobile: boolean;
  private readonly colliders: CircleCollider[] = [];
  private readonly boxColliders: BoxCollider[] = [];
  private readonly staticPlatforms: WalkablePlatform[] = [];
  private extraPlatforms: WalkablePlatform[] = [];
  private extraColliders: CircleCollider[] = [];
  private extraBoxColliders: BoxCollider[] = [];

  constructor(textures: ProceduralTextureSet, isMobile = false) {
    this.isMobile = isMobile;
    this.terrain = new TerrainManager(textures);
    // Seamless 8x8 chunk streaming: lower segment density & tighter radius on mobile (Galaxy A05s)
    this.chunks = new ChunkManager(this.terrain, isMobile ? 20 : 28, isMobile ? 2 : 3);
    this.chunks.warmUpAround(0, 18, isMobile ? 1 : 2);

    this.water = new WaterSystem(this.terrain, textures);
    this.landmarks = new LandmarksManager(this.terrain, textures);
    this.villages = new VillagesManager(this.terrain, textures);
    this.vegetation = new VegetationManager(this.terrain, textures, isMobile);
    this.dynamicGrass = new DynamicGrassSystem(this.terrain, isMobile);
    this.biomeFlora = new BiomeFlora(this.terrain, textures, isMobile);
    this.particles = new AtmosphereParticles(this.terrain, textures, isMobile);
    this.minimapDataUrl = this.terrain.generateMinimapDataUrl(512);

    this.group.add(
      this.chunks.group,
      this.water.group,
      this.landmarks.group,
      this.villages.group,
      this.vegetation.group,
      this.dynamicGrass.group,
      this.biomeFlora.group,
      this.particles.group
    );

    this.colliders.push(
      ...this.landmarks.colliders,
      ...this.villages.colliders,
      ...this.vegetation.colliders,
      ...this.biomeFlora.colliders
    );
    this.boxColliders.push(
      ...this.landmarks.boxColliders,
      ...this.villages.boxColliders
    );
    this.staticPlatforms.push(
      ...this.landmarks.platforms,
      ...this.villages.platforms
    );
  }

  public applyGraphicsConfig(cfg: GraphicsConfig, isMobile: boolean): void {
    const chunkRad = cfg.viewDistance === 'near' ? 1 : cfg.viewDistance === 'medium' ? 2 : isMobile ? 2 : 3;
    this.chunks.setActiveRadius(chunkRad);
    this.water.setWaterQuality(cfg.waterQuality);
    this.vegetation.setQualitySettings(cfg.grassQuality);
    this.dynamicGrass.setQuality(cfg.grassQuality, isMobile);
    this.particles.setParticleQuality(cfg.particles);
  }

  public setDynamicWorldGeometry(
    platforms: WalkablePlatform[],
    colliders: CircleCollider[],
    boxColliders: BoxCollider[] = []
  ): void {
    this.extraPlatforms = platforms;
    this.extraColliders = colliders;
    this.extraBoxColliders = boxColliders;
  }

  public getGroundHeightAt(x: number, z: number, playerFeetY = 0): { height: number; surface: SurfaceType } {
    let bestH = this.terrain.getHeightAt(x, z);
    let surface = this.terrain.getSurfaceType(x, z, bestH);

    const checkList = (list: WalkablePlatform[]) => {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const ph = samplePlatformHeight(p, x, z);
        if (ph !== null && ph > bestH && playerFeetY >= ph - 1.15) {
          bestH = ph;
          surface = p.surface;
        }
      }
    };

    checkList(this.staticPlatforms);
    if (this.extraPlatforms.length > 0) checkList(this.extraPlatforms);
    return { height: bestH, surface };
  }

  public getBiomeAt(x: number, z: number): BiomeId {
    return this.terrain.getBiomeAt(x, z);
  }

  public getSlopeAt(x: number, z: number): number {
    return this.terrain.getSlopeAt(x, z);
  }

  public getLocationAt(x: number, z: number): { id: LocationId; name: string; subtitle: string } {
    return this.terrain.getLocationAt(x, z);
  }

  public findNearestTree(playerPos: THREE.Vector3, lookDir: THREE.Vector3, range = 4.4): CircleCollider | null {
    let best: CircleCollider | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.tag !== 'tree_oak' && c.tag !== 'tree_pine' && c.tag !== 'tree_birch') continue;
      const dx = c.x - playerPos.x;
      const dz = c.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + c.radius) continue;
      const inv = 1 / Math.max(dist, 0.001);
      const dot = (dx * lookDir.x + dz * lookDir.z) * inv;
      if (dot > 0.5 && dist < bestDist) {
        best = c;
        bestDist = dist;
      }
    }
    return best;
  }

  public getLookPrompt(playerPos: THREE.Vector3, lookDir: THREE.Vector3): string | null {
    let bestPrompt: string | null = null;
    let bestDist = Infinity;
    const scan = (list: Array<{ name: string; position: THREE.Vector3; radius: number }>) => {
      for (const prop of list) {
        const dx = prop.position.x - playerPos.x;
        const dy = prop.position.y - playerPos.y;
        const dz = prop.position.z - playerPos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > prop.radius) continue;
        const inv = 1 / Math.max(dist, 0.001);
        const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) * inv;
        if (dot > 0.72 && dist < bestDist) {
          bestDist = dist;
          bestPrompt = prop.name;
        }
      }
    };
    scan(this.landmarks.interactiveProps);
    scan(this.villages.interactiveProps);
    return bestPrompt;
  }

  public resolveHorizontalCollision(pos: THREE.Vector3, radius: number): void {
    const resolveList = (list: CircleCollider[]) => {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const minDist = radius + c.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist < 1e-4) {
            pos.x += minDist;
          } else {
            const push = (minDist - dist) / dist;
            pos.x += dx * push;
            pos.z += dz * push;
          }
        }
      }
    };

    for (let pass = 0; pass < 2; pass++) {
      resolveList(this.colliders);
      if (this.extraColliders.length > 0) resolveList(this.extraColliders);
      resolveBoxList(pos, radius, this.boxColliders);
      if (this.extraBoxColliders.length > 0) resolveBoxList(pos, radius, this.extraBoxColliders);
    }

    const r = Math.hypot(pos.x, pos.z);
    if (r > WORLD_RADIUS) {
      const s = WORLD_RADIUS / r;
      pos.x *= s;
      pos.z *= s;
    }
  }

  public update(
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number,
    nightFactor = 0,
    duskFactor = 0,
    playerPos?: THREE.Vector3,
    activeBiome: BiomeId = 'forest'
  ): void {
    if (playerPos) {
      this.chunks.update(playerPos.x, playerPos.z, 1);
    }
    this.water.update(elapsed, sunDir, sunColor, skyColor, fogColor, fogDensity, nightFactor, duskFactor, playerPos);
    this.landmarks.update(elapsed, nightFactor, playerPos);
    this.villages.update(elapsed, nightFactor, playerPos);
    this.vegetation.update(elapsed, nightFactor, duskFactor, sunColor, playerPos);
    this.dynamicGrass.update(elapsed, nightFactor, duskFactor, playerPos);
    this.particles.update(elapsed, playerPos, activeBiome);
    void this.isMobile;
  }

  public dispose(): void {
    this.chunks.dispose();
    this.terrain.dispose();
    this.water.dispose();
    this.landmarks.dispose();
    this.villages.dispose();
    this.vegetation.dispose();
    this.dynamicGrass.dispose();
    this.biomeFlora.dispose();
    this.particles.dispose();
  }
}
