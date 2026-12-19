import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WATER_LEVEL } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import { sampleBiomeWeights } from './BiomeManager';
import { clamp } from '../utils/noise';
import type { QualityTier3 } from '../graphics/types';

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function hash2b(ix: number, iz: number): number {
  const n = Math.sin(ix * 269.5 + iz * 183.3) * 43758.5453123;
  return n - Math.floor(n);
}

function createRichGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Layered lush blades with warm sunlit tips & dark grounded roots for Skyrim/ARK depth
  for (let i = 0; i < 20; i++) {
    const bx = 8 + (i / 19) * 112 + (hash2(i, 7) - 0.5) * 6;
    const topX = bx + (hash2(i, 19) - 0.5) * 34;
    const topY = 6 + hash2(i, 31) * 52;
    const w = 4.5 + hash2(i, 13) * 4.5;
    const grad = ctx.createLinearGradient(bx, 128, topX, topY);
    grad.addColorStop(0.0, '#2e3c1f');
    grad.addColorStop(0.45, '#668838');
    grad.addColorStop(0.85, '#9ec458');
    grad.addColorStop(1.0, '#c8e07c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, 128);
    ctx.quadraticCurveTo((bx + topX) * 0.5 - w * 0.25, (128 + topY) * 0.52, topX, topY);
    ctx.quadraticCurveTo((bx + topX) * 0.5 + w * 0.25, (128 + topY) * 0.52, bx + w * 0.5, 128);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRichTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 3-plane crossed tuft gives rich volume from every camera angle with only 6 triangles
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.PlaneGeometry(1.18, 0.92, 1, 2);
    // Gently splay upper vertices outward so tuft feels organic & full
    const pos = plane.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      if (pos.getY(v) > 0.2) {
        pos.setZ(v, (i % 2 === 0 ? 1 : -1) * 0.14);
      }
    }
    plane.computeVertexNormals();
    plane.translate(0, 0.44, 0);
    plane.rotateY((i * Math.PI) / 3);
    parts.push(plane.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

/**
 * Player-centered dynamic streaming grass, ferns, and biome-tinted ground cover.
 * Uses a single fixed-capacity InstancedMesh that repositions deterministically on a
 * world-space grid whenever the player moves >= 1 cell, covering the entire 960x960m
 * world with lush Skyrim/ARK-style ground cover at constant memory & draw-call cost.
 */
export class DynamicGrassSystem {
  public readonly group = new THREE.Group();

  private readonly terrain: TerrainManager;
  private readonly grassMesh: THREE.InstancedMesh;
  private readonly flowerMesh: THREE.InstancedMesh;
  private readonly grassTex: THREE.CanvasTexture;
  private readonly grassMat: THREE.MeshStandardMaterial;
  private readonly flowerMat: THREE.MeshStandardMaterial;
  private readonly maxGrass: number;
  private readonly maxFlowers: number;

  private readonly uTime = { value: 0 };
  private readonly uNightFactor = { value: 0 };
  private readonly uDuskFactor = { value: 0 };

  private activeRadius = 42;
  private cellStep = 2.05;
  private lastCellX = Number.NaN;
  private lastCellZ = Number.NaN;

  // Reusable zero-GC scratch helpers
  private readonly dummy = new THREE.Object3D();
  private readonly tmpCol = new THREE.Color();

  constructor(terrain: TerrainManager, isMobile = false) {
    this.terrain = terrain;
    this.maxGrass = isMobile ? 960 : 1950;
    this.maxFlowers = isMobile ? 160 : 320;

    this.grassTex = createRichGrassTexture();
    this.grassMat = new THREE.MeshStandardMaterial({
      map: this.grassTex,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
    });

    // Wind sway + dusk/moonlight shader tinting
    this.grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = this.uTime;
      shader.uniforms.uGrassNight = this.uNightFactor;
      shader.uniforms.uGrassDusk = this.uDuskFactor;

      shader.vertexShader =
        `uniform float uGrassTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float tip = clamp(position.y * 0.9, 0.0, 1.3);
          #ifdef USE_INSTANCING
            vec2 gSeed = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          #else
            vec2 gSeed = vec2(0.0);
          #endif
          float sway = sin(uGrassTime * 1.85 + gSeed.x * 0.24 + gSeed.y * 0.18)
                     + cos(uGrassTime * 2.6 + gSeed.x * 0.41) * 0.32;
          transformed.x += sway * 0.14 * tip;
          transformed.z += sin(uGrassTime * 1.35 + gSeed.y * 0.28) * 0.08 * tip;
          `
        );

      shader.fragmentShader =
        `uniform float uGrassNight;\nuniform float uGrassDusk;\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 moonTint = mix(vec3(lum), diffuseColor.rgb, 0.35) * vec3(0.28, 0.42, 0.72);
          vec3 duskTint = diffuseColor.rgb * vec3(1.22, 0.88, 0.62);
          diffuseColor.rgb = mix(diffuseColor.rgb, duskTint, uGrassDusk * 0.68);
          diffuseColor.rgb = mix(diffuseColor.rgb, moonTint, uGrassNight * 0.88);
          `
        );
    };

    const grassGeo = createRichTuftGeo();
    this.grassMesh = new THREE.InstancedMesh(grassGeo, this.grassMat, this.maxGrass);
    this.grassMesh.frustumCulled = false;
    this.grassMesh.receiveShadow = !isMobile;
    this.grassMesh.castShadow = false;
    this.grassMesh.count = 0;

    // Subtle meadow wildflowers scattered inside lush forest/meadow pockets
    const flowerGeo = new THREE.OctahedronGeometry(0.14, 0);
    flowerGeo.scale(1.25, 0.62, 1.25);
    flowerGeo.translate(0, 0.46, 0);
    this.flowerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.52,
      metalness: 0.0,
    });
    this.flowerMesh = new THREE.InstancedMesh(flowerGeo, this.flowerMat, this.maxFlowers);
    this.flowerMesh.frustumCulled = false;
    this.flowerMesh.count = 0;

    this.group.add(this.grassMesh, this.flowerMesh);
  }

  public setQuality(tier: QualityTier3, isMobile: boolean): void {
    if (tier === 'low') {
      this.activeRadius = isMobile ? 28 : 38;
      this.cellStep = isMobile ? 2.55 : 2.25;
    } else if (tier === 'medium') {
      this.activeRadius = isMobile ? 38 : 48;
      this.cellStep = isMobile ? 2.15 : 1.95;
    } else {
      this.activeRadius = isMobile ? 48 : 62;
      this.cellStep = isMobile ? 1.95 : 1.75;
    }
    this.lastCellX = Number.NaN;
    this.lastCellZ = Number.NaN;
  }

  private rebuildAround(cx: number, cz: number): void {
    const step = this.cellStep;
    const radCells = Math.ceil(this.activeRadius / step);
    const maxDistSq = this.activeRadius * this.activeRadius;

    let gi = 0;
    let fi = 0;

    for (let dz = -radCells; dz <= radCells; dz++) {
      for (let dx = -radCells; dx <= radCells; dx++) {
        if (gi >= this.maxGrass) break;
        const gx = cx + dx;
        const gz = cz + dz;

        const r1 = hash2(gx, gz);
        const r2 = hash2b(gx, gz);
        const wx = (gx + (r1 - 0.5) * 0.92) * step;
        const wz = (gz + (r2 - 0.5) * 0.92) * step;

        const distSq = (wx - cx * step) * (wx - cx * step) + (wz - cz * step) * (wz - cz * step);
        if (distSq > maxDistSq) continue;

        // Slight natural clumping density skip
        const clump = hash2(gx * 0.37, gz * 0.37);
        if (clump < 0.14) continue;

        // Keep stone landmark floors & hollow cave interiors clean of grass poking through stone
        if (Math.hypot(wx + 38, wz + 36) < 12.2) continue; // Ancient Ruins dais
        if (Math.hypot(wx - 108, wz + 88) < 15.8) continue; // Ashen Citadel courtyard
        if (Math.hypot(wx + 228, wz + 24) < 12.0) continue; // Sun Temple
        if (Math.hypot(wx - 146, wz + 116) < 7.5) continue; // Shadow Crypt
        if (Math.hypot(wx + 68, wz + 52) < 11.5) continue; // Dark Caves
        if (Math.hypot(wx + 54, wz - 18) < 5.6) continue; // Hollow Tree West floor
        if (Math.hypot(wx - 86, wz - 48) < 5.6) continue; // Hollow Tree East floor
        if (Math.hypot(wx + 18, wz + 82) < 5.6) continue; // Hollow Tree North floor

        if (this.terrain.getPathWeight(wx, wz) > 0.38) continue;

        const wy = this.terrain.getHeightAt(wx, wz);
        if (wy < WATER_LEVEL + 0.28) continue;
        if (this.terrain.getSlopeAt(wx, wz) > 0.34) continue;

        const bw = sampleBiomeWeights(wx, wz);
        // Much sparser on harsh volcanic ash or deep sand dunes
        if (bw.volcanic > 0.55 && r1 > 0.28) continue;
        if (bw.desert > 0.62 && r2 > 0.38) continue;

        // Smooth scale fade near outer ring so grass never pops harshly
        const edgeFade = 1 - clamp((Math.sqrt(distSq) - this.activeRadius * 0.72) / (this.activeRadius * 0.28), 0, 1);
        const baseScale = (0.78 + r1 * 0.85) * (0.45 + 0.55 * edgeFade);
        const heightScale = baseScale * (0.8 + r2 * 0.62);

        this.dummy.position.set(wx, wy - 0.08, wz);
        this.dummy.rotation.set(0, r1 * Math.PI * 2, 0);
        this.dummy.scale.set(baseScale, heightScale, baseScale);
        this.dummy.updateMatrix();
        this.grassMesh.setMatrixAt(gi, this.dummy.matrix);

        // Biome-matched natural grass hue/saturation/brightness
        if (bw.frozen > 0.42) {
          this.tmpCol.setHSL(0.55, 0.16, 0.64 + r2 * 0.16);
        } else if (bw.desert > 0.42) {
          this.tmpCol.setHSL(0.11 + r1 * 0.03, 0.42, 0.52 + r2 * 0.14);
        } else if (bw.volcanic > 0.42) {
          this.tmpCol.setHSL(0.06, 0.16, 0.24 + r2 * 0.08);
        } else if (bw.swamp > 0.42) {
          this.tmpCol.setHSL(0.28 + r1 * 0.05, 0.30, 0.32 + r2 * 0.12);
        } else if (bw.mountain > 0.48) {
          this.tmpCol.setHSL(0.22 + r1 * 0.05, 0.26, 0.42 + r2 * 0.12);
        } else {
          this.tmpCol.setHSL(0.21 + r1 * 0.09, 0.36 + r2 * 0.14, 0.46 + r2 * 0.18);
        }
        this.grassMesh.setColorAt(gi, this.tmpCol);
        gi++;

        // Add meadow wildflowers in forest pockets
        if (fi < this.maxFlowers && bw.forest > 0.52 && r1 > 0.84 && edgeFade > 0.35) {
          this.dummy.position.set(wx + 0.22, wy - 0.02, wz - 0.18);
          this.dummy.rotation.set(0, r2 * Math.PI * 2, 0);
          const fs = 0.72 + r2 * 0.55;
          this.dummy.scale.set(fs, fs, fs);
          this.dummy.updateMatrix();
          this.flowerMesh.setMatrixAt(fi, this.dummy.matrix);
          if (r2 > 0.66) this.tmpCol.set('#f5d76e'); // buttercup
          else if (r2 > 0.33) this.tmpCol.set('#e8ecff'); // white moon daisy
          else this.tmpCol.set('#d59bff'); // wild lavender
          this.flowerMesh.setColorAt(fi, this.tmpCol);
          fi++;
        }
      }
    }

    this.grassMesh.count = gi;
    this.flowerMesh.count = fi;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.flowerMesh.instanceMatrix.needsUpdate = true;
    if (this.flowerMesh.instanceColor) this.flowerMesh.instanceColor.needsUpdate = true;
  }

  public update(elapsed: number, nightFactor: number, duskFactor: number, playerPos?: THREE.Vector3): void {
    this.uTime.value = clamp(elapsed, 0, 1e6);
    this.uNightFactor.value = nightFactor;
    this.uDuskFactor.value = duskFactor;

    if (!playerPos) return;
    const cx = Math.floor(playerPos.x / this.cellStep);
    const cz = Math.floor(playerPos.z / this.cellStep);
    if (cx !== this.lastCellX || cz !== this.lastCellZ) {
      this.lastCellX = cx;
      this.lastCellZ = cz;
      this.rebuildAround(cx, cz);
    }
  }

  public dispose(): void {
    this.grassTex.dispose();
    this.grassMesh.geometry.dispose();
    this.grassMat.dispose();
    this.flowerMesh.geometry.dispose();
    this.flowerMat.dispose();
  }
}
