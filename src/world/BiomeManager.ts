import type { BiomeId } from '../types/game';
import { clamp, fbm2D, smoothstep } from '../utils/noise';

export interface BiomeWeights {
  forest: number;
  mountain: number;
  desert: number;
  volcanic: number;
  swamp: number;
  frozen: number;
  dominant: BiomeId;
}

/**
 * Computes smooth, continuous biome blending across the entire 960x960 open world.
 * Transitions are warped by low-frequency noise so regions flow organically with
 * zero sharp artificial grid boundaries.
 */
export function sampleBiomeWeights(x: number, z: number): BiomeWeights {
  const wx = x + fbm2D(x * 0.0055, z * 0.0055, 2, 2.0, 0.5, 421) * 58;
  const wz = z + fbm2D(x * 0.0055, z * 0.0055, 2, 2.0, 0.5, 797) * 58;

  // Frozen Region: Far North (z < -165)
  const frozen = smoothstep(-145, -245, wz) * (1 - smoothstep(140, 290, Math.abs(wx - 8)));

  // Volcanic Region: East / Southeast (around x=220, z=92)
  const dVolc = Math.hypot((wx - 235) / 145, (wz - 85) / 155);
  const volcanic = 1 - smoothstep(0.55, 1.32, dVolc);

  // Semi-Arid / Desert Region: West (around x=-225, z=-15)
  const dDes = Math.hypot((wx + 235) / 145, (wz + 10) / 145);
  const desert = 1 - smoothstep(0.55, 1.35, dDes);

  // Swamp Region: Southwest (around x=-102, z=88)
  const dSwamp = Math.hypot((wx + 102) / 96, (wz - 92) / 88);
  const swamp = 1 - smoothstep(0.42, 1.18, dSwamp);

  // Mountain Region: Central-North crescent & high rim
  const dMtn = Math.hypot((wx - 44) / 140, (wz + 92) / 76);
  const dMtnNW = Math.hypot((wx + 128) / 95, (wz + 118) / 80);
  const mountain = clamp(
    Math.max(
      (1 - smoothstep(0.45, 1.25, dMtn)) * 0.92,
      (1 - smoothstep(0.42, 1.15, dMtnNW)) * 0.85,
      smoothstep(275, 420, Math.hypot(x, z)) * 0.9
    ),
    0,
    1
  );

  // Enchanted Forest anchors the heart of the world and fills transitional valleys
  const used = Math.max(frozen, volcanic, desert, swamp, mountain * 0.82);
  const forest = clamp(1 - used * 0.88, 0.05, 1);

  const sum = forest + mountain + desert + volcanic + swamp + frozen;
  const f = forest / sum;
  const m = mountain / sum;
  const d = desert / sum;
  const v = volcanic / sum;
  const s = swamp / sum;
  const fr = frozen / sum;

  let dominant: BiomeId = 'forest';
  let maxW = f;
  if (m > maxW) { maxW = m; dominant = 'mountain'; }
  if (d > maxW) { maxW = d; dominant = 'desert'; }
  if (v > maxW) { maxW = v; dominant = 'volcanic'; }
  if (s > maxW) { maxW = s; dominant = 'swamp'; }
  if (fr > maxW) { dominant = 'frozen'; }

  return { forest: f, mountain: m, desert: d, volcanic: v, swamp: s, frozen: fr, dominant };
}

export interface BiomeAtmosphere {
  fogTint: string;
  fogMul: number;
  ambientWarmth: number;
  label: string;
}

export const BIOME_ATMOSPHERE: Record<BiomeId, BiomeAtmosphere> = {
  forest: { fogTint: '#7a9488', fogMul: 1.0, ambientWarmth: 0.0, label: 'Enchanted Forest' },
  mountain: { fogTint: '#8a9db2', fogMul: 0.88, ambientWarmth: -0.05, label: 'Highland Peaks' },
  desert: { fogTint: '#c9a679', fogMul: 1.08, ambientWarmth: 0.22, label: 'Sunbaked Barrens' },
  volcanic: { fogTint: '#593b32', fogMul: 1.38, ambientWarmth: 0.35, label: 'Ashen Wastes' },
  swamp: { fogTint: '#4f6454', fogMul: 1.65, ambientWarmth: -0.1, label: 'Whispering Swamp' },
  frozen: { fogTint: '#a6c4dc', fogMul: 1.24, ambientWarmth: -0.28, label: 'Frozen Reaches' },
};
