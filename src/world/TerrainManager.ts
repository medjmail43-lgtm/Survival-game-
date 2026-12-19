import * as THREE from 'three';
import {
  LocationId,
  SurfaceType,
  TERRAIN_SIZE,
  WATER_LEVEL,
  WORLD_LOCATIONS,
} from '../types/game';
import { clamp, distanceToSegment2D, fbm2D, lerp, ridgeNoise2D, smoothstep } from '../utils/noise';
import type { ProceduralTextureSet } from '../utils/textures';

// Winding footpaths connecting clearing, lake, ruins, caves, swamp, castle, dragon nests, and ridge
const PATH_SEGMENTS: Array<[number, number, number, number]> = [
  // Clearing -> Crystal Lake western shore
  [0, 18, 12, 16],
  [12, 16, 25, 14],
  // Clearing -> Ancient Ruins plateau
  [0, 18, -10, 6],
  [-10, 6, -18, -8],
  [-18, -8, -28, -22],
  [-28, -22, -38, -36],
  // Ancient Ruins -> Dark Caves entrance
  [-38, -36, -52, -44],
  [-52, -44, -64, -50],
  // Dark Caves trail -> Elder Wyrm Roost
  [-64, -50, -86, -74],
  [-86, -74, -116, -102],
  // Clearing -> Whispering Swamp
  [0, 18, -26, 30],
  [-26, 30, -56, 44],
  [-56, 44, -88, 54],
  // Clearing -> Mountain Lookout ridge
  [0, 18, 6, -6],
  [6, -6, 16, -32],
  [16, -32, 26, -54],
  [26, -54, 34, -74],
  // Mountain Lookout -> Ashen Citadel Castle
  [34, -74, 68, -82],
  [68, -82, 108, -88],
  // Lake shore -> Mountain Lookout side trail
  [25, 14, 24, -14],
  [24, -14, 26, -54],
  // Lake eastern bank -> Emberwing Dragon Nest
  [78, 18, 106, 26],
  [106, 26, 132, 34],
];

// Winding natural river flowing from south mountains through the valley into Crystal Lake
const RIVER_SEGMENTS: Array<[number, number, number, number]> = [
  [-18, 132, -8, 102],
  [-8, 102, 10, 74],
  [10, 74, 28, 52],
  [28, 52, 44, 32],
  [44, 32, 52, 16],
];

export class TerrainManager {
  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: THREE.MeshStandardMaterial;
  public readonly size = TERRAIN_SIZE;

  constructor(textures: ProceduralTextureSet, segments = 168) {
    this.geometry = new THREE.PlaneGeometry(this.size, this.size, segments, segments);
    this.geometry.rotateX(-Math.PI / 2);

    const pos = this.geometry.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      pos.setY(i, this.getHeightAt(pos.getX(i), pos.getZ(i)));
    }
    this.geometry.computeVertexNormals();

    const norm = this.geometry.attributes.normal as THREE.BufferAttribute;

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norm.getY(i);
      const slope = clamp(1 - ny, 0, 1);

      const nLarge = fbm2D(x * 0.02, z * 0.02, 3, 2.0, 0.5, 41) * 0.5 + 0.5;
      const nFine = fbm2D(x * 0.085, z * 0.085, 2, 2.1, 0.5, 89) * 0.5 + 0.5;

      // Realistic natural muted olive-forest grass
      let r = lerp(0.17, 0.28, nLarge) + (nFine - 0.5) * 0.05;
      let g = lerp(0.25, 0.39, nLarge) + (nFine - 0.5) * 0.07;
      let b = lerp(0.13, 0.19, nLarge) + (nFine - 0.5) * 0.04;

      // Golden meadow warmth in clearing
      const clearingDist = Math.hypot(x, z - 18);
      const meadowFactor = (1 - smoothstep(10, 46, clearingDist)) * (nLarge * 0.65 + 0.2);
      r = lerp(r, 0.33, meadowFactor * 0.42);
      g = lerp(g, 0.41, meadowFactor * 0.42);
      b = lerp(b, 0.18, meadowFactor * 0.34);

      // Whispering Swamp peat/mud/mossy floor
      const swampFactor = 1 - smoothstep(18, 44, Math.hypot(x + 88, z - 54));
      if (swampFactor > 0.01) {
        r = lerp(r, 0.16 + nFine * 0.04, swampFactor * 0.85);
        g = lerp(g, 0.22 + nFine * 0.05, swampFactor * 0.85);
        b = lerp(b, 0.12 + nFine * 0.03, swampFactor * 0.85);
      }

      // Ancient Ruins weathered flagstones tint
      const ruinsFactor = 1 - smoothstep(12, 24, Math.hypot(x + 38, z + 36));
      r = lerp(r, 0.29 + nFine * 0.06, ruinsFactor * 0.72);
      g = lerp(g, 0.31 + nFine * 0.06, ruinsFactor * 0.72);
      b = lerp(b, 0.27 + nFine * 0.05, ruinsFactor * 0.72);

      // Ashen Citadel castle courtyard cobbles
      const castleFactor = 1 - smoothstep(18, 30, Math.hypot(x - 108, z + 88));
      if (castleFactor > 0.01) {
        r = lerp(r, 0.33 + nFine * 0.06, castleFactor * 0.82);
        g = lerp(g, 0.32 + nFine * 0.05, castleFactor * 0.82);
        b = lerp(b, 0.31 + nFine * 0.05, castleFactor * 0.82);
      }

      // Dark Caves cool slate floor
      const caveFactor = 1 - smoothstep(8, 20, Math.hypot(x + 68, z + 52));
      r = lerp(r, 0.15, caveFactor * 0.78);
      g = lerp(g, 0.17, caveFactor * 0.78);
      b = lerp(b, 0.22, caveFactor * 0.78);

      // Scorched volcanic ash around both Dragon Nests
      const nestN = 1 - smoothstep(10, 28, Math.hypot(x + 116, z + 102));
      const nestE = 1 - smoothstep(10, 28, Math.hypot(x - 132, z - 34));
      const ashWeight = clamp(Math.max(nestN, nestE), 0, 1);
      if (ashWeight > 0.01) {
        r = lerp(r, 0.19 + nFine * 0.06, ashWeight * 0.9);
        g = lerp(g, 0.13 + nFine * 0.04, ashWeight * 0.9);
        b = lerp(b, 0.11 + nFine * 0.03, ashWeight * 0.9);
      }

      // Winding dirt paths
      const pathWeight = this.getPathWeight(x, z);
      if (pathWeight > 0.01 && y > WATER_LEVEL + 0.22) {
        r = lerp(r, 0.40 + (nFine - 0.5) * 0.06, pathWeight * 0.82);
        g = lerp(g, 0.32 + (nFine - 0.5) * 0.05, pathWeight * 0.82);
        b = lerp(b, 0.22 + (nFine - 0.5) * 0.04, pathWeight * 0.82);
      }

      // Lake & river pebble sand transition
      const sandBand = 1 - smoothstep(WATER_LEVEL + 0.28, WATER_LEVEL + 2.1, y);
      if (sandBand > 0 && swampFactor < 0.4) {
        const wet = 1 - smoothstep(WATER_LEVEL - 0.8, WATER_LEVEL + 0.35, y);
        r = lerp(r, lerp(0.50, 0.27, wet) + (nFine - 0.5) * 0.05, sandBand * 0.9);
        g = lerp(g, lerp(0.45, 0.26, wet) + (nFine - 0.5) * 0.05, sandBand * 0.9);
        b = lerp(b, lerp(0.35, 0.23, wet) + (nFine - 0.5) * 0.04, sandBand * 0.9);
      }

      // Deep underwater bed tint
      const deepBand = 1 - smoothstep(WATER_LEVEL - 3.6, WATER_LEVEL - 0.6, y);
      if (deepBand > 0) {
        r = lerp(r, 0.09, deepBand * 0.8);
        g = lerp(g, 0.17, deepBand * 0.8);
        b = lerp(b, 0.20, deepBand * 0.8);
      }

      // Rocky cliffs by slope & elevation
      const rockWeight = clamp(Math.max(smoothstep(0.11, 0.34, slope), smoothstep(12.5, 24.0, y) * 0.85), 0, 1);
      if (rockWeight > 0) {
        const rr = 0.27 + nLarge * 0.09 + (nFine - 0.5) * 0.05;
        const rg = 0.28 + nLarge * 0.09 + (nFine - 0.5) * 0.05;
        const rb = 0.31 + nLarge * 0.10 + (nFine - 0.5) * 0.05;
        r = lerp(r, rr, rockWeight);
        g = lerp(g, rg, rockWeight);
        b = lerp(b, rb, rockWeight);
      }

      // Alpine frost/snow on tallest ridges
      const snowWeight = smoothstep(28.0, 38.0, y) * (1 - smoothstep(0.32, 0.6, slope));
      if (snowWeight > 0) {
        r = lerp(r, 0.76, snowWeight * 0.85);
        g = lerp(g, 0.80, snowWeight * 0.85);
        b = lerp(b, 0.86, snowWeight * 0.85);
      }

      col.setRGB(clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1));
      col.convertSRGBToLinear();
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.terrainDetail.map,
      normalMap: textures.terrainDetail.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.terrainDetail.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.name = 'Terrain';
  }

  public getPathWeight(x: number, z: number): number {
    let minD = Infinity;
    for (let i = 0; i < PATH_SEGMENTS.length; i++) {
      const s = PATH_SEGMENTS[i];
      const d = distanceToSegment2D(x, z, s[0], s[1], s[2], s[3]);
      if (d < minD) minD = d;
    }
    const wobble = fbm2D(x * 0.14, z * 0.14, 2, 2.0, 0.5, 912) * 1.1;
    return 1 - smoothstep(1.4, 3.6, minD + wobble);
  }

  public getRiverWeight(x: number, z: number): number {
    let minD = Infinity;
    for (let i = 0; i < RIVER_SEGMENTS.length; i++) {
      const s = RIVER_SEGMENTS[i];
      const d = distanceToSegment2D(x, z, s[0], s[1], s[2], s[3]);
      if (d < minD) minD = d;
    }
    const wobble = fbm2D(x * 0.08, z * 0.08, 2, 2.0, 0.5, 313) * 2.2;
    return 1 - smoothstep(3.2, 9.5, minD + wobble);
  }

  public getHeightAt(x: number, z: number): number {
    const broad = fbm2D(x * 0.011, z * 0.011, 4, 2.0, 0.5, 1337) * 5.0;
    const mid = fbm2D(x * 0.032, z * 0.032, 3, 2.05, 0.5, 2027) * 1.4;
    const fine = fbm2D(x * 0.085, z * 0.085, 2, 2.0, 0.5, 3001) * 0.28;
    let h = 1.65 + broad + mid + fine;

    // Starting Enchanted Forest clearing (0, 18)
    const clearingBlend = 1 - smoothstep(6, 22, Math.hypot(x, z - 18));
    h = lerp(h, 1.35 + fine * 0.35, clearingBlend * 0.85);

    // Crystal Lake basin (52, 12)
    const lx = (x - 52) / 30;
    const lz = (z - 12) / 26;
    const lakeWarp = fbm2D(x * 0.035, z * 0.035, 3, 2.0, 0.5, 515) * 0.24;
    const lakeDist = Math.hypot(lx, lz) + lakeWarp;
    if (lakeDist < 1.35) {
      const basinT = 1 - smoothstep(0.32, 1.28, lakeDist);
      const lakeFloor = WATER_LEVEL - 4.4 + fbm2D(x * 0.07, z * 0.07, 2, 2.0, 0.5, 777) * 0.65;
      h = lerp(h, lakeFloor, Math.pow(basinT, 0.85));
    }

    // Inlet stream at wooden dock
    const inletD = distanceToSegment2D(x, z, 28, 12, 38, 12);
    if (inletD < 8) {
      h = lerp(h, WATER_LEVEL - 0.9, (1 - smoothstep(2.2, 7.5, inletD)) * 0.68);
    }

    // Winding Emerald River channel from south valley to Crystal Lake
    const riverW = this.getRiverWeight(x, z);
    if (riverW > 0.01) {
      const riverBed = WATER_LEVEL - 1.55 + fine * 0.25;
      h = lerp(h, riverBed, Math.pow(riverW, 0.85));
    }

    // Whispering Swamp shallow murky basin (-88, 54) with mossy islets
    const swampDist = Math.hypot((x + 88) / 42, (z - 54) / 34);
    if (swampDist < 1.25) {
      const sT = 1 - smoothstep(0.22, 1.2, swampDist);
      const islets = fbm2D(x * 0.075, z * 0.075, 2, 2.0, 0.5, 667) * 1.45;
      const swampFloor = WATER_LEVEL - 0.72 + Math.max(-0.35, islets * 0.95);
      h = lerp(h, swampFloor, sT * 0.92);
    }

    // Waterfall cliff north-east of Crystal Lake
    const wfDist = Math.hypot((x - 66) / 22, (z + 24) / 14);
    if (wfDist < 1.4) {
      h += (1 - smoothstep(0.35, 1.32, wfDist)) * 12.8;
    }

    // Ancient Ruins plateau (-38, -36)
    const ruinsDist = Math.hypot(x + 38, z + 36);
    if (ruinsDist < 28) {
      h = lerp(h, 4.4, (1 - smoothstep(13.5, 27, ruinsDist)) * 0.94);
    }

    // Dark Caves grotto floor (-68, -52)
    const caveDist = Math.hypot(x + 68, z + 52);
    if (caveDist < 22) {
      h = lerp(h, 4.5, (1 - smoothstep(8, 19, caveDist)) * 0.95);
    }

    // Mountain Lookout ridge (34, -74)
    const lookoutDist = Math.hypot((x - 34) / 26, (z + 74) / 22);
    if (lookoutDist < 1.4) {
      const lift = 1 - smoothstep(0.2, 1.3, lookoutDist);
      h = Math.max(h, lerp(h, 13.8 + fbm2D(x * 0.05, z * 0.05, 2, 2.0, 0.5, 909) * 1.1, lift));
    }

    // Ashen Citadel / Ancient Castle commanding plateau (108, -88)
    const castleDist = Math.hypot(x - 108, z + 88);
    if (castleDist < 42) {
      const cT = 1 - smoothstep(19, 41, castleDist);
      h = lerp(h, 11.4, cT * 0.96);
    }

    // Elder Wyrm Roost (Dragon Nest North) (-116, -102)
    const nestNDist = Math.hypot(x + 116, z + 102);
    if (nestNDist < 34) {
      const nt = 1 - smoothstep(10, 32, nestNDist);
      h = Math.max(h, lerp(h, 15.8 + fbm2D(x * 0.06, z * 0.06, 2, 2.0, 0.5, 111) * 1.1, nt));
    }

    // Emberwing Nest (Dragon Nest East) (132, 34)
    const nestEDist = Math.hypot(x - 132, z - 34);
    if (nestEDist < 34) {
      const et = 1 - smoothstep(10, 32, nestEDist);
      h = Math.max(h, lerp(h, 14.2 + fbm2D(x * 0.06, z * 0.06, 2, 2.0, 0.5, 222) * 1.0, et));
    }

    // Outer mountain ring perimeter
    const distFromCenter = Math.hypot(x * 0.98, z * 1.02);
    const ringWarp = fbm2D(x * 0.011, z * 0.011, 3, 2.0, 0.5, 808) * 22;
    const edgeStart = 186 + ringWarp;
    if (distFromCenter > edgeStart) {
      const t = smoothstep(edgeStart, edgeStart + 84, distFromCenter);
      const peaks = ridgeNoise2D(x * 0.018, z * 0.018, 4, 6060) * 44 + 16;
      h += Math.pow(t, 1.32) * peaks;
    }

    return h;
  }

  public getNormalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const eps = 0.6;
    out.set(
      this.getHeightAt(x - eps, z) - this.getHeightAt(x + eps, z),
      2 * eps,
      this.getHeightAt(x, z - eps) - this.getHeightAt(x, z + eps)
    ).normalize();
    return out;
  }

  public getSlopeAt(x: number, z: number): number {
    return 1 - clamp(this.getNormalAt(x, z).y, 0, 1);
  }

  public getSurfaceType(x: number, z: number, y?: number): SurfaceType {
    const h = y ?? this.getHeightAt(x, z);
    if (Math.hypot(x + 88, z - 54) < 38) return h < WATER_LEVEL + 0.25 ? 'water' : 'swamp';
    if (h < WATER_LEVEL + 0.15) return 'water';
    if (Math.hypot(x + 68, z + 52) < 13) return 'cave';
    if (Math.hypot(x + 38, z + 36) < 14.5 || Math.hypot(x - 108, z + 88) < 22) return 'stone';
    if (h < WATER_LEVEL + 1.5) return 'sand';
    if (this.getPathWeight(x, z) > 0.35) return 'dirt';
    if (this.getSlopeAt(x, z) > 0.22 || h > 13.5) return 'rock';
    return 'grass';
  }

  public getLocationAt(x: number, z: number): { id: LocationId; name: string; subtitle: string } {
    const ordered = [
      WORLD_LOCATIONS[3], // Dark Caves
      WORLD_LOCATIONS[2], // Ancient Ruins
      WORLD_LOCATIONS[6], // Ashen Citadel
      WORLD_LOCATIONS[7], // Dragon Nest North
      WORLD_LOCATIONS[8], // Dragon Nest East
      WORLD_LOCATIONS[5], // Whispering Swamp
      WORLD_LOCATIONS[1], // Crystal Lake
      WORLD_LOCATIONS[4], // Mountain Ridge
    ];
    for (const loc of ordered) {
      if (Math.hypot(x - loc.x, z - loc.z) <= loc.radius) {
        return { id: loc.id, name: loc.name, subtitle: loc.subtitle };
      }
    }
    const forest = WORLD_LOCATIONS[0];
    return { id: forest.id, name: forest.name, subtitle: forest.subtitle };
  }

  /**
   * Generates a crisp high-resolution radar & world map texture with clearly
   * rendered trails, winding river, swamp, citadel, dragon crags, and contour lines.
   */
  public generateMinimapDataUrl(size = 512): string {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const half = this.size * 0.5;

    for (let py = 0; py < size; py++) {
      const z = ((py / size) * 2 - 1) * half;
      for (let px = 0; px < size; px++) {
        const x = ((px / size) * 2 - 1) * half;
        const h = this.getHeightAt(x, z);
        const swamp = Math.hypot(x + 88, z - 54) < 42;
        const castle = Math.hypot(x - 108, z + 88) < 25;
        const nestN = Math.hypot(x + 116, z + 102) < 22;
        const nestE = Math.hypot(x - 132, z - 34) < 22;
        const riverW = this.getRiverWeight(x, z);

        let r = 42;
        let g = 62;
        let b = 38;

        if (h < WATER_LEVEL || riverW > 0.35) {
          if (swamp) {
            r = 40; g = 66; b = 46;
          } else {
            const deep = clamp((WATER_LEVEL - h) / 4, 0, 1);
            r = lerp(48, 16, deep);
            g = lerp(130, 56, deep);
            b = lerp(152, 92, deep);
          }
        } else if (nestN || nestE) {
          r = 78; g = 42; b = 32;
        } else if (castle) {
          r = 128; g = 124; b = 116;
        } else if (swamp) {
          r = 38; g = 58; b = 38;
        } else if (h > 27) {
          r = 158; g = 166; b = 178;
        } else if (h > 13) {
          r = 84; g = 88; b = 94;
        } else {
          const shade = clamp(0.76 + (h / 18) * 0.42, 0.68, 1.15);
          r = Math.round(42 * shade);
          g = Math.round(68 * shade);
          b = Math.round(38 * shade);
        }

        // Crisp topographic elevation contour rings every 5m
        if (h > WATER_LEVEL && Math.abs((h % 5) - 2.5) > 2.28) {
          r *= 0.84; g *= 0.84; b *= 0.84;
        }

        const idx = (py * size + px) * 4;
        data[idx] = clamp(Math.round(r), 0, 255);
        data[idx + 1] = clamp(Math.round(g), 0, 255);
        data[idx + 2] = clamp(Math.round(b), 0, 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx + half) / this.size) * size,
      ((wz + half) / this.size) * size,
    ];

    // Draw clean subtle vector grid for professional tactical GTA map look
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    const step = size / 8;
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }

    // Draw river ribbon cleanly
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(66, 178, 206, 0.72)';
    ctx.lineWidth = Math.max(4, size * 0.012);
    ctx.beginPath();
    RIVER_SEGMENTS.forEach(([x1, z1, x2, z2], idx) => {
      const [sx, sy] = toPx(x1, z1);
      const [ex, ey] = toPx(x2, z2);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
      ctx.lineTo(ex, ey);
    });
    ctx.stroke();

    // Draw crisp GTA-style sandy roads with dark casing connecting all major landmarks
    ctx.strokeStyle = 'rgba(18, 16, 12, 0.58)';
    ctx.lineWidth = Math.max(4.5, size * 0.0115);
    for (const [x1, z1, x2, z2] of PATH_SEGMENTS) {
      const [sx, sy] = toPx(x1, z1);
      const [ex, ey] = toPx(x2, z2);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(218, 192, 138, 0.88)';
    ctx.lineWidth = Math.max(2.2, size * 0.0056);
    for (const [x1, z1, x2, z2] of PATH_SEGMENTS) {
      const [sx, sy] = toPx(x1, z1);
      const [ex, ey] = toPx(x2, z2);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Castle footprint outline
    const [cx, cz] = toPx(108, -88);
    const castleBox = (28 / this.size) * size;
    ctx.strokeStyle = 'rgba(240, 178, 137, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - castleBox * 0.5, cz - castleBox * 0.5, castleBox, castleBox);
    ctx.restore();

    return canvas.toDataURL('image/jpeg', 0.88);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
