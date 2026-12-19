import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CircleCollider, WATER_LEVEL, WORLD_LOCATIONS } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';
import { SeededRandom, clamp } from '../utils/noise';
import { sampleBiomeWeights } from './BiomeManager';
import type { QualityTier3 } from '../graphics/types';
import { grassDistanceMeters } from '../graphics/QualityPresets';

interface WindUniformRef {
  uTime: { value: number };
  uNightFactor: { value: number };
  uDuskFactor: { value: number };
  uSunColor: { value: THREE.Color };
}

function injectWindSway(mat: THREE.MeshStandardMaterial, uniformRef: WindUniformRef, strength: number): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uniformRef.uTime;
    shader.uniforms.uWindStrength = { value: strength };
    shader.uniforms.uNightFactor = uniformRef.uNightFactor;
    shader.uniforms.uDuskFactor = uniformRef.uDuskFactor;
    shader.uniforms.uAtmoSun = uniformRef.uSunColor;

    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindStrength;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float heightFactor = clamp(position.y * 0.35, 0.0, 1.8);
        #ifdef USE_INSTANCING
          vec3 worldSeed = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        #else
          vec3 worldSeed = vec3(0.0);
        #endif
        float gust = sin(uWindTime * 1.45 + worldSeed.x * 0.25 + worldSeed.z * 0.21)
                   + cos(uWindTime * 2.15 + position.x * 0.6) * 0.35;
        transformed.x += gust * uWindStrength * heightFactor;
        transformed.z += sin(uWindTime * 1.15 + worldSeed.z * 0.3) * uWindStrength * 0.55 * heightFactor;
        `
      );

    // Ensure foliage responds dramatically and realistically to night moonlight & golden morning sun
    shader.fragmentShader =
      `uniform float uNightFactor;\nuniform float uDuskFactor;\nuniform vec3 uAtmoSun;\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // Mute green saturation and shift cool indigo under moonlight
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 moonLeaf = mix(vec3(lum), diffuseColor.rgb, 0.35) * vec3(0.32, 0.44, 0.72);
        vec3 duskLeaf = diffuseColor.rgb * mix(vec3(1.0), vec3(1.22, 0.92, 0.66), 0.58);
        diffuseColor.rgb = mix(diffuseColor.rgb, duskLeaf, uDuskFactor * 0.72);
        diffuseColor.rgb = mix(diffuseColor.rgb, moonLeaf, uNightFactor * 0.88);
        `
      );
  };
}

function buildOakTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Tapered main trunk with gentle organic curve
  const trunk = new THREE.CylinderGeometry(0.28, 0.56, 6.2, 8, 4);
  trunk.translate(0, 3.1, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const flare = y < 1.2 ? Math.pow(1 - y / 1.2, 2) * 0.32 : 0;
    const angle = Math.atan2(tp.getZ(i), tp.getX(i));
    const rootRib = flare * (0.65 + 0.35 * Math.sin(angle * 5));
    const sway = Math.sin(y * 0.42) * 0.16;
    tp.setXYZ(i, tp.getX(i) + Math.cos(angle) * rootRib + sway, y, tp.getZ(i) + Math.sin(angle) * rootRib);
  }
  trunk.computeVertexNormals();
  parts.push(trunk.toNonIndexed());

  // 4 diverging upper limbs for realistic silhouette
  const branchSpecs: Array<[number, number, number, number]> = [
    [0.62, 0.2, 3.6, 2.7],
    [0.58, 2.2, 4.1, 2.5],
    [0.55, 3.9, 3.8, 2.6],
    [0.48, 5.2, 4.5, 2.1],
  ];
  for (const [tilt, yaw, by, len] of branchSpecs) {
    const b = new THREE.CylinderGeometry(0.11, 0.21, len, 6, 1);
    b.translate(0, len * 0.5, 0);
    b.rotateZ(tilt);
    b.rotateY(yaw);
    b.translate(0, by, 0);
    parts.push(b.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

function buildOakCanopyGeo(): THREE.BufferGeometry {
  // Multi-angle alpha-tested botanical leaf cards clustered around limb tips
  const parts: THREE.BufferGeometry[] = [];
  const centers: Array<[number, number, number, number]> = [
    [0, 6.9, 0, 4.1],
    [1.8, 5.7, 0.5, 3.3],
    [-1.4, 5.8, -1.2, 3.2],
    [-0.9, 6.1, 1.7, 3.0],
    [0.9, 6.5, -1.5, 2.9],
    [0.2, 7.8, 0.1, 2.7],
  ];
  for (const [cx, cy, cz, size] of centers) {
    for (let k = 0; k < 3; k++) {
      const plane = new THREE.PlaneGeometry(size, size);
      plane.rotateX(k === 0 ? 0.28 : k === 1 ? -0.32 : Math.PI * 0.36);
      plane.rotateY((k * Math.PI) / 3 + cx * 0.4);
      plane.translate(cx, cy, cz);
      parts.push(plane.toNonIndexed());
    }
  }
  return mergeGeometries(parts, false)!;
}

function buildPineTrunkGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.14, 0.38, 10.6, 7, 2);
  trunk.translate(0, 5.3, 0);
  return trunk.toNonIndexed();
}

function buildPineCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 3.2 + f * 6.8;
    const rad = (1 - f * 0.72) * 3.15 + 0.55;
    const cone = new THREE.ConeGeometry(rad, 2.55 - f * 0.85, 8, 1, true);
    // Subtle drooping organic edge
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        p.setY(i, p.getY(i) - Math.sin(a * 4 + t) * 0.18);
      }
    }
    cone.computeVertexNormals();
    cone.translate(0, y, 0);
    cone.rotateY(t * 0.65);
    parts.push(cone.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

function buildBirchTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.14, 0.27, 7.6, 7, 3);
  trunk.translate(0, 3.8, 0);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) + Math.sin(y * 0.55) * 0.18);
  }
  trunk.computeVertexNormals();
  parts.push(trunk.toNonIndexed());
  return mergeGeometries(parts, false)!;
}

function buildBirchCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const centers: Array<[number, number, number, number]> = [
    [0, 7.2, 0, 3.1],
    [0.9, 6.2, 0.6, 2.5],
    [-0.85, 6.4, -0.5, 2.6],
    [0.1, 8.2, -0.1, 2.3],
  ];
  for (const [cx, cy, cz, size] of centers) {
    for (let k = 0; k < 2; k++) {
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateX(k === 0 ? 0.25 : -0.35);
      card.rotateY(k * 1.1 + cz);
      card.translate(cx, cy, cz);
      parts.push(card.toNonIndexed());
    }
  }
  return mergeGeometries(parts, false)!;
}

function buildBoulderGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const tmpCol = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    // Crisp faceted angular rock ridges + horizontal stratification ledges
    const ridge1 = Math.abs(Math.sin(x * 2.8 + z * 2.1));
    const ridge2 = Math.abs(Math.cos(z * 3.1 - y * 2.3));
    const strata = Math.sin(y * 6.2 + ridge1 * 1.4) * 0.065;
    const disp = 0.72 + (1 - ridge1) * 0.19 + (1 - ridge2) * 0.14 + strata;
    // Slightly flatten rock base so boulders sit heavily grounded
    const yScale = y < -0.25 ? 0.56 : 0.78;
    const ny = y * disp * yScale;
    p.setXYZ(i, x * disp * 1.22, ny, z * disp * 1.04);

    // Baked crevice darkening + subtle mossy top tint for strong natural contrast
    const ao = clamp(0.62 + (ny + 0.5) * 0.42 - ridge1 * 0.16, 0.42, 1.04);
    const topMoss = clamp((y - 0.35) * 1.6, 0, 1) * 0.28;
    tmpCol.setRGB(
      ao * (1 - topMoss) + ao * 0.62 * topMoss,
      ao * (1 - topMoss) + ao * 0.85 * topMoss,
      ao * (1 - topMoss) + ao * 0.52 * topMoss
    );
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildGrassTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(0.95, 0.72);
    p.translate(0, 0.34, 0);
    p.rotateY((i * Math.PI) / 3);
    parts.push(p.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

function buildGrassBladeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const rng = new SeededRandom(551);
  for (let i = 0; i < 16; i++) {
    const bx = 14 + (i / 15) * 100 + rng.range(-4, 4);
    const topX = bx + rng.range(-20, 20);
    const topY = rng.range(10, 56);
    const w = rng.range(4, 7.5);
    const grad = ctx.createLinearGradient(bx, 128, topX, topY);
    grad.addColorStop(0, '#3a4a25');
    grad.addColorStop(0.55, '#6d8a3f');
    grad.addColorStop(1, '#9ab55c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, 128);
    ctx.quadraticCurveTo((bx + topX) * 0.5 - w * 0.3, (128 + topY) * 0.5, topX, topY);
    ctx.quadraticCurveTo((bx + topX) * 0.5 + w * 0.3, (128 + topY) * 0.5, bx + w * 0.5, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class VegetationManager {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];
  private readonly windUniform: WindUniformRef = {
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
    uDuskFactor: { value: 0 },
    uSunColor: { value: new THREE.Color('#ffd39a') },
  };
  private readonly extraTextures: THREE.Texture[] = [];
  private mushMat: THREE.MeshStandardMaterial | null = null;
  private flowerMat: THREE.MeshStandardMaterial | null = null;
  private readonly detailGroups: Array<{ mesh: THREE.Object3D; cx: number; cz: number; maxDistSq: number; baseDistSq: number }> = [];
  private grassDistScale = 1.0;

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet, isMobile = false) {
    const rng = new SeededRandom(2026);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const isReserved = (x: number, z: number, margin = 0): boolean => {
      // Starting clearing
      if (Math.hypot(x - 0, z - 18) < 9.5 + margin) return true;
      // Ancient Ruins plateau
      if (Math.hypot(x + 38, z + 36) < 16.5 + margin) return true;
      // Dark Caves entrance corridor & grotto interior
      if (Math.hypot(x + 68, z + 52) < 19.5 + margin) return true;
      // Mountain Lookout beacon pad
      if (Math.hypot(x - 34, z + 74) < 7.8 + margin) return true;
      // Ashen Citadel Castle plateau
      if (Math.hypot(x - 108, z + 88) < 26 + margin) return true;
      // Dragon Nests (Elder Wyrm Roost & Emberwing Nest)
      if (Math.hypot(x + 148, z + 136) < 22 + margin) return true;
      if (Math.hypot(x - 168, z - 48) < 20 + margin) return true;
      // Remote villages (Oakhaven Hamlet, Duneward Outpost, Frostwatch)
      if (Math.hypot(x - 38, z - 62) < 22 + margin) return true;
      if (Math.hypot(x + 148, z - 22) < 21 + margin) return true;
      if (Math.hypot(x - 18, z + 168) < 21 + margin) return true;
      // Giant Hollow Ancient Trees (root cave entrances stay clear!)
      if (Math.hypot(x + 54, z - 18) < 15.5 + margin) return true;
      if (Math.hypot(x - 86, z - 48) < 15.5 + margin) return true;
      if (Math.hypot(x + 18, z + 82) < 15.5 + margin) return true;
      // Ruined watchtowers & road shrines
      if (Math.hypot(x + 16, z - 48) < 7.5 + margin) return true;
      if (Math.hypot(x - 68, z + 46) < 7.5 + margin) return true;
      // Whispering Swamp deep marsh center (uses custom deadwood snags)
      if (Math.hypot(x + 102, z - 88) < 34) return true;
      // Keep Desert, Volcanic, and Frozen regions distinct from lush forest trees
      const bw = sampleBiomeWeights(x, z);
      if (bw.desert > 0.36 || bw.volcanic > 0.36 || bw.frozen > 0.36) return true;
      // Crystal Lake dock
      if (x > 24 && x < 39 && z > 8 && z < 16) return true;
      // Keep dirt footpaths walkable
      if (terrain.getPathWeight(x, z) > 0.32) return true;
      return false;
    };

    // Materials
    const oakBarkMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      normalMap: textures.barkOak.normalMap,
      roughnessMap: textures.barkOak.roughnessMap,
      roughness: 0.94,
    });
    const birchBarkMat = new THREE.MeshStandardMaterial({
      map: textures.barkBirch.map,
      normalMap: textures.barkBirch.normalMap,
      roughness: 0.85,
    });
    const oakLeafMat = new THREE.MeshStandardMaterial({
      map: textures.leafCluster,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
      color: '#546b3e',
    });
    injectWindSway(oakLeafMat, this.windUniform, 0.14);

    const birchLeafMat = new THREE.MeshStandardMaterial({
      map: textures.leafCluster,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
      color: '#7f8f4b',
    });
    injectWindSway(birchLeafMat, this.windUniform, 0.16);

    const pineMat = new THREE.MeshStandardMaterial({
      map: textures.pineBranch,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
      color: '#2b473a',
    });
    injectWindSway(pineMat, this.windUniform, 0.09);

    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.stoneMoss.map,
      normalMap: textures.stoneMoss.normalMap,
      roughnessMap: textures.stoneMoss.roughnessMap,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.05,
      color: '#a3a7a2',
    });

    // 1. Place Ancient Oaks across the expanded Enchanted Forest
    const oakTarget = isMobile ? 105 : 155;
    const oakMatrices: THREE.Matrix4[] = [];
    const oakColors: THREE.Color[] = [];
    for (let i = 0; i < 950 && oakMatrices.length < oakTarget; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(10, 158);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (isReserved(x, z, 2.2)) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.95 || y > 13.0) continue;
      if (terrain.getSlopeAt(x, z) > 0.25) continue;
      if (this.isTooClose(x, z, 5.4)) continue;

      const s = rng.range(0.84, 1.42);
      dummy.position.set(x, y - 0.18, z);
      dummy.rotation.set(rng.range(-0.03, 0.03), rng.range(0, Math.PI * 2), rng.range(-0.03, 0.03));
      dummy.scale.set(s, s * rng.range(0.92, 1.18), s);
      dummy.updateMatrix();
      oakMatrices.push(dummy.matrix.clone());
      oakColors.push(new THREE.Color().setHSL(rng.range(0.22, 0.29), rng.range(0.20, 0.34), rng.range(0.38, 0.54)));
      this.colliders.push({ x, z, radius: 0.56 * s, tag: 'tree_oak' });
    }
    this.addInstancedPair(buildOakTrunkGeo(), oakBarkMat, buildOakCanopyGeo(), oakLeafMat, oakMatrices, oakColors, !isMobile);

    // 2. Place Mountain Pines across slopes, high ridges & outer valley rim
    const pineTarget = isMobile ? 155 : 225;
    const pineMatrices: THREE.Matrix4[] = [];
    const pineColors: THREE.Color[] = [];
    for (let i = 0; i < 1400 && pineMatrices.length < pineTarget; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(30, 206);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (isReserved(x, z, 1.8)) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 2.2 || y > 26.5) continue;
      if (terrain.getSlopeAt(x, z) > 0.38) continue;
      if (this.isTooClose(x, z, 4.8)) continue;

      const s = rng.range(0.85, 1.68);
      dummy.position.set(x, y - 0.22, z);
      dummy.rotation.set(rng.range(-0.025, 0.025), rng.range(0, Math.PI * 2), rng.range(-0.025, 0.025));
      dummy.scale.set(s * rng.range(0.92, 1.08), s, s * rng.range(0.92, 1.08));
      dummy.updateMatrix();
      pineMatrices.push(dummy.matrix.clone());
      pineColors.push(new THREE.Color().setHSL(rng.range(0.36, 0.43), rng.range(0.18, 0.30), rng.range(0.32, 0.46)));
      this.colliders.push({ x, z, radius: 0.42 * s, tag: 'tree_pine' });
    }
    this.addInstancedPair(buildPineTrunkGeo(), oakBarkMat, buildPineCanopyGeo(), pineMat, pineMatrices, pineColors, !isMobile);

    // 3. Place graceful Silver Birches near meadows & lake shoreline
    const birchTarget = isMobile ? 42 : 64;
    const birchMatrices: THREE.Matrix4[] = [];
    const birchColors: THREE.Color[] = [];
    for (let i = 0; i < 650 && birchMatrices.length < birchTarget; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(11, 134);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (isReserved(x, z, 1.6)) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.65 || y > 9.0) continue;
      if (terrain.getSlopeAt(x, z) > 0.2) continue;
      if (this.isTooClose(x, z, 4.4)) continue;

      const s = rng.range(0.85, 1.28);
      dummy.position.set(x, y - 0.14, z);
      dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      birchMatrices.push(dummy.matrix.clone());
      birchColors.push(new THREE.Color().setHSL(rng.range(0.13, 0.22), rng.range(0.28, 0.42), rng.range(0.46, 0.62)));
      this.colliders.push({ x, z, radius: 0.36 * s, tag: 'tree_birch' });
    }
    this.addInstancedPair(buildBirchTrunkGeo(), birchBarkMat, buildBirchCanopyGeo(), birchLeafMat, birchMatrices, birchColors, !isMobile);

    // 4. Sculpted Boulders & underwater lakebed rocks
    const rockTarget = isMobile ? 88 : 132;
    const rockGeo = buildBoulderGeo();
    const rockMatrices: THREE.Matrix4[] = [];
    const rockColors: THREE.Color[] = [];
    for (let i = 0; i < 650 && rockMatrices.length < rockTarget; i++) {
      const x = rng.range(-175, 175);
      const z = rng.range(-175, 175);
      if (Math.hypot(x, z - 18) < 8) continue;
      if (Math.hypot(x + 38, z + 36) < 14) continue;
      if (Math.hypot(x + 68, z + 52) < 14) continue;
      if (Math.hypot(x - 108, z + 88) < 22) continue;
      if (Math.hypot(x + 148, z + 136) < 18) continue;
      if (Math.hypot(x - 168, z - 48) < 17) continue;
      if (Math.hypot(x - 38, z - 62) < 22) continue;
      if (Math.hypot(x + 148, z - 22) < 21) continue;
      if (Math.hypot(x - 18, z + 168) < 21) continue;
      if (Math.hypot(x + 54, z - 18) < 15.5) continue;
      if (Math.hypot(x - 86, z - 48) < 15.5) continue;
      if (Math.hypot(x + 18, z + 82) < 15.5) continue;
      if (terrain.getPathWeight(x, z) > 0.3) continue;
      const y = terrain.getHeightAt(x, z);
      const sx = rng.range(0.65, 2.55);
      const sy = rng.range(0.55, 1.75);
      const sz = rng.range(0.65, 2.4);
      dummy.position.set(x, y - sy * 0.22, z);
      dummy.rotation.set(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6));
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
      const l = rng.range(0.42, 0.62);
      rockColors.push(new THREE.Color(l, l * 1.01, l * 1.03));
      if (y > WATER_LEVEL - 0.6) {
        this.colliders.push({ x, z, radius: Math.max(sx, sz) * 0.78, tag: 'rock' });
      }
    }
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockMatrices.length);
    for (let i = 0; i < rockMatrices.length; i++) {
      rockMesh.setMatrixAt(i, rockMatrices[i]);
      rockMesh.setColorAt(i, rockColors[i]);
    }
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    rockMesh.computeBoundingSphere();
    this.group.add(rockMesh);

    // 5. Grass & Fern ground cover (pass-through, wind-animated)
    const grassTex = buildGrassBladeTexture();
    this.extraTextures.push(grassTex);
    const grassMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.9,
    });
    injectWindSway(grassMat, this.windUniform, 0.22);

    const grassGeo = buildGrassTuftGeo();
    const grassCount = isMobile ? 420 : 840;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    let gi = 0;
    for (let attempt = 0; attempt < 2400 && gi < grassCount; attempt++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(2.5, 86);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r + 8;
      if (terrain.getPathWeight(x, z) > 0.42) continue;
      if (Math.hypot(x + 38, z + 36) < 12.2) continue;
      if (Math.hypot(x + 68, z + 52) < 12) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.32 || y > 13.5) continue;
      if (terrain.getSlopeAt(x, z) > 0.28) continue;

      const s = rng.range(0.75, 1.55);
      dummy.position.set(x, y - 0.06, z);
      dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
      dummy.scale.set(s, s * rng.range(0.75, 1.3), s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gi, dummy.matrix);
      color.setHSL(rng.range(0.22, 0.31), rng.range(0.28, 0.46), rng.range(0.42, 0.65));
      grassInst.setColorAt(gi, color);
      gi++;
    }
    grassInst.count = gi;
    grassInst.receiveShadow = !isMobile;
    grassInst.computeBoundingSphere();
    this.group.add(grassInst);
    this.detailGroups.push({ mesh: grassInst, cx: 0, cz: 8, maxDistSq: 118 * 118, baseDistSq: 118 * 118 });

    // 6. Bioluminescent Forest Mushrooms & Magical Moon-Blooms
    this.buildGlowingFlora(terrain, rng);

    // 7. Fallen Mossy Logs scattered naturally in Enchanted Forest
    const logGeo = new THREE.CylinderGeometry(0.28, 0.36, 4.4, 8);
    logGeo.rotateZ(Math.PI * 0.5);
    const logCoords: Array<[number, number, number]> = [
      [-10.5, 22.0, 0.6],
      [12.0, 26.5, -0.45],
      [-18.0, 4.5, 1.1],
      [6.5, -18.5, 0.3],
      [-8.5, -24.0, -0.8],
    ];
    for (const [lx, lz, rot] of logCoords) {
      const ly = terrain.getHeightAt(lx, lz);
      const log = new THREE.Mesh(logGeo, oakBarkMat);
      log.position.set(lx, ly + 0.14, lz);
      log.rotation.y = rot;
      log.castShadow = true;
      log.receiveShadow = true;
      this.group.add(log);
    }

    // 8. Shoreline Reeds around The Crystal Lake
    const reedGeo = new THREE.CylinderGeometry(0.025, 0.04, 1.55, 5);
    reedGeo.translate(0, 0.72, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: '#4c6d3c', roughness: 0.88 });
    injectWindSway(reedMat, this.windUniform, 0.18);
    const reedMatrices: THREE.Matrix4[] = [];
    for (let i = 0; i < 420 && reedMatrices.length < 180; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(16, 36);
      const x = WORLD_LOCATIONS[1].x + Math.cos(a) * r;
      const z = WORLD_LOCATIONS[1].z + Math.sin(a) * r * 0.88;
      const y = terrain.getHeightAt(x, z);
      if (y > WATER_LEVEL - 0.55 && y < WATER_LEVEL + 0.42) {
        dummy.position.set(x, y - 0.08, z);
        dummy.rotation.set(rng.range(-0.1, 0.1), rng.range(0, Math.PI * 2), rng.range(-0.1, 0.1));
        dummy.scale.set(1, rng.range(0.7, 1.35), 1);
        dummy.updateMatrix();
        reedMatrices.push(dummy.matrix.clone());
      }
    }
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedMatrices.length);
    for (let i = 0; i < reedMatrices.length; i++) reedInst.setMatrixAt(i, reedMatrices[i]);
    reedInst.computeBoundingSphere();
    this.group.add(reedInst);
    this.detailGroups.push({ mesh: reedInst, cx: 52, cz: 12, maxDistSq: 86 * 86, baseDistSq: 86 * 86 });
  }

  private buildGlowingFlora(terrain: TerrainManager, rng: SeededRandom): void {
    const capGeo = new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const stemGeo = new THREE.CylinderGeometry(0.04, 0.055, 0.28, 6);
    stemGeo.translate(0, 0.14, 0);
    capGeo.translate(0, 0.24, 0);
    const mushGeo = mergeGeometries([stemGeo.toNonIndexed(), capGeo.toNonIndexed()], false)!;
    const mushMat = new THREE.MeshStandardMaterial({
      color: '#9bf8ff',
      emissive: '#35d0e8',
      emissiveIntensity: 0.7,
      roughness: 0.35,
    });
    this.mushMat = mushMat;

    const flowerGeo = new THREE.OctahedronGeometry(0.16, 1);
    flowerGeo.scale(1.2, 0.65, 1.2);
    flowerGeo.translate(0, 0.32, 0);
    const flowerMat = new THREE.MeshStandardMaterial({
      color: '#dfb0ff',
      emissive: '#9b5cf0',
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    this.flowerMat = flowerMat;

    const dummy = new THREE.Object3D();
    const mushInst = new THREE.InstancedMesh(mushGeo, mushMat, 68);
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, 54);
    let mi = 0;
    let fi = 0;
    for (let i = 0; i < 400 && (mi < 68 || fi < 54); i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(5, 68);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r + 6;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.45 || y > 9.5) continue;
      if (terrain.getPathWeight(x, z) > 0.35) continue;
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
      if (mi < 68 && i % 2 === 0) {
        dummy.scale.setScalar(rng.range(0.75, 1.45));
        dummy.updateMatrix();
        mushInst.setMatrixAt(mi++, dummy.matrix);
      } else if (fi < 54) {
        dummy.scale.setScalar(rng.range(0.7, 1.35));
        dummy.updateMatrix();
        flowerInst.setMatrixAt(fi++, dummy.matrix);
      }
    }
    mushInst.count = mi;
    flowerInst.count = fi;
    mushInst.computeBoundingSphere();
    flowerInst.computeBoundingSphere();
    this.group.add(mushInst, flowerInst);
    this.detailGroups.push(
      { mesh: mushInst, cx: 0, cz: 6, maxDistSq: 96 * 96, baseDistSq: 96 * 96 },
      { mesh: flowerInst, cx: 0, cz: 6, maxDistSq: 96 * 96, baseDistSq: 96 * 96 }
    );
  }

  private addInstancedPair(
    trunkGeo: THREE.BufferGeometry,
    trunkMat: THREE.Material,
    canopyGeo: THREE.BufferGeometry,
    canopyMat: THREE.Material,
    matrices: THREE.Matrix4[],
    colors: THREE.Color[],
    castShadow: boolean
  ): void {
    if (matrices.length === 0) return;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, matrices.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      trunks.setMatrixAt(i, matrices[i]);
      canopies.setMatrixAt(i, matrices[i]);
      canopies.setColorAt(i, colors[i]);
    }
    trunks.castShadow = castShadow;
    trunks.receiveShadow = true;
    canopies.castShadow = castShadow;
    canopies.receiveShadow = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.group.add(trunks, canopies);
  }

  private isTooClose(x: number, z: number, minDist: number): boolean {
    const minSq = minDist * minDist;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  }

  public update(
    elapsed: number,
    nightFactor = 0,
    duskFactor = 0,
    sunColor?: THREE.Color,
    playerPos?: THREE.Vector3
  ): void {
    this.windUniform.uTime.value = clamp(elapsed, 0, 1e6);
    this.windUniform.uNightFactor.value = nightFactor;
    this.windUniform.uDuskFactor.value = duskFactor;
    if (sunColor) {
      this.windUniform.uSunColor.value.copy(sunColor);
    }
    // Glowing mushrooms & moon-blooms shine brighter at dusk/night, subtle in daytime
    if (this.mushMat) {
      this.mushMat.emissiveIntensity = 0.25 + duskFactor * 0.55 + nightFactor * 1.55;
    }
    if (this.flowerMat) {
      this.flowerMat.emissiveIntensity = 0.2 + duskFactor * 0.45 + nightFactor * 1.35;
    }
    // Hide distant ground-cover groups (grass, reeds, mushrooms, flowers) when far away
    if (playerPos) {
      for (const dg of this.detailGroups) {
        const dSq = (dg.cx - playerPos.x) * (dg.cx - playerPos.x) + (dg.cz - playerPos.z) * (dg.cz - playerPos.z);
        dg.mesh.visible = dSq < dg.baseDistSq * this.grassDistScale;
      }
    }
  }

  public setQualitySettings(grassTier: QualityTier3): void {
    const meters = grassDistanceMeters(grassTier);
    this.grassDistScale = Math.pow(meters / 92, 2);
  }

  public dispose(): void {
    for (const tex of this.extraTextures) tex.dispose();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
