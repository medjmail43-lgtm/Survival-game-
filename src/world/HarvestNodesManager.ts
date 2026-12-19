import * as THREE from 'three';
import { ItemId, WATER_LEVEL } from '../types/game';
import type { TerrainManager } from '../world/TerrainManager';
import { SeededRandom } from '../utils/noise';

export interface HarvestNode {
  id: number;
  name: string;
  itemId: ItemId;
  amount: number;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

/**
 * Collectible world nodes: Healing Herbs, Berry Bushes, Glow Mushrooms,
 * Loose Stone/Branches, Arcane Crystals, and Dragon Embers at nests.
 */
export class HarvestNodesManager {
  public readonly group = new THREE.Group();
  public readonly nodes: HarvestNode[] = [];
  private nextId = 1;

  constructor(terrain: TerrainManager) {
    const rng = new SeededRandom(5150);

    const herbMat = new THREE.MeshStandardMaterial({ color: '#4ea854', emissive: '#1e5c26', emissiveIntensity: 0.25, roughness: 0.78 });
    const berryMat = new THREE.MeshStandardMaterial({ color: '#b5384b', roughness: 0.5 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#7d8287', roughness: 0.9 });
    const branchMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.92 });
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#6eeeff', emissive: '#22b8cf', emissiveIntensity: 0.95, roughness: 0.2 });
    const emberMat = new THREE.MeshStandardMaterial({ color: '#ff9645', emissive: '#ff4800', emissiveIntensity: 1.4, roughness: 0.25 });

    const spawn = (name: string, itemId: ItemId, amount: number, x: number, z: number, build: () => THREE.Group) => {
      const y = terrain.getHeightAt(x, z);
      if (y < WATER_LEVEL + 0.15) return;
      const g = build();
      g.position.set(x, y, z);
      this.group.add(g);
      this.nodes.push({ id: this.nextId++, name, itemId, amount, mesh: g, pos: new THREE.Vector3(x, y, z), active: true, respawnTimer: 0 });
    };

    // Healing Herbs & Berries across forest, clearing, and swamp
    for (let i = 0; i < 42; i++) {
      const x = rng.range(-130, 115);
      const z = rng.range(-90, 105);
      const isBerry = i % 2 === 0;
      spawn(isBerry ? 'Wild Berries' : 'Healing Herb', isBerry ? 'berries' : 'herb', isBerry ? 2 : 1, x, z, () => {
        const g = new THREE.Group();
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), herbMat);
        bush.position.y = 0.28;
        bush.scale.set(1.15, 0.72, 1.05);
        g.add(bush);
        if (isBerry) {
          const bGeo = new THREE.SphereGeometry(0.08, 6, 6);
          for (let k = 0; k < 5; k++) {
            const b = new THREE.Mesh(bGeo, berryMat);
            b.position.set(rng.range(-0.3, 0.3), rng.range(0.32, 0.56), rng.range(-0.3, 0.3));
            g.add(b);
          }
        }
        return g;
      });
    }

    // Loose stone & wood branch pickups
    for (let i = 0; i < 44; i++) {
      const x = rng.range(-140, 130);
      const z = rng.range(-110, 110);
      const isStone = i % 2 === 0;
      spawn(isStone ? 'Stone Ore' : 'Dry Branches', isStone ? 'stone' : 'wood', 2, x, z, () => {
        const g = new THREE.Group();
        if (isStone) {
          const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), stoneMat);
          r.position.y = 0.22;
          r.scale.set(1.25, 0.75, 1.0);
          g.add(r);
        } else {
          const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6), branchMat);
          l.rotation.z = Math.PI * 0.48;
          l.rotation.y = rng.range(0, 3);
          l.position.y = 0.1;
          g.add(l);
        }
        return g;
      });
    }

    // Arcane Crystals inside Dark Caves & Ancient Ruins
    const crystalCoords: Array<[number, number]> = [
      [-64, -50], [-71, -55], [-74, -49], [-36, -34], [-42, -39], [-34, -39],
    ];
    for (const [cx, cz] of crystalCoords) {
      spawn('Arcane Crystal', 'crystal', 1, cx, cz, () => {
        const g = new THREE.Group();
        const shard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.9, 5), crystalMat);
        shard.position.y = 0.42;
        g.add(shard);
        return g;
      });
    }

    // Dragon Embers at both Dragon Nests
    const emberCoords: Array<[number, number]> = [
      [-145, -132], [-152, -138], [165, 45], [172, 51],
    ];
    for (const [ex, ez] of emberCoords) {
      spawn('Dragon Ember', 'dragon_ember', 1, ex, ez, () => {
        const g = new THREE.Group();
        const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), emberMat);
        e.position.y = 0.35;
        g.add(e);
        return g;
      });
    }

    // Volcanic Obsidian near Cinder Caldera
    const obsMat = new THREE.MeshStandardMaterial({ color: '#1b1a24', emissive: '#6e2814', emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.4 });
    const obsCoords: Array<[number, number]> = [[218, 92], [234, 138], [276, 86], [262, 136]];
    for (const [ox, oz] of obsCoords) {
      spawn('Volcanic Obsidian', 'obsidian', 1, ox, oz, () => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), obsMat);
        m.position.y = 0.3;
        g.add(m);
        return g;
      });
    }

    // Frost Shards around Glacier Maw & Frozen Lake
    const frostMat = new THREE.MeshStandardMaterial({ color: '#9ee8ff', emissive: '#2ca8d6', emissiveIntensity: 0.9, roughness: 0.16 });
    const frostCoords: Array<[number, number]> = [[-52, -280], [-60, -286], [10, -238], [26, -264]];
    for (const [fx, fz] of frostCoords) {
      spawn('Frost Shard', 'frost_shard', 1, fx, fz, () => {
        const g = new THREE.Group();
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 5), frostMat);
        f.position.y = 0.42;
        g.add(f);
        return g;
      });
    }

    // Glowing Radiant Diamonds nestled inside all 3 Giant Hollow Ancient Tree root caves!
    const diamondMat = new THREE.MeshPhysicalMaterial({
      color: '#e0fcff',
      emissive: '#38e8ff',
      emissiveIntensity: 1.55,
      roughness: 0.08,
      metalness: 0.28,
      clearcoat: 1.0,
    });
    const diamondCoords: Array<[number, number]> = [
      // Elder Hollow Oak (-54, 18)
      [-54, 18], [-55.8, 17.2], [-52.6, 19.2],
      // Heartwood Cavern (86, 48)
      [86, 48], [87.4, 49.3], [84.7, 46.8],
      // Crownroot Hollow (-18, -82)
      [-18, -82], [-19.4, -81.1], [-16.6, -83.1],
    ];
    for (const [dx, dz] of diamondCoords) {
      spawn('Radiant Diamond', 'diamond', 1, dx, dz, () => {
        const g = new THREE.Group();
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), diamondMat);
        gem.scale.set(0.82, 1.38, 0.82);
        gem.position.y = 0.52;
        const small = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), diamondMat);
        small.position.set(0.28, 0.24, 0.14);
        small.rotation.z = -0.35;
        g.add(gem, small);
        return g;
      });
    }
  }

  public getNearestPrompt(playerPos: THREE.Vector3, lookDir: THREE.Vector3): HarvestNode | null {
    let best: HarvestNode | null = null;
    let bestDist = Infinity;
    for (const n of this.nodes) {
      if (!n.active) continue;
      const dx = n.pos.x - playerPos.x;
      const dy = n.pos.y + 0.35 - (playerPos.y + 1.3);
      const dz = n.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 4.2) continue;
      const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / Math.max(dist, 0.01);
      if (dot > 0.45 && dist < bestDist) {
        best = n;
        bestDist = dist;
      }
    }
    return best;
  }

  public collect(node: HarvestNode): { itemId: ItemId; amount: number; name: string } {
    node.active = false;
    node.respawnTimer = 90;
    node.mesh.visible = false;
    return { itemId: node.itemId, amount: node.amount, name: node.name };
  }

  public update(dt: number, playerPos?: THREE.Vector3): void {
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 18;
    const cullSq = 58 * 58;
    for (const n of this.nodes) {
      if (!n.active) {
        n.respawnTimer -= dt;
        if (n.respawnTimer <= 0) {
          n.active = true;
        } else {
          continue;
        }
      }
      if (playerPos) {
        const dSq = (n.pos.x - px) * (n.pos.x - px) + (n.pos.z - pz) * (n.pos.z - pz);
        n.mesh.visible = dSq < cullSq;
      } else {
        n.mesh.visible = true;
      }
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry?.dispose();
    });
  }
}
