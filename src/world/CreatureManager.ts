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

/**
 * Biome-linked wildlife & fantasy ecology:
 * - Common wildlife: Forest/Mountain Wolves, Timber Bears, Cave Bats (night/caves), Desert Vipers.
 * - Cursed/dungeon guardians: Skeleton Warriors at Ashen Citadel & Shadow Crypt.
 * - Supernatural / Rare: Night Stalkers, Ash Wyrmlings, and ONE rare Elder Dragon circling its mountain roost.
 * Heavy AI and animation updates are distance-gated for Galaxy A05s stability.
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
    if (kind === 'wolf') return this.buildQuadruped('#5b6169', '#ffd46b', 0.92);
    if (kind === 'bear') return this.buildQuadruped('#422e22', '#ffaa55', 1.32);
    if (kind === 'night_stalker') return this.buildQuadruped('#181b24', '#ff7a14', 1.04);
    if (kind === 'bat') return this.buildWinged('#26222c', '#d85544', 0.45);
    if (kind === 'skeleton') return this.buildSkeleton();
    if (kind === 'viper') return this.buildViper();
    if (kind === 'elder_dragon') return this.buildWinged('#4d1c16', '#ff8822', 2.95, true);
    return this.buildWinged('#3b201c', '#ff5500', 1.15);
  }

  private buildQuadruped(colorHex: string, eyeHex: string, scale: number) {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: eyeHex, emissive: eyeHex, emissiveIntensity: 1.6 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 4, 7), furMat);
    torso.rotation.x = Math.PI * 0.5;
    torso.position.set(0, 0.78, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.44), furMat);
    head.position.set(0, 0.98, 0.72);
    const eyeGeo = new THREE.SphereGeometry(0.04, 5, 5);
    const eL = new THREE.Mesh(eyeGeo, eyeMat); eL.position.set(-0.11, 1.02, 0.92);
    const eR = eL.clone(); eR.position.x = 0.11;
    g.add(torso, head, eL, eR);

    const legGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.72, 5);
    legGeo.translate(0, -0.36, 0);
    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.4], [0.22, 0.4], [-0.2, -0.4], [0.2, -0.4]]) {
      const leg = new THREE.Mesh(legGeo, furMat);
      leg.position.set(lx, 0.72, lz);
      g.add(leg);
      legs.push(leg);
    }
    g.scale.setScalar(scale);
    return { mesh: g, legs, bodyMats: [furMat] };
  }

  private buildWinged(colorHex: string, glowHex: string, scale: number, giant = false) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72, metalness: 0.18 });
    const glowMat = new THREE.MeshStandardMaterial({ color: glowHex, emissive: glowHex, emissiveIntensity: 1.7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.15, 5, 8), mat);
    body.rotation.x = Math.PI * 0.48;
    body.position.set(0, 1.1, 0);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 6), mat);
    head.rotation.x = Math.PI * 0.48;
    head.position.set(0, 1.35, 0.98);
    const wingGeo = new THREE.BoxGeometry(giant ? 2.8 : 1.5, 0.08, giant ? 1.4 : 0.88);
    const wL = new THREE.Mesh(wingGeo, mat);
    wL.position.set(giant ? -1.6 : -0.95, 1.38, -0.05);
    const wR = wL.clone();
    wR.position.x = -wL.position.x;
    const chest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glowMat);
    chest.position.set(0, 1.05, 0.52);
    g.add(body, head, wL, wR, chest);
    g.scale.setScalar(scale);
    return { mesh: g, legs: [wL, wR], bodyMats: [mat] };
  }

  private buildSkeleton() {
    const g = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({ color: '#d8d0be', roughness: 0.78 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#78f2ff', emissive: '#38d8f5', emissiveIntensity: 2.0 });
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), boneMat);
    rib.position.y = 1.25;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), boneMat);
    skull.position.y = 1.82;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 5), eyeMat); eL.position.set(-0.08, 1.84, 0.19);
    const eR = eL.clone(); eR.position.x = 0.08;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.15, 0.12), new THREE.MeshStandardMaterial({ color: '#8f98a6', metalness: 0.82, roughness: 0.3 }));
    blade.position.set(0.4, 1.18, 0.26);
    blade.rotation.x = 0.4;
    g.add(rib, skull, eL, eR, blade);
    const legGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.86, 5);
    legGeo.translate(0, -0.43, 0);
    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(legGeo, boneMat);
      leg.position.set(lx, 0.9, 0);
      g.add(leg);
      legs.push(leg);
    }
    return { mesh: g, legs, bodyMats: [boneMat] };
  }

  private buildViper() {
    const g = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({ color: '#9c7c48', roughness: 0.65 });
    const segs: THREE.Object3D[] = [];
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 - i * 0.015, 0.42, 4, 6), scaleMat);
      seg.rotation.x = Math.PI * 0.5;
      seg.position.set(0, 0.18, 0.35 - i * 0.42);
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
        if (cr.legs[0]) cr.legs[0].rotation.z = flap;
        if (cr.legs[1]) cr.legs[1].rotation.z = -flap;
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
          if (cr.legs[0]) cr.legs[0].rotation.z = flap;
          if (cr.legs[1]) cr.legs[1].rotation.z = -flap;
        } else if (cr.kind === 'viper') {
          cr.legs.forEach((seg, i) => {
            seg.position.x = Math.sin(cr.walkPhase * 1.8 + i * 0.9) * 0.16;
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
