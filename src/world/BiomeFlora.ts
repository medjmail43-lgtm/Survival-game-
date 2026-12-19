import * as THREE from 'three';
import { CircleCollider, WATER_LEVEL } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import { SeededRandom } from '../utils/noise';
import { sampleBiomeWeights } from './BiomeManager';

/**
 * Instanced biome-specific flora & geological formations spanning all distant regions:
 * - Desert: Saguaro cacti & sandstone outcrops
 * - Volcanic: Basalt rock spires & charred trunks
 * - Frozen: Frosted pine clusters & glowing ice crystal spires
 * All built with GPU InstancedMesh to keep draw calls minimal on Galaxy A05s.
 */
export class BiomeFlora {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];

  constructor(terrain: TerrainManager, isMobile = false) {
    const rng = new SeededRandom(4049);
    const dummy = new THREE.Object3D();

    // 1. Desert Saguaro Cacti
    const cactusGeo = new THREE.CylinderGeometry(0.28, 0.34, 4.2, 6);
    cactusGeo.translate(0, 2.1, 0);
    const cactusMat = new THREE.MeshStandardMaterial({ color: '#4c6e3b', roughness: 0.88 });
    const cactusMats: THREE.Matrix4[] = [];
    const targetCacti = isMobile ? 46 : 82;
    for (let i = 0; i < 650 && cactusMats.length < targetCacti; i++) {
      const x = rng.range(-340, -110);
      const z = rng.range(-120, 120);
      if (Math.hypot(x + 228, z + 24) < 28) continue;
      if (Math.hypot(x + 186, z - 16) < 22) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.desert < 0.42) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.8) continue;
      const s = rng.range(0.7, 1.45);
      dummy.position.set(x, y - 0.15, z);
      dummy.rotation.set(0, rng.range(0, 6.28), 0);
      dummy.scale.set(s, s * rng.range(0.85, 1.3), s);
      dummy.updateMatrix();
      cactusMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.45 * s, tag: 'cactus' });
    }
    if (cactusMats.length > 0) {
      const inst = new THREE.InstancedMesh(cactusGeo, cactusMat, cactusMats.length);
      cactusMats.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 2. Volcanic Basalt Spires & Obsidian Pillars
    const spireGeo = new THREE.ConeGeometry(1.1, 7.2, 5);
    spireGeo.translate(0, 3.0, 0);
    const spireMat = new THREE.MeshStandardMaterial({ color: '#1b1a1e', roughness: 0.72, metalness: 0.28 });
    const spireMats: THREE.Matrix4[] = [];
    const targetSpires = isMobile ? 42 : 76;
    for (let i = 0; i < 650 && spireMats.length < targetSpires; i++) {
      const x = rng.range(120, 355);
      const z = rng.range(-40, 220);
      if (Math.hypot(x - 248, z - 108) < 42) continue;
      if (Math.hypot(x - 168, z - 48) < 22) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.volcanic < 0.38) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.5) continue;
      const s = rng.range(0.7, 1.9);
      dummy.position.set(x, y - 0.5, z);
      dummy.rotation.set(rng.range(-0.16, 0.16), rng.range(0, 6.28), rng.range(-0.16, 0.16));
      dummy.scale.set(s, s * rng.range(0.7, 1.5), s);
      dummy.updateMatrix();
      spireMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.85 * s, tag: 'basalt' });
    }
    if (spireMats.length > 0) {
      const inst = new THREE.InstancedMesh(spireGeo, spireMat, spireMats.length);
      spireMats.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 3. Frozen Ice Crystal Spires
    const iceGeo = new THREE.ConeGeometry(0.95, 6.4, 5);
    iceGeo.translate(0, 2.8, 0);
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      emissive: '#1d5c7a',
      emissiveIntensity: 0.32,
      roughness: 0.18,
      metalness: 0.22,
    });
    const iceMats: THREE.Matrix4[] = [];
    const targetIce = isMobile ? 44 : 78;
    for (let i = 0; i < 650 && iceMats.length < targetIce; i++) {
      const x = rng.range(-180, 190);
      const z = rng.range(-365, -165);
      if (Math.hypot(x - 12, z + 252) < 42) continue;
      if (Math.hypot(x + 56, z + 288) < 22) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.frozen < 0.36) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.4) continue;
      const s = rng.range(0.7, 1.65);
      dummy.position.set(x, y - 0.3, z);
      dummy.rotation.set(rng.range(-0.2, 0.2), rng.range(0, 6.28), rng.range(-0.2, 0.2));
      dummy.scale.set(s, s * rng.range(0.75, 1.4), s);
      dummy.updateMatrix();
      iceMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.72 * s, tag: 'ice_spire' });
    }
    if (iceMats.length > 0) {
      const inst = new THREE.InstancedMesh(iceGeo, iceMat, iceMats.length);
      iceMats.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.computeBoundingSphere();
      this.group.add(inst);
    }

    // 4. Frosted Snow Pines across Frozen Region
    const pineTrunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 9.2, 6);
    pineTrunkGeo.translate(0, 4.6, 0);
    const pineCrownGeo = new THREE.ConeGeometry(2.6, 8.2, 7);
    pineCrownGeo.translate(0, 7.2, 0);
    const snowTrunkMat = new THREE.MeshStandardMaterial({ color: '#45362c', roughness: 0.92 });
    const snowCrownMat = new THREE.MeshStandardMaterial({ color: '#c4dce8', roughness: 0.85 });
    const snowMats: THREE.Matrix4[] = [];
    const targetSnowPines = isMobile ? 48 : 88;
    for (let i = 0; i < 650 && snowMats.length < targetSnowPines; i++) {
      const x = rng.range(-170, 175);
      const z = rng.range(-360, -165);
      if (Math.hypot(x - 12, z + 252) < 46) continue;
      if (Math.hypot(x + 56, z + 288) < 24) continue;
      const bw = sampleBiomeWeights(x, z);
      if (bw.frozen < 0.34) continue;
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.6 || terrain.getSlopeAt(x, z) > 0.35) continue;
      const s = rng.range(0.85, 1.5);
      dummy.position.set(x, y - 0.2, z);
      dummy.rotation.set(0, rng.range(0, 6.28), 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      snowMats.push(dummy.matrix.clone());
      this.colliders.push({ x, z, radius: 0.4 * s, tag: 'tree_pine' });
    }
    if (snowMats.length > 0) {
      const tInst = new THREE.InstancedMesh(pineTrunkGeo, snowTrunkMat, snowMats.length);
      const cInst = new THREE.InstancedMesh(pineCrownGeo, snowCrownMat, snowMats.length);
      snowMats.forEach((m, i) => {
        tInst.setMatrixAt(i, m);
        cInst.setMatrixAt(i, m);
      });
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
