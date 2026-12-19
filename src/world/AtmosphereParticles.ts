import * as THREE from 'three';
import type { ProceduralTextureSet } from '../utils/textures';
import type { TerrainManager } from './TerrainManager';
import { SeededRandom } from '../utils/noise';

/**
 * Drifting enchanted forest pollen motes, twilight fireflies near the lake,
 * and bioluminescent arcane spores around the Ancient Ruins & Dark Caves.
 */
export class AtmosphereParticles {
  public readonly group = new THREE.Group();
  private readonly points: THREE.Points;
  private readonly basePositions: Float32Array;
  private readonly phases: Float32Array;
  private readonly count: number;

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet, isMobile = false) {
    this.count = isMobile ? 100 : 210;
    const rng = new SeededRandom(8080);
    const positions = new Float32Array(this.count * 3);
    const colors = new Float32Array(this.count * 3);
    this.basePositions = new Float32Array(this.count * 3);
    this.phases = new Float32Array(this.count);

    const gold = new THREE.Color('#ffe08c');
    const cyan = new THREE.Color('#78f2f5');
    const violet = new THREE.Color('#c294ff');

    for (let i = 0; i < this.count; i++) {
      let x = 0;
      let z = 0;
      let c = gold;
      if (i < 130) {
        // Enchanted Forest & clearing golden fireflies
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(2, 58);
        x = Math.cos(a) * r;
        z = Math.sin(a) * r + 14;
        c = i % 4 === 0 ? cyan : gold;
      } else if (i < 190) {
        // Ancient Ruins glowing cyan arcane motes
        x = -38 + rng.range(-16, 16);
        z = -36 + rng.range(-16, 16);
        c = cyan;
      } else {
        // Dark Caves violet & cyan spores
        x = -68 + rng.range(-14, 10);
        z = -52 + rng.range(-10, 10);
        c = i % 2 === 0 ? violet : cyan;
      }

      const y = terrain.getHeightAt(x, z) + rng.range(0.6, 5.2);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.basePositions[i * 3] = x;
      this.basePositions[i * 3 + 1] = y;
      this.basePositions[i * 3 + 2] = z;

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      this.phases[i] = rng.range(0, Math.PI * 2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(geo, mat);
    this.group.add(this.points);
  }

  public update(elapsed: number, playerPos?: THREE.Vector3): void {
    if (playerPos) {
      const distSq = (playerPos.x + 12) * (playerPos.x + 12) + (playerPos.z + 8) * (playerPos.z + 8);
      this.points.visible = distSq < 105 * 105;
      if (!this.points.visible) return;
    }
    const pos = this.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.count; i++) {
      const p = this.phases[i];
      pos.setXYZ(
        i,
        this.basePositions[i * 3] + Math.sin(elapsed * 0.42 + p) * 0.85,
        this.basePositions[i * 3 + 1] + Math.sin(elapsed * 0.68 + p * 1.7) * 0.55,
        this.basePositions[i * 3 + 2] + Math.cos(elapsed * 0.37 + p) * 0.85
      );
    }
    pos.needsUpdate = true;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
