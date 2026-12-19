import * as THREE from 'three';
import {
  CircleCollider,
  LocationId,
  SurfaceType,
  WalkablePlatform,
  WORLD_RADIUS,
} from '../types/game';
import type { ProceduralTextureSet } from '../utils/textures';
import { TerrainManager } from './TerrainManager';
import { WaterSystem } from './WaterSystem';
import { LandmarksManager } from './LandmarksManager';
import { VegetationManager } from './VegetationManager';
import { AtmosphereParticles } from './AtmosphereParticles';

export class WorldManager {
  public readonly group = new THREE.Group();
  public readonly terrain: TerrainManager;
  public readonly water: WaterSystem;
  public readonly landmarks: LandmarksManager;
  public readonly vegetation: VegetationManager;
  public readonly particles: AtmosphereParticles;
  public readonly minimapDataUrl: string;

  private readonly colliders: CircleCollider[] = [];
  private extraPlatforms: WalkablePlatform[] = [];
  private extraColliders: CircleCollider[] = [];

  constructor(textures: ProceduralTextureSet, isMobile = false) {
    this.terrain = new TerrainManager(textures, isMobile ? 124 : 152);
    this.water = new WaterSystem(this.terrain, textures);
    this.landmarks = new LandmarksManager(this.terrain, textures);
    this.vegetation = new VegetationManager(this.terrain, textures, isMobile);
    this.particles = new AtmosphereParticles(this.terrain, textures, isMobile);
    this.minimapDataUrl = this.terrain.generateMinimapDataUrl(512);

    this.group.add(
      this.terrain.mesh,
      this.water.group,
      this.landmarks.group,
      this.vegetation.group,
      this.particles.group
    );

    this.colliders.push(...this.landmarks.colliders, ...this.vegetation.colliders);
  }

  public setDynamicWorldGeometry(platforms: WalkablePlatform[], colliders: CircleCollider[]): void {
    this.extraPlatforms = platforms;
    this.extraColliders = colliders;
  }

  public getGroundHeightAt(x: number, z: number, playerFeetY = 0): { height: number; surface: SurfaceType } {
    let bestH = this.terrain.getHeightAt(x, z);
    let surface = this.terrain.getSurfaceType(x, z, bestH);

    // Check elevated walkable platforms (wooden lake pier, castle courtyard, built floors)
    for (let i = 0; i < this.landmarks.platforms.length; i++) {
      const p = this.landmarks.platforms[i];
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
        if (p.height > bestH && playerFeetY >= p.height - 1.05) {
          bestH = p.height;
          surface = p.surface;
        }
      }
    }
    for (let i = 0; i < this.extraPlatforms.length; i++) {
      const p = this.extraPlatforms[i];
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
        if (p.height > bestH && playerFeetY >= p.height - 1.05) {
          bestH = p.height;
          surface = p.surface;
        }
      }
    }
    return { height: bestH, surface };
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
    for (let i = 0; i < this.vegetation.colliders.length; i++) {
      const c = this.vegetation.colliders[i];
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
    for (const prop of this.landmarks.interactiveProps) {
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
    return bestPrompt;
  }

  /**
   * Smooth circle-vs-circle sliding collision resolution against trees, rocks,
   * ruins pillars, castle walls, dragon nest rocks, built walls, plus mountain perimeter.
   */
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
    }

    // Clamp softly within the sculpted outer mountain valley rim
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
    playerPos?: THREE.Vector3
  ): void {
    this.water.update(elapsed, sunDir, sunColor, skyColor, fogColor, fogDensity, nightFactor, duskFactor, playerPos);
    this.landmarks.update(elapsed, nightFactor, playerPos);
    this.vegetation.update(elapsed, nightFactor, duskFactor, sunColor, playerPos);
    this.particles.update(elapsed, playerPos);
  }

  public dispose(): void {
    this.terrain.dispose();
    this.water.dispose();
    this.landmarks.dispose();
    this.vegetation.dispose();
    this.particles.dispose();
  }
}
