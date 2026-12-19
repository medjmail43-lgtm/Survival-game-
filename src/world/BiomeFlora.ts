import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CircleCollider, WATER_LEVEL } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';
import { SeededRandom } from '../utils/noise';
import { sampleBiomeWeights } from './BiomeManager';

function buildBranchedCactusGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.26, 0.34, 4.1, 7);
  trunk.translate(0, 2.05, 0);
  parts.push(trunk.toNonIndexed());

  const cap = new THREE.SphereGeometry(0.26, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
  cap.translate(0, 4.1, 0);
  parts.push(cap.toNonIndexed());

  // Right arm (elbow + vertical rise)
  const rElbow = new THREE.CylinderGeometry(0.18, 0.21, 0.9, 6);
  rElbow.rotateZ(-Math.PI * 0.48);
  rElbow.translate(0.55, 2.15, 0);
  parts.push(rElbow.toNonIndexed());

  const rArm = new THREE.CylinderGeometry(0.17, 0.19, 1.45, 6);
  rArm.translate(0.95, 2.82, 0);
  parts.push(rArm.toNonIndexed());

  const rCap = new THREE.SphereGeometry(0.17, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55);
  rCap.translate(0.95, 3.55, 0);
  parts.push(rCap.toNonIndexed());

  // Left arm (slightly lower)
  const lElbow = new THREE.CylinderGeometry(0.16, 0.19, 0.82, 6);
  lElbow.rotateZ(Math.PI * 0.48);
  lElbow.translate(-0.5, 1.65, 0.08);
  parts.push(lElbow.toNonIndexed());

  const lArm = new THREE.CylinderGeometry(0.15, 0.17, 1.25, 6);
  lArm.translate(-0.86, 2.24, 0.08);
  parts.push(lArm.toNonIndexed());

  const lCap = new THREE.SphereGeometry(0.15, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55);
  lCap.translate(-0.86, 2.86, 0.08);
  parts.push(lCap.toNonIndexed());

  return mergeGeometries(parts, false)!;
}

function buildSandstoneOutcropGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number, number]> = [
    [0, 1.15, 0, 2.3, 1.15, 1.8, 0.12],
    [1.15, 0.65, 0.5, 1.35, 0.85, 1.2, -0.35],
    [-1.05, 0.85, -0.4, 1.5, 1.0, 1.3, 0.45],
    [0.2, 2.05, -0.1, 1.45, 0.55, 1.15, 0.05],
  ];
  for (const [x, y, z, sx, sy, sz, ry] of specs) {
    const slab = new THREE.DodecahedronGeometry(1.0, 1);
    const p = slab.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      // Horizontal wind-carved sandstone strata ledges
      const ledge = 1 + Math.sin(vy * 5.2) * 0.12;
      const flatTop = vy > 0.45 ? 0.68 : 1.0;
      p.setXYZ(i, vx * sx * ledge, vy * sy * flatTop, vz * sz * ledge);
    }
    slab.rotateY(ry);
    slab.translate(x, y, z);
    slab.computeVertexNormals();
    parts.push(slab.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

function buildBasaltClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Stepped hexagonal volcanic basalt column formation
  const cols: Array<[number, number, number, number, number, number]> = [
    [0, 0, 0.92, 6.8, 0.04, 0.02],
    [0.82, 0.42, 0.68, 4.9, -0.09, 0.07],
    [-0.78, 0.35, 0.64, 4.1, 0.08, 0.11],
    [0.12, -0.82, 0.6, 3.2, 0.1, -0.08],
  ];
  for (const [ox, oz, rad, h, rx, rz] of cols) {
    const hex = new THREE.CylinderGeometry(rad * 0.72, rad, h, 6, 1);
    const p = hex.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // Slanted fractured basalt top cleavage
      if (p.getY(i) > h * 0.4) {
        p.setY(i, p.getY(i) + (p.getX(i) * 0.35 - p.getZ(i) * 0.25));
      }
    }
    hex.translate(0, h * 0.5 - 0.5, 0);
    hex.rotateX(rx);
    hex.rotateZ(rz);
    hex.translate(ox, 0, oz);
    hex.computeVertexNormals();
    parts.push(hex.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

function buildIceClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const shards: Array<[number, number, number, number, number, number, number]> = [
    [0, 0, 0.85, 6.2, 0.08, -0.06, 0.2],
    [0.72, 0.25, 0.56, 4.3, 0.24, 0.28, 1.1],
    [-0.65, -0.15, 0.52, 3.6, -0.26, -0.2, 2.3],
    [0.05, -0.62, 0.42, 2.6, 0.35, -0.14, 0.8],
  ];
  for (const [ox, oz, rad, h, rx, rz, ry] of shards) {
    const shard = new THREE.CylinderGeometry(0.14, rad, h, 5, 1);
    const p = shard.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > h * 0.35) {
        p.setY(i, y + Math.abs(Math.sin(p.getX(i) * 4)) * 0.35);
      }
    }
    shard.translate(0, h * 0.45 - 0.3, 0);
    shard.rotateY(ry);
    shard.rotateX(rx);
    shard.rotateZ(rz);
    shard.translate(ox, 0, oz);
    shard.computeVertexNormals();
    parts.push(shard.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

function buildSnowPineCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers = 5;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 3.0 + f * 5.6;
    const rad = (1 - f * 0.68) * 2.95 + 0.48;
    const cone = new THREE.ConeGeometry(rad, 2.4 - f * 0.65, 8, 1);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        p.setY(i, p.getY(i) - Math.sin(a * 4 + t) * 0.16);
      }
    }
    cone.translate(0, y, 0);
    cone.rotateY(t * 0.55);
    cone.computeVertexNormals();
    parts.push(cone.toNonIndexed());
  }
  return mergeGeometries(parts, false)!;
}

/**
 * Instanced biome-specific flora & geological formations spanning all distant regions:
 * - Desert: Branched saguaro cacti & wind-carved sandstone mesa outcrops
 * - Volcanic: Multi-column hexagonal basalt spires with normal/roughness detail
 * - Frozen: Multi-shard faceted ice crystal clusters & tiered snow-laden pines
 * Built with merged geometry + GPU InstancedMesh to keep draw calls minimal on Galaxy A05s.
 */
export class BiomeFlora {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet, isMobile = false) {
    const rng = new SeededRandom(4049);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. Desert Branched Saguaro Cacti
    const cactusGeo = buildBranchedCactusGeo();
    const cactusMat = new THREE.MeshStandardMaterial({
      color: '#527340',
      roughness: 0.86,
      normalMap: textures.barkOak.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
    });
    const cactusMats: THREE.Matrix4[] = [];
    const targetCacti = isMobile ? 46 : 82;
    for (let i = 0; i < 650 && cactusMats.length < targetCacti; i++) {
      const x = rng.range(-340, -110);
      const z = rng.range(-120, 120);
      if (Math.hypot(x + 228, z + 24) < 30) continue;
      if (Math.hypot(x + 186, z - 16) < 22) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.desert < 0.42) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.8) continue;
      const s = rng.range(0.72, 1.38);
      dummy.position.set(x, y - 0.16, z);
      dummy.rotation.set(0, rng.range(0, 6.28), 0);
      dummy.scale.set(s, s * rng.range(0.85, 1.28), s);
      dummy.updateMatrix();
      cactusMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.48 * s, tag: 'cactus' });
    }
    if (cactusMats.length > 0) {
      const inst = new THREE.InstancedMesh(cactusGeo, cactusMat, cactusMats.length);
      cactusMats.forEach((m, i) => {
        inst.setMatrixAt(i, m);
        color.setHSL(rng.range(0.24, 0.3), rng.range(0.22, 0.34), rng.range(0.32, 0.46));
        inst.setColorAt(i, color);
      });
      inst.castShadow = !isMobile;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 1b. Desert Stratified Sandstone Outcrops
    const mesaGeo = buildSandstoneOutcropGeo();
    const mesaMat = new THREE.MeshStandardMaterial({
      map: textures.sandstone.map,
      normalMap: textures.sandstone.normalMap,
      roughnessMap: textures.sandstone.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      color: '#cfa97a',
    });
    const mesaMats: THREE.Matrix4[] = [];
    const targetMesas = isMobile ? 28 : 48;
    for (let i = 0; i < 550 && mesaMats.length < targetMesas; i++) {
      const x = rng.range(-350, -125);
      const z = rng.range(-125, 125);
      if (Math.hypot(x + 228, z + 24) < 34) continue;
      if (Math.hypot(x + 186, z - 16) < 26) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.desert < 0.45) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.6) continue;
      const s = rng.range(0.75, 1.85);
      dummy.position.set(x, y - 0.4, z);
      dummy.rotation.set(0, rng.range(0, 6.28), 0);
      dummy.scale.set(s, s * rng.range(0.72, 1.35), s);
      dummy.updateMatrix();
      mesaMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 1.55 * s, tag: 'sandstone_rock' });
    }
    if (mesaMats.length > 0) {
      const inst = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaMats.length);
      mesaMats.forEach((m, i) => {
        inst.setMatrixAt(i, m);
        const shade = rng.range(0.84, 1.12);
        color.setRGB(shade, shade * 0.97, shade * 0.92);
        inst.setColorAt(i, color);
      });
      inst.castShadow = !isMobile;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 2. Volcanic Multi-Column Hexagonal Basalt Spires
    const spireGeo = buildBasaltClusterGeo();
    const spireMat = new THREE.MeshStandardMaterial({
      map: textures.basalt.map,
      normalMap: textures.basalt.normalMap,
      roughnessMap: textures.basalt.roughnessMap,
      roughness: 0.72,
      metalness: 0.28,
      color: '#5a5a66',
    });
    const spireMats: THREE.Matrix4[] = [];
    const targetSpires = isMobile ? 38 : 68;
    for (let i = 0; i < 650 && spireMats.length < targetSpires; i++) {
      const x = rng.range(120, 355);
      const z = rng.range(-40, 220);
      if (Math.hypot(x - 248, z - 108) < 42) continue;
      if (Math.hypot(x - 168, z - 48) < 24) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.volcanic < 0.38) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.5) continue;
      const s = rng.range(0.7, 1.75);
      dummy.position.set(x, y - 0.35, z);
      dummy.rotation.set(rng.range(-0.12, 0.12), rng.range(0, 6.28), rng.range(-0.12, 0.12));
      dummy.scale.set(s, s * rng.range(0.7, 1.45), s);
      dummy.updateMatrix();
      spireMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 1.15 * s, tag: 'basalt' });
    }
    if (spireMats.length > 0) {
      const inst = new THREE.InstancedMesh(spireGeo, spireMat, spireMats.length);
      spireMats.forEach((m, i) => {
        inst.setMatrixAt(i, m);
        const l = rng.range(0.65, 1.05);
        color.setRGB(l * 1.04, l * 0.98, l);
        inst.setColorAt(i, color);
      });
      inst.castShadow = !isMobile;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 3. Frozen Multi-Shard Ice Crystal Clusters
    const iceGeo = buildIceClusterGeo();
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      normalMap: textures.crystalMap.normalMap,
      emissive: '#1a5674',
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.28,
    });
    const iceMats: THREE.Matrix4[] = [];
    const targetIce = isMobile ? 40 : 72;
    for (let i = 0; i < 650 && iceMats.length < targetIce; i++) {
      const x = rng.range(-180, 190);
      const z = rng.range(-365, -165);
      if (Math.hypot(x - 12, z + 252) < 42) continue;
      if (Math.hypot(x + 56, z + 288) < 24) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.frozen < 0.36) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.4) continue;
      const s = rng.range(0.68, 1.55);
      dummy.position.set(x, y - 0.25, z);
      dummy.rotation.set(rng.range(-0.14, 0.14), rng.range(0, 6.28), rng.range(-0.14, 0.14));
      dummy.scale.set(s, s * rng.range(0.75, 1.38), s);
      dummy.updateMatrix();
      iceMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.92 * s, tag: 'ice_spire' });
    }
    if (iceMats.length > 0) {
      const inst = new THREE.InstancedMesh(iceGeo, iceMat, iceMats.length);
      iceMats.forEach((m, i) => {
        inst.setMatrixAt(i, m);
        color.setHSL(rng.range(0.53, 0.58), rng.range(0.45, 0.72), rng.range(0.74, 0.92));
        inst.setColorAt(i, color);
      });
      inst.castShadow = !isMobile;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 4. Multi-Tier Frosted Snow Pines across Frozen Region
    const pineTrunkGeo = new THREE.CylinderGeometry(0.15, 0.36, 8.8, 6);
    pineTrunkGeo.translate(0, 4.4, 0);
    const pineCrownGeo = buildSnowPineCrownGeo();
    const snowTrunkMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      normalMap: textures.barkOak.normalMap,
      color: '#5a4a40',
      roughness: 0.92,
    });
    const snowCrownMat = new THREE.MeshStandardMaterial({
      color: '#cce0eb',
      roughness: 0.84,
      normalMap: textures.terrainDetail.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
    });
    const snowMats: THREE.Matrix4[] = [];
    const targetSnowPines = isMobile ? 46 : 84;
    for (let i = 0; i < 650 && snowMats.length < targetSnowPines; i++) {
      const x = rng.range(-170, 175);
      const z = rng.range(-360, -165);
      if (Math.hypot(x - 12, z + 252) < 46) continue;
      if (Math.hypot(x + 56, z + 288) < 24) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.frozen < 0.34) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.6 || terrain.getSlopeAt(x, z) > 0.35) continue;
      const s = rng.range(0.85, 1.48);
      dummy.position.set(x, y - 0.2, z);
      dummy.rotation.set(0, rng.range(0, 6.28), 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      snowMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.42 * s, tag: 'tree_pine' });
    }
    if (snowMats.length > 0) {
      const tInst = new THREE.InstancedMesh(pineTrunkGeo, snowTrunkMat, snowMats.length);
      const cInst = new THREE.InstancedMesh(pineCrownGeo, snowCrownMat, snowMats.length);
      snowMats.forEach((m, i) => {
        tInst.setMatrixAt(i, m);
        cInst.setMatrixAt(i, m);
        color.setHSL(rng.range(0.52, 0.57), rng.range(0.18, 0.32), rng.range(0.76, 0.9));
        cInst.setColorAt(i, color);
      });
      tInst.castShadow = !isMobile;
      tInst.receiveShadow = true;
      cInst.castShadow = !isMobile;
      cInst.receiveShadow = true;
      tInst.computeBoundingSphere();
      cInst.computeBoundingSphere();
      this.group.add(tInst, cInst);
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry?.dispose();
    });
  }
}
