import * as THREE from 'three';
import { ItemId, WATER_LEVEL } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import { SeededRandom } from '../utils/noise';

export type CreatureKind = 'night_stalker' | 'ash_guardian';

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
  drops: Array<{ id: ItemId; amount: number }>;
  walkPhase: number;
}

/**
 * Animated composite 3D fantasy creatures with patrol / chase / attack AI,
 * hit flash feedback, knockback, and loot drops directly into the player inventory.
 */
export class CreatureManager {
  public readonly group = new THREE.Group();
  public readonly creatures: ActiveCreature[] = [];

  private readonly terrain: TerrainManager;
  private readonly rng = new SeededRandom(9944);
  private nextId = 1;

  constructor(terrain: TerrainManager) {
    this.terrain = terrain;

    // Night Stalkers prowling Enchanted Forest & Whispering Swamp
    const stalkerSpawns: Array<[number, number]> = [
      [-24, 24],
      [20, -14],
      [-58, 32],
      [-86, 56],
      [-14, -44],
      [62, -46],
    ];
    for (const [x, z] of stalkerSpawns) {
      this.spawnCreature('night_stalker', x, z);
    }

    // Ash Guardians guarding Ancient Ruins, Ashen Citadel, and Dragon Nests
    const guardianSpawns: Array<[number, number]> = [
      [-48, -28],
      [108, -74],
      [-108, -94],
      [126, 26],
    ];
    for (const [x, z] of guardianSpawns) {
      this.spawnCreature('ash_guardian', x, z);
    }
  }

  private spawnCreature(kind: CreatureKind, x: number, z: number): void {
    const y = Math.max(this.terrain.getHeightAt(x, z), WATER_LEVEL + 0.1);
    const { mesh, legs, bodyMats } =
      kind === 'night_stalker' ? this.buildNightStalker() : this.buildAshGuardian();
    mesh.position.set(x, y, z);
    this.group.add(mesh);

    this.creatures.push({
      id: this.nextId++,
      kind,
      name: kind === 'night_stalker' ? 'Night Stalker' : 'Ash Wyrmling',
      mesh,
      legs,
      bodyMats,
      pos: new THREE.Vector3(x, y, z),
      homePos: new THREE.Vector3(x, y, z),
      patrolTarget: new THREE.Vector3(x + 8, y, z + 6),
      yaw: this.rng.range(0, Math.PI * 2),
      hp: kind === 'night_stalker' ? 55 : 95,
      maxHp: kind === 'night_stalker' ? 55 : 95,
      speed: kind === 'night_stalker' ? 4.4 : 3.2,
      damage: kind === 'night_stalker' ? 9 : 15,
      attackCooldown: 0,
      hitFlash: 0,
      alive: true,
      respawnTimer: 0,
      drops:
        kind === 'night_stalker'
          ? [
              { id: 'meat', amount: 2 },
              { id: 'hide', amount: 1 },
              { id: 'bone', amount: 1 },
            ]
          : [
              { id: 'dragon_ember', amount: 1 },
              { id: 'bone', amount: 2 },
              { id: 'crystal', amount: 1 },
            ],
      walkPhase: this.rng.range(0, Math.PI * 2),
    });
  }

  private buildNightStalker(): { mesh: THREE.Group; legs: THREE.Object3D[]; bodyMats: THREE.MeshStandardMaterial[] } {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.9, metalness: 0.05 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#ffae3b', emissive: '#ff7a14', emissiveIntensity: 2.0 });

    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.95, 5, 8), furMat);
    torso.rotation.x = Math.PI * 0.5;
    torso.position.set(0, 0.86, 0);
    torso.castShadow = true;
    g.add(torso);

    // Broad ruff shoulders
    const ruff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), furMat);
    ruff.position.set(0, 0.92, 0.42);
    ruff.scale.set(0.95, 0.9, 1.0);
    g.add(ruff);

    // Head + snout + ears
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.46), furMat);
    head.position.set(0, 1.05, 0.82);
    g.add(head);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 6), furMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.98, 1.15);
    g.add(snout);

    const earGeo = new THREE.ConeGeometry(0.09, 0.28, 4);
    const earL = new THREE.Mesh(earGeo, furMat);
    earL.position.set(-0.14, 1.28, 0.72);
    const earR = earL.clone();
    earR.position.x = 0.14;
    g.add(earL, earR);

    // Glowing eyes
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.12, 1.1, 1.03);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    g.add(eyeL, eyeR);

    // Bushy tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.85, 6), furMat);
    tail.position.set(0, 0.92, -0.92);
    tail.rotation.x = -1.15;
    g.add(tail);

    // 4 animated legs
    const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.78, 6);
    legGeo.translate(0, -0.39, 0);
    const legCoords: Array<[number, number, number]> = [
      [-0.24, 0.78, 0.42],
      [0.24, 0.78, 0.42],
      [-0.22, 0.78, -0.44],
      [0.22, 0.78, -0.44],
    ];
    const legs: THREE.Object3D[] = [];
    for (const [lx, ly, lz] of legCoords) {
      const leg = new THREE.Mesh(legGeo, furMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    return { mesh: g, legs, bodyMats: [furMat] };
  }

  private buildAshGuardian(): { mesh: THREE.Group; legs: THREE.Object3D[]; bodyMats: THREE.MeshStandardMaterial[] } {
    const g = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({ color: '#3b201c', roughness: 0.78, metalness: 0.16 });
    const emberMat = new THREE.MeshStandardMaterial({ color: '#ff8a3d', emissive: '#ff4800', emissiveIntensity: 1.8 });

    // Wyrmling armored body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.05, 5, 8), scaleMat);
    body.rotation.x = Math.PI * 0.42;
    body.position.set(0, 1.25, 0);
    body.castShadow = true;
    g.add(body);

    // Wing membranes (folded/flared dragon silhouette)
    const wingGeo = new THREE.BoxGeometry(1.45, 0.08, 0.92);
    const wL = new THREE.Mesh(wingGeo, scaleMat);
    wL.position.set(-0.98, 1.68, -0.05);
    wL.rotation.set(0.2, 0.25, 0.55);
    wL.castShadow = true;
    const wR = wL.clone();
    wR.position.x = 0.98;
    wR.rotation.set(0.2, -0.25, -0.55);
    g.add(wL, wR);

    // Horned drake head & glowing maw core
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 6), scaleMat);
    head.rotation.x = Math.PI * 0.48;
    head.position.set(0, 1.72, 0.92);
    g.add(head);

    const hornGeo = new THREE.ConeGeometry(0.08, 0.55, 5);
    const hL = new THREE.Mesh(hornGeo, emberMat);
    hL.position.set(-0.18, 2.02, 0.62);
    hL.rotation.x = -0.65;
    const hR = hL.clone();
    hR.position.x = 0.18;
    g.add(hL, hR);

    const chestGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), emberMat);
    chestGlow.position.set(0, 1.25, 0.48);
    g.add(chestGlow);

    // Spiked tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.4, 6), scaleMat);
    tail.rotation.x = -1.3;
    tail.position.set(0, 0.88, -1.15);
    g.add(tail);

    const legGeo = new THREE.CylinderGeometry(0.12, 0.08, 0.95, 6);
    legGeo.translate(0, -0.46, 0);
    const legs: THREE.Object3D[] = [wL, wR];
    for (const [lx, lz] of [
      [-0.36, 0.45],
      [0.36, 0.45],
      [-0.36, -0.42],
      [0.36, -0.42],
    ]) {
      const l = new THREE.Mesh(legGeo, scaleMat);
      l.position.set(lx, 0.98, lz);
      g.add(l);
      legs.push(l);
    }

    return { mesh: g, legs, bodyMats: [scaleMat] };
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
    range = 4.2
  ): { hit: boolean; killed: boolean; name: string; drops: Array<{ id: ItemId; amount: number }> } | null {
    let best: ActiveCreature | null = null;
    let bestDist = Infinity;
    for (const cr of this.creatures) {
      if (!cr.alive) continue;
      const dx = cr.pos.x - playerPos.x;
      const dy = cr.pos.y + 1.0 - (playerPos.y + 1.4);
      const dz = cr.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range) continue;
      const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / Math.max(dist, 0.01);
      if (dot > 0.58 && dist < bestDist) {
        best = cr;
        bestDist = dist;
      }
    }
    if (!best) return null;

    best.hp -= damage;
    best.hitFlash = 0.22;
    // Knockback impulse away from player
    const kx = best.pos.x - playerPos.x;
    const kz = best.pos.z - playerPos.z;
    const kLen = Math.max(Math.hypot(kx, kz), 0.01);
    best.pos.x += (kx / kLen) * 1.15;
    best.pos.z += (kz / kLen) * 1.15;

    if (best.hp <= 0) {
      best.alive = false;
      best.respawnTimer = 65;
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
      if (dist > 6.5) continue;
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
      const distToPlayer = Math.sqrt(distSq);

      // Cull rendering & heavy animation for distant creatures to save mobile CPU/GPU
      cr.mesh.visible = distSq < 92 * 92;
      if (distSq > 72 * 72) {
        continue;
      }

      const aggroRange = cr.kind === 'night_stalker' ? 16 + nightFactor * 10 : 18;
      const leashRange = 36;

      let targetX = cr.patrolTarget.x;
      let targetZ = cr.patrolTarget.z;
      let movingSpeed = cr.speed * 0.48;

      if (isPlaying && distToPlayer < aggroRange && Math.hypot(cr.pos.x - cr.homePos.x, cr.pos.z - cr.homePos.z) < leashRange) {
        targetX = playerPos.x;
        targetZ = playerPos.z;
        movingSpeed = cr.speed * (cr.kind === 'night_stalker' ? 1.0 + nightFactor * 0.2 : 1.0);
        if (distToPlayer < 2.2 && cr.attackCooldown <= 0) {
          cr.attackCooldown = cr.kind === 'night_stalker' ? 1.4 : 1.9;
          onPlayerDamaged(cr.damage);
        }
      } else {
        if (Math.hypot(cr.patrolTarget.x - cr.pos.x, cr.patrolTarget.z - cr.pos.z) < 2.0) {
          const a = this.rng.range(0, Math.PI * 2);
          const r = this.rng.range(4, 14);
          cr.patrolTarget.set(cr.homePos.x + Math.cos(a) * r, cr.homePos.y, cr.homePos.z + Math.sin(a) * r);
        }
      }

      const tx = targetX - cr.pos.x;
      const tz = targetZ - cr.pos.z;
      const tDist = Math.hypot(tx, tz);
      if (tDist > 1.75) {
        const vx = (tx / tDist) * movingSpeed;
        const vz = (tz / tDist) * movingSpeed;
        cr.pos.x += vx * dt;
        cr.pos.z += vz * dt;
        const targetYaw = Math.atan2(tx, tz);
        let diff = targetYaw - cr.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cr.yaw += diff * Math.min(1, dt * 6);
        cr.walkPhase += dt * movingSpeed * 2.4;
      }

      const gy = Math.max(this.terrain.getHeightAt(cr.pos.x, cr.pos.z), WATER_LEVEL - 0.1);
      cr.pos.y = THREE.MathUtils.damp(cr.pos.y, gy, 10, dt);
      cr.mesh.position.copy(cr.pos);
      cr.mesh.rotation.y = cr.yaw;

      // Procedural leg swing & wing flap only when reasonably close to camera
      if (distSq < 54 * 54) {
        if (cr.kind === 'night_stalker') {
          cr.legs.forEach((leg, i) => {
            leg.rotation.x = Math.sin(cr.walkPhase + (i % 2 === 0 ? 0 : Math.PI)) * 0.48;
          });
        } else {
          const flap = Math.sin(cr.walkPhase * 1.4) * 0.25;
          if (cr.legs[0]) cr.legs[0].rotation.z = 0.55 + flap;
          if (cr.legs[1]) cr.legs[1].rotation.z = -0.55 - flap;
          for (let i = 2; i < cr.legs.length; i++) {
            cr.legs[i].rotation.x = Math.sin(cr.walkPhase + (i % 2 === 0 ? 0 : Math.PI)) * 0.36;
          }
        }
      }
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
