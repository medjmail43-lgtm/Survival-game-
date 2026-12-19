export type GraphicsPresetId = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export type ConcretePresetId = 'low' | 'medium' | 'high' | 'ultra';
export type QualityTier3 = 'low' | 'medium' | 'high';
export type ToggleQualityTier = 'off' | 'low' | 'medium' | 'high';
export type PostProcessTier = 'off' | 'low' | 'high';
export type LodTier = 'performance' | 'balanced' | 'quality';
export type ViewDistanceTier = 'near' | 'medium' | 'far';

export interface GraphicsConfig {
  preset: GraphicsPresetId;
  adaptiveEnabled: boolean;
  resolutionScale: number; // 0.55..1.5
  shadows: ToggleQualityTier;
  viewDistance: ViewDistanceTier;
  vegetationDensity: QualityTier3;
  textureQuality: QualityTier3;
  waterQuality: QualityTier3;
  postProcessing: PostProcessTier;
  ambientOcclusion: PostProcessTier;
  particles: QualityTier3;
  antiAliasing: boolean;
  grassQuality: QualityTier3;
  lod: LodTier;
}

export interface GraphicsStatus {
  fps: number;
  avgFrameMs: number;
  activePreset: ConcretePresetId;
  effectiveResolutionScale: number;
  mode: GraphicsPresetId;
  gpuName: string;
}

export const GRAPHICS_STORAGE_KEY = 'eclipse_graphics_v2';
