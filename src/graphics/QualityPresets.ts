import type { ConcretePresetId, GraphicsConfig } from './types';

export const PRESET_CONFIGS: Record<ConcretePresetId, Omit<GraphicsConfig, 'preset' | 'adaptiveEnabled'>> = {
  low: {
    resolutionScale: 0.72,
    shadows: 'off',
    viewDistance: 'near',
    vegetationDensity: 'low',
    textureQuality: 'low',
    waterQuality: 'low',
    postProcessing: 'off',
    ambientOcclusion: 'off',
    particles: 'low',
    antiAliasing: false,
    grassQuality: 'low',
    lod: 'performance',
  },
  medium: {
    resolutionScale: 0.9,
    shadows: 'low',
    viewDistance: 'medium',
    vegetationDensity: 'medium',
    textureQuality: 'medium',
    waterQuality: 'medium',
    postProcessing: 'low',
    ambientOcclusion: 'low',
    particles: 'medium',
    antiAliasing: false,
    grassQuality: 'medium',
    lod: 'balanced',
  },
  high: {
    resolutionScale: 1.0,
    shadows: 'medium',
    viewDistance: 'far',
    vegetationDensity: 'high',
    textureQuality: 'high',
    waterQuality: 'high',
    postProcessing: 'low',
    ambientOcclusion: 'high',
    particles: 'high',
    antiAliasing: true,
    grassQuality: 'high',
    lod: 'quality',
  },
  ultra: {
    resolutionScale: 1.25,
    shadows: 'high',
    viewDistance: 'far',
    vegetationDensity: 'high',
    textureQuality: 'high',
    waterQuality: 'high',
    postProcessing: 'high',
    ambientOcclusion: 'high',
    particles: 'high',
    antiAliasing: true,
    grassQuality: 'high',
    lod: 'quality',
  },
};

export function createPresetConfig(preset: ConcretePresetId, adaptiveEnabled = false): GraphicsConfig {
  return {
    preset,
    adaptiveEnabled,
    ...PRESET_CONFIGS[preset],
  };
}

export function createDefaultAutoConfig(isMobile: boolean): GraphicsConfig {
  const base: ConcretePresetId = isMobile ? 'medium' : 'high';
  return {
    preset: 'auto',
    adaptiveEnabled: true,
    ...PRESET_CONFIGS[base],
    resolutionScale: isMobile ? 0.88 : 1.0,
    shadows: isMobile ? 'low' : 'medium',
  };
}

export function viewDistanceToMeters(tier: GraphicsConfig['viewDistance'], isMobile: boolean): number {
  if (tier === 'near') return isMobile ? 215 : 270;
  if (tier === 'medium') return isMobile ? 310 : 395;
  return isMobile ? 410 : 560;
}

export function vegetationDensityFactor(tier: GraphicsConfig['vegetationDensity']): number {
  if (tier === 'low') return 0.58;
  if (tier === 'medium') return 0.84;
  return 1.0;
}

export function grassDistanceMeters(tier: GraphicsConfig['grassQuality']): number {
  if (tier === 'low') return 42;
  if (tier === 'medium') return 66;
  return 96;
}

export function particleDistanceMeters(tier: GraphicsConfig['particles']): number {
  if (tier === 'low') return 60;
  if (tier === 'medium') return 95;
  return 140;
}
