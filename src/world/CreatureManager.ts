import * as THREE from 'three';
import { ItemId, WATER_LEVEL } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import { SeededRandom } from '../utils/noise';

export type CreatureKind =
  | 'wolf'
  | 'bear'
  | 'bat'
  | 'skeleton'
  | 'viper'
  | 'night_stalker'
  | 'ash_guardian'
  | 'elder_dragon';

export interface ActiveCreature {
  id: number;
  kind: CreatureKind;
  name: string;
  mesh: THREE.Group;
  legs: THREE.Object3D[];
  bodyMats: THREE.MeshStandardMaterial[];
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  patrolTarget: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  hitFlash: number;
  alive: boolean;
  respawnTimer: number;
  flying: boolean;
  hostile: boolean;
  drops: Array<{ id: ItemId; amount: number }>;
  walkPhase: number;
}

function createWingMembraneGeometry(span: number, chord: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(span * 0.38, chord * 0.38, span * 0.72, chord * 0.24);
  shape.lineTo(span, -chord * 0.05);
  shape.quadraticCurveTo(span * 0.76, -chord * 0.48, span * 0.62, -chord * 0.72);
  shape.quadraticCurveTo(span * 0.44, -chord * 0.42, span * 0.34, -chord * 0.68);
  shape.quadraticCurveTo(span * 0.16, -chord * 0.44, 0, -chord * 0.56);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 5);
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Biome-linked wildlife & fantasy ecology:
 * - Composite multi-part silhouettes with material contrast (fur, bone, scales, iron, glowing eyes).
 * - Heavy AI and animation updates are distance-gated for Galaxy A05s stability.
 */
export class CreatureManager {
  public readonly group = new THREE.Group();
  public readonly creatures: ActiveCreature[] = [];

  private readonly terrain: TerrainManager;
  private readonly rng = new SeededRandom(9944);
  private nextId = 1;

  constructor(terrain: TerrainManager) {
    this.terrain = terrain;

    // Common Forest & Mountain Wolves
    const wolves: Array<[number, number]> = [
      [-18, 28], [26, -12], [28, -58], [-44, 18], [4, -52], [18, -162],
    ];
    for (const [x, z] of wolves) this.spawnCreature('wolf', x, z);

    // Timber Bears patrolling deeper woods & highlands
    for (const [x, z] of [[-52, 42], [72, -52], [-18, -98]] as Array<[number, number]>) {
      this.spawnCreature('bear', x, z);
    }

    // Cave Bats roosting inside Dark Caves & Glacier Maw
    for (const [x, z] of [[-66, -50], [-71, -53], [-54, -286], [-59, -290]] as Array<[number, number]>) {
      this.spawnCreature('bat', x, z);
    }

    // Desert Vipers in the Sunbaked Barrens
    for (const [x, z] of [[-196, 8], [-216, -8], [-242, -32]] as Array<[number, number]>) {
      this.spawnCreature('viper', x, z);
    }

    // Skeleton Warriors inhabiting Ashen Citadel & Shadow Crypt
    for (const [x, z] of [[104, -84], [112, -92], [144, -112], [149, -119]] as Array<[number, number]>) {
      this.spawnCreature('skeleton', x, z);
    }

    // Night Stalkers in Whispering Swamp & deep woods
    for (const [x, z] of [[-96, 82], [-108, 94], [-34, -24]] as Array<[number, number]>) {
      this.spawnCreature('night_stalker', x, z);
    }

    // Ash Wyrmlings at Dragon Nests & Volcanic Caldera
    for (const [x, z] of [[168, 48], [228, 96], [264, 118]] as Array<[number, number]>) {
      this.spawnCreature('ash_guardian', x, z);
    }

    // Rare Ancient Elder Dragon circling high above Elder Wyrm Roost (-148, -136)
    this.spawnCreature('elder_dragon', -148, -136);

    // Guardians inside & outside the 3 Giant Hollow Ancient Trees and remote village outskirts
    this.spawnCreature('night_stalker', -55, 19); // Elder Hollow Oak guardian
    this.spawnCreature('bat', -53, 17);
    this.spawnCreature('skeleton', 87, 49); // Heartwood Cavern guardian
    this.spawnCreature('bat', 85, 47);
    this.spawnCreature('skeleton', -19, -81); // Crownroot Hollow guardian
    this.spawnCreature('wolf', 48, 74); // Oakhaven Hamlet outskirts
    this.spawnCreature('viper', -138, 34); // Duneward Outpost outskirts
    this.spawnCreature('wolf', 32, -176); // Frostwatch outskirts
  }

  private spawnCreature(kind: CreatureKind, x: number, z: number): void {
    const baseY = Math.max(this.terrain.getHeightAt(x, z), WATER_LEVEL + 0.1);
    const y = kind === 'bat' ? baseY + 2.8 : kind === 'elder_dragon' ? baseY + 14.0 : baseY;
    const built = this.buildModel(kind);
    built.mesh.position.set(x, y, z);
    this.group.add(built.mesh);

    const cfg: Record<CreatureKind, { name: string; hp: number; speed: number; dmg: number; flying: boolean; hostile: boolean; drops: Array<{ id: ItemId; amount: number }> }> = {
      wolf: { name: 'Grey Wolf', hp: 42, speed: 4.5, dmg: 7, flying: false, hostile: true, drops: [{ id: 'meat', amount: 1 }, { id: 'hide', amount: 1 }] },
      bear: { name: 'Timber Bear', hp: 85, speed: 3.1, dmg: 13, flying: false, hostile: true, drops: [{ id: 'meat', amount: 3 }, { id: 'hide', amount: 2 }] },
      bat: { name: 'Cave Bat', hp: 22, speed: 4.2, dmg: 4, flying: true, hostile: true, drops: [{ id: 'bone', amount: 1 }] },
      viper: { name: 'Sand Viper', hp: 34, speed: 3.6, dmg: 8, flying: false, hostile: true, drops: [{ id: 'meat', amount: 1 }, { id: 'bone', amount: 1 }] },
      skeleton: { name: 'Crypt Skeleton', hp: 62, speed: 2.9, dmg: 11, flying: false, hostile: true, drops: [{ id: 'bone', amount: 2 }, { id: 'crystal', amount: 1 }] },
      night_stalker: { name: 'Night Stalker', hp: 58, speed: 4.6, dmg: 10, flying: false, hostile: true, drops: [{ id: 'meat', amount: 2 }, { id: 'hide', amount: 1 }] },
      ash_guardian: { name: 'Ash Wyrmling', hp: 96, speed: 3.3, dmg: 15, flying: false, hostile: true, drops: [{ id: 'dragon_ember', amount: 1 }, { id: 'obsidian', amount: 1 }] },
      elder_dragon: { name: 'Elder Wyrm', hp: 280, speed: 6.2, dmg: 24, flying: true, hostile: true, drops: [{ id: 'dragon_ember', amount: 4 }, { id: 'crystal', amount: 3 }] },
    };

    const c = cfg[kind];
    this.creatures.push({
      id: this.nextId++,
      kind,
      name: c.name,
      mesh: built.mesh,
      legs: built.legs,
      bodyMats: built.bodyMats,
      pos: new THREE.Vector3(x, y, z),
      homePos: new THREE.Vector3(x, y, z),
      patrolTarget: new THREE.Vector3(x + 8, y, z + 6),
      yaw: this.rng.range(0, Math.PI * 2),
      hp: c.hp,
      maxHp: c.hp,
      speed: c.speed,
      damage: c.dmg,
      attackCooldown: 0,
      hitFlash: 0,
      alive: true,
      respawnTimer: 0,
      flying: c.flying,
      hostile: c.hostile,
      drops: c.drops,
      walkPhase: this.rng.range(0, Math.PI * 2),
    });
  }

  private buildModel(kind: CreatureKind): { mesh: THREE.Group; legs: THREE.Object3D[]; bodyMats: THREE.MeshStandardMaterial[] } {
    if (kind === 'wolf') return this.buildQuadruped('#5f656e', '#393d44', '#ffd46b', 0.94, 'wolf');
    if (kind === 'bear') return this.buildQuadruped('#493122', '#261810', '#ffaa55', 1.32, 'bear');
    if (kind === 'night_stalker') return this.buildQuadruped('#181c26', '#0e1118', '#ff6c14', 1.06, 'stalker');
    if (kind === 'bat') return this.buildBat();
    if (kind === 'skeleton') return this.buildSkeleton();
    if (kind === 'viper') return this.buildViper();
    if (kind === 'elder_dragon') return this.buildDragon('#561e16', '#2a0d0a', '#ff8822', 2.85);
    return this.buildDragon('#3d1f1b', '#1c0f0e', '#ff5500', 1.16);
  }

  private buildQuadruped(
    furHex: string,
    accentHex: string,
    eyeHex: string,
    scale: number,
    variant: 'wolf' | 'bear' | 'stalker'
  ) {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: furHex, roughness: variant === 'stalker' ? 0.68 : 0.92 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.56, metalness: variant === 'stalker' ? 0.25 : 0.05 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: eyeHex, emissive: eyeHex, emissiveIntensity: 1.8 });

    const isBear = variant === 'bear';
    // Muscular chest & slightly tapered hindquarters for natural predator silhouette
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(isBear ? 0.42 : 0.31, isBear ? 0.5 : 0.48, 5, 8), furMat);
    chest.rotation.x = Math.PI * 0.5;
    chest.position.set(0, 0.8, 0.24);
    const hip = new THREE.Mesh(new THREE.CapsuleGeometry(isBear ? 0.37 : 0.26, 0.42, 4, 7), furMat);
    hip.rotation.x = Math.PI * 0.5;
    hip.position.set(0, 0.77, -0.32);
    g.add(chest, hip);

    // Thick neck ruff / mane
    const ruff = new THREE.Mesh(new THREE.ConeGeometry(isBear ? 0.44 : 0.34, 0.48, 7), accentMat);
    ruff.rotation.x = Math.PI * 0.35;
    ruff.position.set(0, 0.9, 0.56);
    g.add(ruff);

    // Sculpted skull + tapered snout + jaw + nose tip
    const head = new THREE.Group();
    head.position.set(0, isBear ? 1.0 : 0.98, 0.76);
    const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(isBear ? 0.26 : 0.22, 0), furMat);
    cranium.scale.set(0.95, 0.86, 1.08);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(isBear ? 0.14 : 0.11, isBear ? 0.32 : 0.38, 6), furMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, -0.02, 0.26);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.24), accentMat);
    jaw.position.set(0, -0.1, 0.18);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 5), accentMat);
    nose.position.set(0, 0.0, 0.42);
    head.add(cranium, snout, jaw, nose);

    // Ears
    const earGeo = isBear ? new THREE.SphereGeometry(0.08, 6, 5) : new THREE.ConeGeometry(0.065, 0.2, 4);
    const earL = new THREE.Mesh(earGeo, accentMat);
    earL.position.set(-0.14, 0.22, -0.04);
    if (!isBear) earL.rotation.z = 0.25;
    const earR = earL.clone();
    earR.position.x = 0.14;
    if (!isBear) earR.rotation.z = -0.25;
    head.add(earL, earR);

    // Eyes nestled under brow
    const eyeGeo = new THREE.SphereGeometry(0.036, 5, 5);
    const eL = new THREE.Mesh(eyeGeo, eyeMat);
    eL.position.set(-0.095, 0.055, 0.18);
    const eR = eL.clone();
    eR.position.x = 0.095;
    head.add(eL, eR);
    g.add(head);

    // Night stalker dorsal shadow spines
    if (variant === 'stalker') {
      const spGeo = new THREE.ConeGeometry(0.06, 0.28, 4);
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(spGeo, accentMat);
        sp.position.set(0, 1.08 - i * 0.03, 0.35 - i * 0.26);
        sp.rotation.x = -0.45;
        g.add(sp);
      }
    }

    // Tail
    if (isBear) {
      const stub = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 5), accentMat);
      stub.position.set(0, 0.78, -0.76);
      g.add(stub);
    } else {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.62, 5), accentMat);
      tail.position.set(0, 0.72, -0.82);
      tail.rotation.x = -2.15;
      g.add(tail);
    }

    // Articulated upper/lower leg silhouettes + paws pivoted at hip
    const legs: THREE.Object3D[] = [];
    const upperGeo = new THREE.CylinderGeometry(isBear ? 0.11 : 0.08, isBear ? 0.09 : 0.065, 0.4, 6);
    upperGeo.translate(0, -0.2, 0);
    const lowerGeo = new THREE.CylinderGeometry(isBear ? 0.085 : 0.06, isBear ? 0.075 : 0.05, 0.36, 5);
    lowerGeo.translate(0, -0.54, 0.03);
    const pawGeo = new THREE.BoxGeometry(isBear ? 0.15 : 0.11, 0.08, isBear ? 0.18 : 0.15);
    pawGeo.translate(0, -0.7, 0.06);

    const offsets: Array<[number, number]> = isBear
      ? [[-0.28, 0.38], [0.28, 0.38], [-0.26, -0.4], [0.26, -0.4]]
      : [[-0.2, 0.4], [0.2, 0.4], [-0.19, -0.42], [0.19, -0.42]];
    for (const [lx, lz] of offsets) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.74, lz);
      leg.add(
        new THREE.Mesh(upperGeo, furMat),
        new THREE.Mesh(lowerGeo, furMat),
        new THREE.Mesh(pawGeo, accentMat)
      );
      g.add(leg);
      legs.push(leg);
    }

    g.scale.setScalar(scale);
    return { mesh: g, legs, bodyMats: [furMat, accentMat] };
  }

  private buildDragon(scaleHex: string, hornHex: string, glowHex: string, scale: number) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: scaleHex, roughness: 0.56, metalness: 0.26 });
    const membraneMat = new THREE.MeshStandardMaterial({
      color: hornHex,
      roughness: 0.74,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const hornMat = new THREE.MeshStandardMaterial({ color: '#c4baa4', roughness: 0.52, metalness: 0.12 });
    const glowMat = new THREE.MeshStandardMaterial({ color: glowHex, emissive: glowHex, emissiveIntensity: 1.9 });

    // Muscular barrel torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.25, 5, 8), bodyMat);
    torso.rotation.x = Math.PI * 0.48;
    torso.position.set(0, 1.15, 0);
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
    chestCore.position.set(0, 1.05, 0.58);
    g.add(torso, chestCore);

    // Arched neck leading to horned dragon skull
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.95, 7), bodyMat);
    neck.rotation.x = 0.78;
    neck.position.set(0, 1.48, 0.85);
    g.add(neck);

    const head = new THREE.Group();
    head.position.set(0, 1.78, 1.28);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), bodyMat);
    skull.scale.set(0.95, 0.78, 1.25);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 6), bodyMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, -0.02, 0.46);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.5), bodyMat);
    jaw.position.set(0, -0.15, 0.36);
    jaw.rotation.x = 0.18;
    const hGeo = new THREE.ConeGeometry(0.065, 0.58, 5);
    const hL = new THREE.Mesh(hGeo, hornMat);
    hL.position.set(-0.18, 0.24, -0.18);
    hL.rotation.set(-0.85, 0, 0.3);
    const hR = hL.clone();
    hR.position.x = 0.18;
    hR.rotation.z = -0.3;
    const eGeo = new THREE.SphereGeometry(0.05, 5, 5);
    const eL = new THREE.Mesh(eGeo, glowMat);
    eL.position.set(-0.16, 0.08, 0.24);
    const eR = eL.clone();
    eR.position.x = 0.16;
    head.add(skull, snout, jaw, hL, hR, eL, eR);
    g.add(head);

    // Dorsal ridge spines along back and tail
    const spineGeo = new THREE.ConeGeometry(0.075, 0.36, 4);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spineGeo, hornMat);
      sp.position.set(0, 1.56 - i * 0.08, 0.45 - i * 0.35);
      sp.rotation.x = -0.5;
      g.add(sp);
    }

    // Long spiked tapering tail
    const tail1 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.8, 6), bodyMat);
    tail1.rotation.x = -Math.PI * 0.52;
    tail1.position.set(0, 1.0, -1.55);
    const tailTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), hornMat);
    tailTip.scale.set(0.65, 0.4, 1.6);
    tailTip.position.set(0, 0.94, -2.4);
    g.add(tail1, tailTip);

    // Tucked clawed legs
    const legGeo = new THREE.CylinderGeometry(0.11, 0.075, 0.62, 5);
    for (const [lx, lz] of [[-0.36, 0.3], [0.36, 0.3], [-0.34, -0.45], [0.34, -0.45]]) {
      const lg = new THREE.Mesh(legGeo, bodyMat);
      lg.position.set(lx, 0.68, lz);
      lg.rotation.x = -0.35;
      g.add(lg);
    }

    // Contoured bat-like dragon membrane wings with bone spars
    const rightMemGeo = createWingMembraneGeometry(2.55, 1.6);
    const sparGeo = new THREE.CylinderGeometry(0.045, 0.08, 2.55, 5);
    sparGeo.rotateZ(-Math.PI * 0.5);
    sparGeo.translate(1.27, 0.03, 0.14);

    const wR = new THREE.Group();
    wR.position.set(0.32, 1.42, 0.25);
    wR.add(new THREE.Mesh(rightMemGeo, membraneMat), new THREE.Mesh(sparGeo, bodyMat));
    const clawR = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), hornMat);
    clawR.position.set(1.4, 0.08, 0.55);
    clawR.rotation.x = 0.85;
    wR.add(clawR);

    const wL = wR.clone();
    wL.position.x = -0.32;
    wL.scale.x = -1;

    g.add(wL, wR);
    g.scale.setScalar(scale);
    return { mesh: g, legs: [wL, wR], bodyMats: [bodyMat, membraneMat] };
  }

  private buildBat() {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#27232e', roughness: 0.88 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#392f3d', roughness: 0.72, side: THREE.DoubleSide });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#e65544', emissive: '#d83a2b', emissiveIntensity: 1.8 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 4, 6), furMat);
    body.rotation.x = Math.PI * 0.45;
    body.position.set(0, 0.5, 0);
    const earGeo = new THREE.ConeGeometry(0.055, 0.22, 4);
    const earL = new THREE.Mesh(earGeo, furMat);
    earL.position.set(-0.09, 0.72, 0.16);
    const earR = earL.clone();
    earR.position.x = 0.09;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 4, 4), eyeMat);
    eL.position.set(-0.06, 0.62, 0.22);
    const eR = eL.clone();
    eR.position.x = 0.06;
    g.add(body, earL, earR, eL, eR);

    const memGeo = createWingMembraneGeometry(0.95, 0.55);
    const wR = new THREE.Group();
    wR.position.set(0.12, 0.56, 0.05);
    wR.add(new THREE.Mesh(memGeo, wingMat));
    const wL = wR.clone();
    wL.position.x = -0.12;
    wL.scale.x = -1;
    g.add(wL, wR);
    return { mesh: g, legs: [wL, wR], bodyMats: [furMat, wingMat] };
  }

  private buildSkeleton() {
    const g = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({ color: '#dfd6c2', roughness: 0.78 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#78f2ff', emissive: '#38d8f5', emissiveIntensity: 2.2 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#9aa4b2', metalness: 0.86, roughness: 0.28 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#24272f', roughness: 0.92, side: THREE.DoubleSide });

    // Spine, pelvis & curved individual ribs
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 5), boneMat);
    spine.position.set(0, 1.24, -0.05);
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.22), boneMat);
    pelvis.position.set(0, 0.88, 0);
    g.add(spine, pelvis);

    const ribGeo = new THREE.TorusGeometry(0.21, 0.028, 5, 10, Math.PI * 1.15);
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(ribGeo, boneMat);
      rib.position.set(0, 1.15 + i * 0.12, 0.0);
      rib.rotation.set(Math.PI * 0.52, 0, -Math.PI * 0.075);
      rib.scale.set(1.05 - i * 0.04, 0.75, 1);
      g.add(rib);
    }

    // Skull with distinct jawbone & recessed eye sockets
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 7), boneMat);
    skull.scale.set(0.95, 1.05, 1.0);
    skull.position.y = 1.84;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.16), boneMat);
    jaw.position.set(0, 1.66, 0.06);
    const socketGeo = new THREE.SphereGeometry(0.048, 5, 5);
    const sL = new THREE.Mesh(socketGeo, darkMat);
    sL.position.set(-0.075, 1.85, 0.16);
    const sR = sL.clone();
    sR.position.x = 0.075;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 5, 5), eyeMat);
    eL.position.set(-0.075, 1.85, 0.195);
    const eR = eL.clone();
    eR.position.x = 0.075;
    g.add(skull, jaw, sL, sR, eL, eR);

    // Shoulder pauldrons & tattered dark cloak
    const pGeo = new THREE.SphereGeometry(0.13, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const pL = new THREE.Mesh(pGeo, steelMat);
    pL.position.set(-0.29, 1.54, 0);
    const pR = pL.clone();
    pR.position.x = 0.29;
    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 1.15), darkMat);
    cloak.position.set(0, 1.02, -0.18);
    cloak.rotation.x = 0.12;
    g.add(pL, pR, cloak);

    // Arms + Buckler Shield (left) + Notched Greatsword with crossguard (right)
    const armGeo = new THREE.CylinderGeometry(0.038, 0.034, 0.62, 5);
    const armL = new THREE.Mesh(armGeo, boneMat);
    armL.position.set(-0.34, 1.25, 0.08);
    armL.rotation.x = -0.35;
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 8), steelMat);
    shield.rotation.x = Math.PI * 0.5;
    shield.position.set(-0.38, 1.18, 0.28);

    const armR = new THREE.Mesh(armGeo, boneMat);
    armR.position.set(0.34, 1.26, 0.14);
    armR.rotation.x = -0.55;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.22, 0.13), steelMat);
    blade.position.set(0.38, 1.24, 0.38);
    blade.rotation.x = 0.42;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.08), steelMat);
    guard.position.set(0.38, 0.85, 0.22);
    guard.rotation.x = 0.42;
    g.add(armL, shield, armR, blade, guard);

    // Jointed legs
    const legGeo = new THREE.CylinderGeometry(0.052, 0.046, 0.86, 5);
    legGeo.translate(0, -0.43, 0);
    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(legGeo, boneMat);
      leg.position.set(lx, 0.86, 0);
      g.add(leg);
      legs.push(leg);
    }
    return { mesh: g, legs, bodyMats: [boneMat] };
  }

  private buildViper() {
    const g = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({ color: '#9c7c48', roughness: 0.55, metalness: 0.12 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#ffcf38', emissive: '#ffaa14', emissiveIntensity: 1.8 });
    const segs: THREE.Object3D[] = [];

    // Raised flared cobra head + hood + glowing eyes
    const headGrp = new THREE.Group();
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 5), scaleMat);
    head.rotation.x = Math.PI * 0.5;
    head.position.set(0, 0.42, 0.56);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.34, 6), scaleMat);
    hood.scale.set(1.25, 1.0, 0.35);
    hood.position.set(0, 0.28, 0.42);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 4, 4), eyeMat);
    eL.position.set(-0.075, 0.46, 0.62);
    const eR = eL.clone();
    eR.position.x = 0.075;
    headGrp.add(head, hood, eL, eR);
    g.add(headGrp);
    segs.push(headGrp);

    // Smoothly tapering body segments ending in tail rattle
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 - i * 0.02, 0.44, 4, 6), scaleMat);
      seg.rotation.x = Math.PI * 0.5;
      seg.position.set(0, 0.16, 0.12 - i * 0.4);
      g.add(seg);
      segs.push(seg);
    }
    return { mesh: g, legs: segs, bodyMats: [scaleMat] };
  }

  public getAliveCount(): number {
    let c = 0;
    for (const cr of this.creatures) if (cr.alive) c++;
    return c;
  }

  public tryHitCreature(
    playerPos: THREE.Vector3,
    lookDir: THREE.Vector3,
    damage: number,
    range = 4.4
  ): { hit: boolean; killed: boolean; name: string; drops: Array<{ id: ItemId; amount: number }> } | null {
    let best: ActiveCreature | null = null;
    let bestDist = Infinity;
    for (const cr of this.creatures) {
      if (!cr.alive) continue;
      const dx = cr.pos.x - playerPos.x;
      const dy = cr.pos.y + 1.0 - (playerPos.y + 1.4);
      const dz = cr.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range + (cr.kind === 'elder_dragon' ? 4.5 : 0)) continue;
      const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / Math.max(dist, 0.01);
      if (dot > 0.56 && dist < bestDist) {
        best = cr;
        bestDist = dist;
      }
    }
    if (!best) return null;

    best.hp -= damage;
    best.hitFlash = 0.22;
    const kx = best.pos.x - playerPos.x;
    const kz = best.pos.z - playerPos.z;
    const kLen = Math.max(Math.hypot(kx, kz), 0.01);
    best.pos.x += (kx / kLen) * 1.1;
    best.pos.z += (kz / kLen) * 1.1;

    if (best.hp <= 0) {
      best.alive = false;
      best.respawnTimer = best.kind === 'elder_dragon' ? 180 : 65;
      best.mesh.visible = false;
      return { hit: true, killed: true, name: best.name, drops: best.drops };
    }
    return { hit: true, killed: false, name: best.name, drops: [] };
  }

  public getLookPrompt(playerPos: THREE.Vector3, lookDir: THREE.Vector3): string | null {
    for (const cr of this.creatures) {
      if (!cr.alive) continue;
      const dx = cr.pos.x - playerPos.x;
      const dy = cr.pos.y + 1.0 - (playerPos.y + 1.4);
      const dz = cr.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > (cr.kind === 'elder_dragon' ? 28 : 7.5)) continue;
      const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / Math.max(dist, 0.01);
      if (dot > 0.72) {
        return `${cr.name} (${Math.max(0, Math.round(cr.hp))}/${cr.maxHp})`;
      }
    }
    return null;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    isPlaying: boolean,
    nightFactor: number,
    onPlayerDamaged: (dmg: number) => void
  ): void {
    const t = performance.now() * 0.001;
    for (const cr of this.creatures) {
      if (!cr.alive) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.alive = true;
          cr.hp = cr.maxHp;
          cr.pos.copy(cr.homePos);
          cr.mesh.visible = true;
        }
        continue;
      }

      if (cr.hitFlash > 0) {
        cr.hitFlash = Math.max(0, cr.hitFlash - dt);
        for (const m of cr.bodyMats) {
          m.emissive.set(cr.hitFlash > 0 ? '#a82218' : '#000000');
          m.emissiveIntensity = cr.hitFlash > 0 ? 1.2 : 0;
        }
      }

      cr.attackCooldown = Math.max(0, cr.attackCooldown - dt);
      const dx = playerPos.x - cr.pos.x;
      const dz = playerPos.z - cr.pos.z;
      const distSq = dx * dx + dz * dz;
      const maxVisSq = cr.kind === 'elder_dragon' ? 260 * 260 : 100 * 100;
      cr.mesh.visible = distSq < maxVisSq;
      if (distSq > (cr.kind === 'elder_dragon' ? 240 * 240 : 76 * 76)) continue;

      if (cr.kind === 'elder_dragon') {
        // Majestic circling flight over its mountain roost
        const orbit = t * 0.28;
        cr.pos.x = cr.homePos.x + Math.cos(orbit) * 28;
        cr.pos.z = cr.homePos.z + Math.sin(orbit) * 28;
        cr.pos.y = cr.homePos.y + Math.sin(t * 0.8) * 3.5;
        cr.yaw = -orbit;
        cr.mesh.position.copy(cr.pos);
        cr.mesh.rotation.y = cr.yaw;
        const flap = Math.sin(t * 3.2) * 0.42;
        if (cr.legs[0]) cr.legs[0].rotation.z = -flap;
        if (cr.legs[1]) cr.legs[1].rotation.z = flap;
        continue;
      }

      const distToPlayer = Math.sqrt(distSq);
      const aggroRange = cr.kind === 'night_stalker' ? 16 + nightFactor * 10 : cr.kind === 'bat' ? 12 + nightFactor * 8 : 15;
      const leashRange = 36;

      let targetX = cr.patrolTarget.x;
      let targetZ = cr.patrolTarget.z;
      let movingSpeed = cr.speed * 0.48;

      if (isPlaying && cr.hostile && distToPlayer < aggroRange && Math.hypot(cr.pos.x - cr.homePos.x, cr.pos.z - cr.homePos.z) < leashRange) {
        targetX = playerPos.x;
        targetZ = playerPos.z;
        movingSpeed = cr.speed;
        if (distToPlayer < 2.3 && cr.attackCooldown <= 0) {
          cr.attackCooldown = 1.5;
          onPlayerDamaged(cr.damage);
        }
      } else if (Math.hypot(cr.patrolTarget.x - cr.pos.x, cr.patrolTarget.z - cr.pos.z) < 2.2) {
        const a = this.rng.range(0, Math.PI * 2);
        const r = this.rng.range(4, 14);
        cr.patrolTarget.set(cr.homePos.x + Math.cos(a) * r, cr.homePos.y, cr.homePos.z + Math.sin(a) * r);
      }

      const tx = targetX - cr.pos.x;
      const tz = targetZ - cr.pos.z;
      const tDist = Math.hypot(tx, tz);
      if (tDist > 1.65) {
        cr.pos.x += (tx / tDist) * movingSpeed * dt;
        cr.pos.z += (tz / tDist) * movingSpeed * dt;
        const targetYaw = Math.atan2(tx, tz);
        let diff = targetYaw - cr.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cr.yaw += diff * Math.min(1, dt * 6);
        cr.walkPhase += dt * movingSpeed * 2.5;
      }

      const gy = Math.max(this.terrain.getHeightAt(cr.pos.x, cr.pos.z), WATER_LEVEL - 0.05);
      const targetY = cr.flying ? gy + 2.4 + Math.sin(t * 2.2 + cr.id) * 0.5 : gy;
      cr.pos.y = THREE.MathUtils.damp(cr.pos.y, targetY, 10, dt);
      cr.mesh.position.copy(cr.pos);
      cr.mesh.rotation.y = cr.yaw;

      if (distSq < 56 * 56) {
        if (cr.flying || cr.kind === 'ash_guardian') {
          const flap = Math.sin(cr.walkPhase * 1.8) * 0.4;
          if (cr.legs[0]) cr.legs[0].rotation.z = -flap;
          if (cr.legs[1]) cr.legs[1].rotation.z = flap;
        } else if (cr.kind === 'viper') {
          cr.legs.forEach((seg, i) => {
            seg.position.x = Math.sin(cr.walkPhase * 1.8 + i * 0.9) * (i === 0 ? 0.08 : 0.16);
          });
        } else {
          cr.legs.forEach((leg, i) => {
            leg.rotation.x = Math.sin(cr.walkPhase + (i % 2 === 0 ? 0 : Math.PI)) * 0.45;
          });
        }
      }
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry?.dispose();
    });
  }
}
