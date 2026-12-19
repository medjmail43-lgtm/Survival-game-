import * as THREE from 'three';
import {
  BiomeId,
  LocationId,
  SurfaceType,
  TERRAIN_SIZE,
  WATER_LEVEL,
  WORLD_LOCATIONS,
} from '../types/game';
import { clamp, distanceToSegment2D, fbm2D, lerp, ridgeNoise2D, smoothstep } from '../utils/noise';
import type { ProceduralTextureSet } from '../utils/textures';
import { sampleBiomeWeights } from './BiomeManager';

// Interconnected trails linking all 6 biomes and major landmarks across the 960m world
const PATH_SEGMENTS: Array<[number, number, number, number]> = [
  // Clearing -> Crystal Lake
  [0, 18, 12, 16],
  [12, 16, 25, 14],
  // Clearing -> Ancient Ruins -> Dark Caves -> Elder Wyrm Roost
  [0, 18, -14, 2],
  [-14, 2, -38, -36],
  [-38, -36, -68, -52],
  [-68, -52, -108, -94],
  [-108, -94, -148, -136],
  // Clearing -> Whispering Swamp
  [0, 18, -34, 42],
  [-34, 42, -68, 66],
  [-68, 66, -102, 88],
  // Clearing -> Desert Mirage Oasis -> Sunken Sun Temple
  [0, 18, -62, 14],
  [-62, 14, -126, 16],
  [-126, 16, -186, 16],
  [-186, 16, -228, -24],
  // Clearing -> Mountain Ridge -> Ashen Citadel -> Shadow Crypt
  [0, 18, 12, -26],
  [12, -26, 34, -74],
  [34, -74, 72, -82],
  [72, -82, 108, -88],
  [108, -88, 146, -116],
  // Mountain Ridge -> Frozen Lake -> Glacier Maw
  [34, -74, 22, -158],
  [22, -158, 12, -252],
  [12, -252, -56, -288],
  // Lake eastern shore -> Emberwing Nest -> Volcanic Caldera
  [78, 18, 128, 34],
  [128, 34, 168, 48],
  [168, 48, 212, 82],
  [212, 82, 248, 108],
  // Clearing -> Oakhaven Hamlet (forest riverside village)
  [0, 18, 18, 40],
  [18, 40, 38, 62],
  // Forest -> Elder Hollow Oak (west giant diamond tree)
  [-30, 16, -54, 18],
  // Lake shore -> Heartwood Cavern (east giant diamond tree)
  [66, 28, 86, 48],
  // Ruins -> Crownroot Hollow (north giant diamond tree)
  [-38, -36, -18, -82],
];

// Winding natural rivers feeding Crystal Lake & connecting south valley
const RIVER_SEGMENTS: Array<[number, number, number, number]> = [
  [-24, 165, -8, 118],
  [-8, 118, 10, 76],
  [10, 76, 32, 46],
  [32, 46, 52, 16],
  // Secondary western tributary winding near swamp edge
  [-72, 162, -62, 122],
  [-62, 122, -46, 86],
  [-46, 86, -12, 72],
];

export class TerrainManager {
  public readonly material: THREE.MeshStandardMaterial;
  public readonly size = TERRAIN_SIZE;

  constructor(textures: ProceduralTextureSet) {
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.terrainDetail.map,
      normalMap: textures.terrainDetail.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.terrainDetail.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    });
  }

  public getBiomeAt(x: number, z: number): BiomeId {
    return sampleBiomeWeights(x, z).dominant;
  }

  public getPathWeight(x: number, z: number): number {
    let minD = Infinity;
    for (let i = 0; i < PATH_SEGMENTS.length; i++) {
      const s = PATH_SEGMENTS[i];
      const d = distanceToSegment2D(x, z, s[0], s[1], s[2], s[3]);
      if (d < minD) minD = d;
    }
    const wobble = fbm2D(x * 0.11, z * 0.11, 2, 2.0, 0.5, 912) * 1.3;
    return 1 - smoothstep(1.5, 3.8, minD + wobble);
  }

  public getRiverWeight(x: number, z: number): number {
    let minD = Infinity;
    for (let i = 0; i < RIVER_SEGMENTS.length; i++) {
      const s = RIVER_SEGMENTS[i];
      const d = distanceToSegment2D(x, z, s[0], s[1], s[2], s[3]);
      if (d < minD) minD = d;
    }
    const wobble = fbm2D(x * 0.07, z * 0.07, 2, 2.0, 0.5, 313) * 2.4;
    return 1 - smoothstep(3.4, 9.8, minD + wobble);
  }

  public getHeightAt(x: number, z: number): number {
    const bw = sampleBiomeWeights(x, z);
    const broad = fbm2D(x * 0.0095, z * 0.0095, 4, 2.0, 0.5, 1337) * 5.8;
    const mid = fbm2D(x * 0.028, z * 0.028, 3, 2.05, 0.5, 2027) * 1.75;
    const fine = fbm2D(x * 0.08, z * 0.08, 2, 2.0, 0.5, 3001) * 0.3;

    // Biome-specific base relief blending seamlessly
    const forestH = 1.65 + broad * 0.9 + mid + fine;
    const ridge = ridgeNoise2D(x * 0.015, z * 0.015, 3, 5151);
    const mountainH = 5.5 + broad * 1.35 + ridge * 19.0 + mid;
    // Rolling wind-carved sand dunes in Desert
    const duneWave = Math.sin(x * 0.045 + fbm2D(x * 0.018, z * 0.018, 2, 2.0, 0.5, 701) * 2.6) * 2.2;
    const desertH = 2.6 + broad * 0.72 + duneWave + fine * 0.6;
    // Rugged volcanic basalt & ash hills
    const volcanicH = 4.2 + ridge * 14.5 + mid * 1.3 + fine;
    // Low murky swamp floor
    const swampH = WATER_LEVEL - 0.1 + fbm2D(x * 0.06, z * 0.06, 2, 2.0, 0.5, 667) * 1.85;
    // Crisp high snowy frozen plains
    const frozenH = 3.8 + broad * 0.85 + ridge * 10.5 + fine;

    let h =
      forestH * bw.forest +
      mountainH * bw.mountain +
      desertH * bw.desert +
      volcanicH * bw.volcanic +
      swampH * bw.swamp +
      frozenH * bw.frozen;

    // Starting Enchanted Forest clearing (0, 18)
    const clearingBlend = 1 - smoothstep(7, 25, Math.hypot(x, z - 18));
    h = lerp(h, 1.35 + fine * 0.3, clearingBlend * 0.9);

    // Crystal Lake basin (52, 12)
    const lakeWarp = fbm2D(x * 0.032, z * 0.032, 3, 2.0, 0.5, 515) * 0.24;
    const lakeDist = Math.hypot((x - 52) / 31, (z - 12) / 27) + lakeWarp;
    if (lakeDist < 1.38) {
      const basinT = 1 - smoothstep(0.32, 1.3, lakeDist);
      const lakeFloor = WATER_LEVEL - 4.4 + fbm2D(x * 0.07, z * 0.07, 2, 2.0, 0.5, 777) * 0.6;
      h = lerp(h, lakeFloor, Math.pow(basinT, 0.85));
    }

    // Winding river channels
    const riverW = this.getRiverWeight(x, z);
    if (riverW > 0.01) {
      h = lerp(h, WATER_LEVEL - 1.5 + fine * 0.22, Math.pow(riverW, 0.85));
    }

    // Whispering Swamp shallow murky basin (-102, 88) with mossy islets
    const swampDist = Math.hypot((x + 102) / 56, (z - 88) / 48);
    if (swampDist < 1.25) {
      const sT = 1 - smoothstep(0.2, 1.2, swampDist);
      const islets = fbm2D(x * 0.068, z * 0.068, 2, 2.0, 0.5, 667) * 1.6;
      const swampFloor = WATER_LEVEL - 0.65 + Math.max(-0.4, islets);
      h = lerp(h, swampFloor, sT * 0.9);
    }

    // Desert Mirage Oasis basin (-186, 16)
    const oasisDist = Math.hypot((x + 186) / 24, (z - 16) / 21);
    if (oasisDist < 1.35) {
      const oT = 1 - smoothstep(0.3, 1.28, oasisDist);
      h = lerp(h, WATER_LEVEL - 2.1, oT * 0.95);
    }

    // Sunken Sun Temple flat sandstone terrace (-228, -24)
    const templeDist = Math.hypot(x + 228, z + 24);
    if (templeDist < 34) {
      h = lerp(h, 4.6, (1 - smoothstep(18, 33, templeDist)) * 0.94);
    }

    // Volcanic Cinder Caldera basin (248, 108) with raised rim & molten floor
    const caldDist = Math.hypot(x - 248, z - 108);
    if (caldDist < 68) {
      const rim = Math.exp(-Math.pow((caldDist - 40) / 14, 2)) * 11.5;
      const bowl = caldDist < 30 ? (1 - smoothstep(14, 30, caldDist)) * -8.5 : 0;
      h = lerp(h, 9.2 + rim + bowl, 1 - smoothstep(46, 68, caldDist));
    }

    // Frozen Lake basin (12, -252)
    const flDist = Math.hypot((x - 12) / 42, (z + 252) / 36);
    if (flDist < 1.32) {
      const fT = 1 - smoothstep(0.35, 1.25, flDist);
      h = lerp(h, WATER_LEVEL - 1.4, fT * 0.92);
    }

    // Glacier Maw Ice Cavern terrace (-56, -288)
    const iceCaveD = Math.hypot(x + 56, z + 288);
    if (iceCaveD < 28) {
      h = lerp(h, 6.2, (1 - smoothstep(12, 26, iceCaveD)) * 0.92);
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

    // Ashen Citadel castle plateau (108, -88)
    const castleDist = Math.hypot(x - 108, z + 88);
    if (castleDist < 42) {
      h = lerp(h, 11.4, (1 - smoothstep(19, 41, castleDist)) * 0.96);
    }

    // Shadow Crypt dungeon terrace (146, -116)
    const cryptDist = Math.hypot(x - 146, z + 116);
    if (cryptDist < 26) {
      h = lerp(h, 9.6, (1 - smoothstep(12, 25, cryptDist)) * 0.95);
    }

    // Elder Wyrm Roost (-148, -136)
    const nestNDist = Math.hypot(x + 148, z + 136);
    if (nestNDist < 38) {
      const nt = 1 - smoothstep(12, 36, nestNDist);
      h = Math.max(h, lerp(h, 18.2 + fine, nt));
    }

    // Emberwing Nest (168, 48)
    const nestEDist = Math.hypot(x - 168, z - 48);
    if (nestEDist < 36) {
      const et = 1 - smoothstep(11, 34, nestEDist);
      h = Math.max(h, lerp(h, 14.5 + fine, et));
    }

    // Remote Villages (flat comfortable building terraces)
    const villageSpots: Array<[number, number, number, number]> = [
      [38, 62, 26, 2.4],     // Oakhaven Hamlet
      [-148, 22, 24, 2.8],   // Duneward Outpost
      [18, -168, 24, 6.2],   // Frostwatch
    ];
    for (const [vx, vz, vr, vh] of villageSpots) {
      const vd = Math.hypot(x - vx, z - vz);
      if (vd < vr) {
        h = lerp(h, vh, (1 - smoothstep(vr * 0.55, vr, vd)) * 0.92);
      }
    }

    // Giant Hollow Ancient Trees (flat circular root-cave floor clearings)
    const hollowSpots: Array<[number, number, number, number]> = [
      [-54, 18, 17, 2.2],    // Elder Hollow Oak
      [86, 48, 17, 2.6],     // Heartwood Cavern
      [-18, -82, 17, 8.8],   // Crownroot Hollow
    ];
    for (const [hx, hz, hr, hh] of hollowSpots) {
      const hd = Math.hypot(x - hx, z - hz);
      if (hd < hr) {
        h = lerp(h, hh, (1 - smoothstep(hr * 0.48, hr, hd)) * 0.94);
      }
    }

    // Natural Outer Mountain Rim enclosing the 960m world cleanly
    const distFromCenter = Math.hypot(x * 0.98, z * 1.02);
    const ringWarp = fbm2D(x * 0.008, z * 0.008, 3, 2.0, 0.5, 808) * 32;
    const edgeStart = 368 + ringWarp;
    if (distFromCenter > edgeStart) {
      const t = smoothstep(edgeStart, edgeStart + 96, distFromCenter);
      const peaks = ridgeNoise2D(x * 0.015, z * 0.015, 4, 6060) * 52 + 18;
      h += Math.pow(t, 1.3) * peaks;
    }

    return h;
  }

  public getNormalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const eps = 0.7;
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

  public computeVertexColor(x: number, y: number, z: number, slope: number, outCol: THREE.Color): void {
    const bw = sampleBiomeWeights(x, z);
    const nLarge = fbm2D(x * 0.018, z * 0.018, 3, 2.0, 0.5, 41) * 0.5 + 0.5;
    const nFine = fbm2D(x * 0.075, z * 0.075, 2, 2.1, 0.5, 89) * 0.5 + 0.5;

    // 1. Enchanted Forest grass
    const fR = lerp(0.17, 0.28, nLarge) + (nFine - 0.5) * 0.05;
    const fG = lerp(0.26, 0.40, nLarge) + (nFine - 0.5) * 0.07;
    const fB = lerp(0.13, 0.19, nLarge) + (nFine - 0.5) * 0.04;

    // 2. Highland Mountain stone/moss
    const mR = 0.29 + nLarge * 0.08 + (nFine - 0.5) * 0.05;
    const mG = 0.30 + nLarge * 0.08 + (nFine - 0.5) * 0.05;
    const mB = 0.33 + nLarge * 0.08 + (nFine - 0.5) * 0.05;

    // 3. Semi-Arid Desert ochre sand & terracotta clay
    const dR = lerp(0.56, 0.72, nLarge) + (nFine - 0.5) * 0.06;
    const dG = lerp(0.45, 0.58, nLarge) + (nFine - 0.5) * 0.05;
    const dB = lerp(0.28, 0.36, nLarge) + (nFine - 0.5) * 0.04;

    // 4. Volcanic black basalt, ash, & faint ember cracks
    const crack = ridgeNoise2D(x * 0.055, z * 0.055, 2, 8181);
    const hotCrack = crack > 0.87 ? (crack - 0.87) * 7.2 : 0;
    const vR = lerp(0.14, 0.24, nFine) + hotCrack * 0.75;
    const vG = lerp(0.12, 0.19, nFine) + hotCrack * 0.22;
    const vB = lerp(0.12, 0.18, nFine);

    // 5. Whispering Swamp peat & mossy dark loam
    const sR = 0.15 + nFine * 0.05;
    const sG = 0.22 + nFine * 0.06;
    const sB = 0.13 + nFine * 0.04;

    // 6. Frozen snowfield & icy blue shadow
    const frR = lerp(0.72, 0.86, nLarge);
    const frG = lerp(0.78, 0.90, nLarge);
    const frB = lerp(0.84, 0.96, nLarge);

    let r = fR * bw.forest + mR * bw.mountain + dR * bw.desert + vR * bw.volcanic + sR * bw.swamp + frR * bw.frozen;
    let g = fG * bw.forest + mG * bw.mountain + dG * bw.desert + vG * bw.volcanic + sG * bw.swamp + frG * bw.frozen;
    let b = fB * bw.forest + mB * bw.mountain + dB * bw.desert + vB * bw.volcanic + sB * bw.swamp + frB * bw.frozen;

    // Golden meadow warmth near starting clearing
    const clearingDist = Math.hypot(x, z - 18);
    const meadow = (1 - smoothstep(10, 48, clearingDist)) * (nLarge * 0.6 + 0.25);
    r = lerp(r, 0.34, meadow * 0.38);
    g = lerp(g, 0.42, meadow * 0.38);
    b = lerp(b, 0.18, meadow * 0.32);

    // Paved stone landmarks (Ancient Ruins, Ashen Citadel, Sun Temple)
    const ruinsW = 1 - smoothstep(12, 24, Math.hypot(x + 38, z + 36));
    const castleW = 1 - smoothstep(18, 30, Math.hypot(x - 108, z + 88));
    const templeW = 1 - smoothstep(16, 30, Math.hypot(x + 228, z + 24));
    r = lerp(r, 0.32 + nFine * 0.05, Math.max(ruinsW, castleW) * 0.72);
    g = lerp(g, 0.32 + nFine * 0.05, Math.max(ruinsW, castleW) * 0.72);
    b = lerp(b, 0.30 + nFine * 0.05, Math.max(ruinsW, castleW) * 0.72);
    if (templeW > 0.01) {
      r = lerp(r, 0.66, templeW * 0.75);
      g = lerp(g, 0.54, templeW * 0.75);
      b = lerp(b, 0.36, templeW * 0.75);
    }

    // Winding dirt roads
    const pathWeight = this.getPathWeight(x, z);
    if (pathWeight > 0.01 && y > WATER_LEVEL + 0.2) {
      r = lerp(r, 0.42 + (nFine - 0.5) * 0.05, pathWeight * 0.75);
      g = lerp(g, 0.34 + (nFine - 0.5) * 0.04, pathWeight * 0.75);
      b = lerp(b, 0.23 + (nFine - 0.5) * 0.03, pathWeight * 0.75);
    }

    // Wet shoreline pebbles & sand
    if (bw.frozen < 0.5 && bw.volcanic < 0.55) {
      const sandBand = 1 - smoothstep(WATER_LEVEL + 0.2, WATER_LEVEL + 2.0, y);
      if (sandBand > 0 && bw.swamp < 0.45) {
        const wet = 1 - smoothstep(WATER_LEVEL - 0.8, WATER_LEVEL + 0.35, y);
        r = lerp(r, lerp(0.52, 0.27, wet), sandBand * 0.85);
        g = lerp(g, lerp(0.46, 0.26, wet), sandBand * 0.85);
        b = lerp(b, lerp(0.36, 0.23, wet), sandBand * 0.85);
      }
    }

    // Steep cliff rock exposure
    const rockW = smoothstep(0.14, 0.38, slope);
    if (rockW > 0.01) {
      const rr = bw.volcanic > 0.4 ? 0.14 : bw.desert > 0.4 ? 0.48 : 0.28;
      const rg = bw.volcanic > 0.4 ? 0.13 : bw.desert > 0.4 ? 0.36 : 0.29;
      const rb = bw.volcanic > 0.4 ? 0.14 : bw.desert > 0.4 ? 0.26 : 0.32;
      r = lerp(r, rr + nFine * 0.06, rockW * 0.85);
      g = lerp(g, rg + nFine * 0.06, rockW * 0.85);
      b = lerp(b, rb + nFine * 0.06, rockW * 0.85);
    }

    // High-altitude snowline across tall mountain ridges
    const snowLine = smoothstep(26.0, 38.0, y) * (1 - smoothstep(0.32, 0.62, slope)) * (1 - bw.volcanic * 0.7);
    if (snowLine > 0.01) {
      r = lerp(r, 0.82, snowLine * 0.88);
      g = lerp(g, 0.86, snowLine * 0.88);
      b = lerp(b, 0.92, snowLine * 0.88);
    }

    outCol.setRGB(clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1));
    outCol.convertSRGBToLinear();
  }

  public getSurfaceType(x: number, z: number, y?: number): SurfaceType {
    const h = y ?? this.getHeightAt(x, z);
    const biome = this.getBiomeAt(x, z);
    if (biome === 'swamp') return h < WATER_LEVEL + 0.25 ? 'water' : 'swamp';
    if (biome === 'frozen' && h > WATER_LEVEL) return 'snow';
    if (biome === 'volcanic') return this.getSlopeAt(x, z) > 0.22 ? 'rock' : 'ash';
    if (h < WATER_LEVEL + 0.15) return 'water';
    if (Math.hypot(x + 68, z + 52) < 13 || Math.hypot(x + 56, z + 288) < 15) return 'cave';
    if (Math.hypot(x + 38, z + 36) < 14.5 || Math.hypot(x - 108, z + 88) < 22 || Math.hypot(x + 228, z + 24) < 18) return 'stone';
    if (biome === 'desert' || h < WATER_LEVEL + 1.5) return 'sand';
    if (this.getPathWeight(x, z) > 0.35) return 'dirt';
    if (this.getSlopeAt(x, z) > 0.22 || h > 16.5) return 'rock';
    return 'grass';
  }

  public getLocationAt(x: number, z: number): { id: LocationId; name: string; subtitle: string } {
    for (const loc of WORLD_LOCATIONS) {
      if (loc.id === 'enchanted_forest') continue;
      if (Math.hypot(x - loc.x, z - loc.z) <= loc.radius) {
        return { id: loc.id, name: loc.name, subtitle: loc.subtitle };
      }
    }
    const forest = WORLD_LOCATIONS[0];
    return { id: forest.id, name: forest.name, subtitle: forest.subtitle };
  }

  /**
   * Generates a rich medieval fantasy cartographic world map texture featuring
   * parchment-meets-obsidian biome washes, rivers, roads, topographic contours,
   * landmark silhouettes, and subtle compass grid lines.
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
        const bw = sampleBiomeWeights(x, z);
        const riverW = this.getRiverWeight(x, z);

        // Medieval fantasy shaded parchment-slate biome palette
        let r =
          bw.forest * 56 +
          bw.mountain * 96 +
          bw.desert * 164 +
          bw.volcanic * 76 +
          bw.swamp * 52 +
          bw.frozen * 172;
        let g =
          bw.forest * 84 +
          bw.mountain * 94 +
          bw.desert * 134 +
          bw.volcanic * 44 +
          bw.swamp * 76 +
          bw.frozen * 192;
        let b =
          bw.forest * 52 +
          bw.mountain * 92 +
          bw.desert * 84 +
          bw.volcanic * 38 +
          bw.swamp * 58 +
          bw.frozen * 212;

        // Water bodies
        if (h < WATER_LEVEL || riverW > 0.35) {
          if (bw.frozen > 0.45) {
            r = 128; g = 188; b = 216;
          } else if (bw.swamp > 0.4) {
            r = 46; g = 74; b = 56;
          } else {
            const deep = clamp((WATER_LEVEL - h) / 4, 0, 1);
            r = lerp(52, 22, deep);
            g = lerp(118, 62, deep);
            b = lerp(142, 96, deep);
          }
        } else if (Math.hypot(x - 248, z - 108) < 25) {
          // Molten lava caldera glow
          r = 210; g = 86; b = 34;
        } else {
          // Relief shading + crisp topographic contours every 7m
          const shade = clamp(0.76 + (h / 28) * 0.42, 0.65, 1.24);
          r *= shade;
          g *= shade;
          b *= shade;
          if (Math.abs((h % 7) - 3.5) > 3.22) {
            r *= 0.8; g *= 0.78; b *= 0.76;
          }
        }

        // Subtle aged vignette around world edge
        const edge = Math.hypot(x, z) / half;
        if (edge > 0.8) {
          const vig = 1 - smoothstep(0.8, 1.05, edge) * 0.45;
          r *= vig; g *= vig; b *= vig;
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

    // Subtle cartographic rhumb grid
    ctx.strokeStyle = 'rgba(232, 204, 148, 0.08)';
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

    // Winding rivers
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(66, 166, 198, 0.78)';
    ctx.lineWidth = Math.max(3, size * 0.0085);
    for (const [x1, z1, x2, z2] of RIVER_SEGMENTS) {
      const [sx, sy] = toPx(x1, z1);
      const [ex, ey] = toPx(x2, z2);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Dark-cased sandy roads linking biomes
    ctx.strokeStyle = 'rgba(22, 16, 10, 0.62)';
    ctx.lineWidth = Math.max(3.6, size * 0.009);
    for (const [x1, z1, x2, z2] of PATH_SEGMENTS) {
      const [sx, sy] = toPx(x1, z1);
      const [ex, ey] = toPx(x2, z2);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(228, 198, 138, 0.9)';
    ctx.lineWidth = Math.max(1.8, size * 0.0042);
    for (const [x1, z1, x2, z2] of PATH_SEGMENTS) {
      const [sx, sy] = toPx(x1, z1);
      const [ex, ey] = toPx(x2, z2);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Subtle medieval region watermarks etched on parchment
    ctx.font = `600 ${Math.round(size * 0.022)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 240, 204, 0.42)';
    const labels: Array<[string, number, number]> = [
      ['ENCHANTED FOREST', 0, 42],
      ['SUNBAKED BARRENS', -235, 65],
      ['ASHEN WASTES', 240, 175],
      ['WHISPERING SWAMP', -112, 152],
      ['FROZEN REACHES', 12, -328],
      ['HIGHLAND PEAKS', 72, -162],
    ];
    for (const [txt, lx, lz] of labels) {
      const [px, py] = toPx(lx, lz);
      ctx.fillText(txt, px, py);
    }

    // Architectural footprints (Castle & Sun Temple)
    const [cx, cz] = toPx(108, -88);
    const box = (30 / this.size) * size;
    ctx.strokeStyle = 'rgba(244, 196, 148, 0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - box * 0.5, cz - box * 0.5, box, box);

    const [tx, tz] = toPx(-228, -24);
    ctx.beginPath();
    ctx.arc(tx, tz, (16 / this.size) * size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    return canvas.toDataURL('image/jpeg', 0.88);
  }

  public dispose(): void {
    this.material.dispose();
  }
}
