import * as THREE from 'three';
import type { ProceduralTextureSet } from '../utils/textures';
import type { TerrainManager } from './TerrainManager';
import { SeededRandom } from '../utils/noise';
import type { QualityTier3 } from '../graphics/types';
import { particleDistanceMeters } from '../graphics/QualityPresets';
import type { BiomeId } from '../types/game';

/**
 * Biome-aware environmental particles & weather:
 * - Forest: golden fireflies & pollen motes
 * - Swamp: eerie emerald gas spores
 * - Desert: sun-warmed blowing sand dust
 * - Volcanic: rising glowing ash & embers
 * - Frozen: drifting crystalline snowflakes
 */
export class AtmosphereParticles {
  public readonly group = new THREE.Group();
  private readonly points: THREE.Points;
  private readonly basePositions: Float32Array;
  private readonly phases: Float32Array;
  private readonly colorAttr: THREE.BufferAttribute;
  private readonly count: number;
  private maxDistSq = 95 * 95;
  private activeBiome: BiomeId = 'forest';

  constructor(_terrain: TerrainManager, textures: ProceduralTextureSet, isMobile = false) {
    this.count = isMobile ? 96 : 196;
    const rng = new SeededRandom(8080);
    const positions = new Float32Array(this.count * 3);
    const colors = new Float32Array(this.count * 3);
    this.basePositions = new Float32Array(this.count * 3);
    this.phases = new Float32Array(this.count);

    const gold = new THREE.Color('#ffe08c');
    for (let i = 0; i < this.count; i++) {
      const rx = rng.range(-36, 36);
      const ry = rng.range(-2, 12);
      const rz = rng.range(-36, 36);
      this.basePositions[i * 3] = rx;
      this.basePositions[i * 3 + 1] = ry;
      this.basePositions[i * 3 + 2] = rz;
      positions[i * 3] = rx;
      positions[i * 3 + 1] = ry;
      positions[i * 3 + 2] = rz;
      colors[i * 3] = gold.r;
      colors[i * 3 + 1] = gold.g;
      colors[i * 3 + 2] = gold.b;
      this.phases[i] = rng.range(0, Math.PI * 2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.colorAttr = new THREE.BufferAttribute(colors, 3);
    geo.setAttribute('color', this.colorAttr);

    const mat = new THREE.PointsMaterial({
      size: 0.44,
      map: textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  public setParticleQuality(tier: QualityTier3): void {
    const dist = particleDistanceMeters(tier);
    this.maxDistSq = dist * dist;
    const mat = this.points.material as THREE.PointsMaterial;
    mat.opacity = tier === 'low' ? 0.55 : tier === 'medium' ? 0.78 : 0.92;
  }

  private applyBiomePalette(biome: BiomeId): void {
    const c1 = new THREE.Color('#ffe08c');
    const c2 = new THREE.Color('#78f2f5');
    if (biome === 'frozen') {
      c1.set('#eef6ff'); c2.set('#bfe3ff');
    } else if (biome === 'volcanic') {
      c1.set('#ff6d28'); c2.set('#ffd075');
    } else if (biome === 'desert') {
      c1.set('#e5c38b'); c2.set('#c4985a');
    } else if (biome === 'swamp') {
      c1.set('#75f5b0'); c2.set('#96c292');
    } else if (biome === 'mountain') {
      c1.set('#d8e6f5'); c2.set('#a8bfd4');
    }

    for (let i = 0; i < this.count; i++) {
      const c = i % 3 === 0 ? c2 : c1;
      this.colorAttr.setXYZ(i, c.r, c.g, c.b);
    }
    this.colorAttr.needsUpdate = true;
  }

  public update(elapsed: number, playerPos?: THREE.Vector3, biome: BiomeId = 'forest'): void {
    if (!playerPos) return;
    if (biome !== this.activeBiome) {
      this.activeBiome = biome;
      this.applyBiomePalette(biome);
    }
    this.points.visible = this.maxDistSq > 0;
    const pos = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const snowFall = biome === 'frozen';
    const emberRise = biome === 'volcanic';
    const desertWind = biome === 'desert';

    for (let i = 0; i < this.count; i++) {
      const p = this.phases[i];
      let bx = this.basePositions[i * 3];
      let by = this.basePositions[i * 3 + 1];
      let bz = this.basePositions[i * 3 + 2];

      if (snowFall) {
        const drop = ((elapsed * 2.4 + p * 3.0) % 14);
        by = 11 - drop;
        bx += Math.sin(elapsed * 0.7 + p) * 1.4;
      } else if (emberRise) {
        const rise = ((elapsed * 2.2 + p * 2.5) % 13);
        by = rise - 1.5;
        bx += Math.sin(elapsed * 1.1 + p) * 1.2;
      } else if (desertWind) {
        bx = ((bx + elapsed * 7.5 + 36) % 72) - 36;
        by += Math.sin(elapsed * 0.9 + p) * 0.6;
      } else {
        bx += Math.sin(elapsed * 0.42 + p) * 1.1;
        by += Math.sin(elapsed * 0.65 + p * 1.6) * 0.8;
        bz += Math.cos(elapsed * 0.37 + p) * 1.1;
      }

      pos.setXYZ(i, playerPos.x + bx, playerPos.y + by, playerPos.z + bz);
    }
    pos.needsUpdate = true;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
