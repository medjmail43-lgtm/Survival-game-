import type { ConcretePresetId, GraphicsConfig } from './types';
import { PRESET_CONFIGS } from './QualityPresets';

export interface GpuDetectionResult {
  gpuName: string;
  isSoftwareGl: boolean;
  recommendedPreset: ConcretePresetId;
  recommendedScale: number;
}

/**
 * Detects real GPU capabilities, screen dimensions, device memory, and runs a
 * fast micro-benchmark to choose an accurate starting graphics preset.
 */
export function detectInitialGraphics(isMobile: boolean): GpuDetectionResult {
  let gpuName = 'WebGL Device';
  let isSoftwareGl = false;

  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 64;
    probeCanvas.height = 64;
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return { gpuName: 'Unavailable', isSoftwareGl: true, recommendedPreset: 'low', recommendedScale: 0.72 };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      gpuName = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || gpuName);
    }
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);

    // Quick lightweight shader clear/fill timing benchmark (< 8ms)
    const t0 = performance.now();
    gl.clearColor(0.1, 0.12, 0.15, 1.0);
    for (let i = 0; i < 6; i++) {
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.finish();
    const benchMs = performance.now() - t0;

    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const nav = navigator as Navigator & { deviceMemory?: number; hardwareConcurrency?: number };
    const memGb = nav.deviceMemory ?? (isMobile ? 4 : 8);
    const cores = nav.hardwareConcurrency ?? 4;
    const pixels = window.screen.width * window.screen.height * Math.min(window.devicePixelRatio || 1, 2);

    const lowEndGpu = /Adreno\s*\(TM\)\s*(5|610|612|618|619)|Mali-(G5|G71|G72|T8)|PowerVR|Intel\s*(HD|UHD)/i.test(gpuName);
    const highEndGpu = /RTX|RX\s*6|RX\s*7|Apple\s*(M1|M2|M3|M4|A16|A17|A18)|Adreno\s*\(TM\)\s*(7|8)/i.test(gpuName);

    if (isSoftwareGl || benchMs > 18 || (isMobile && (memGb <= 4 || lowEndGpu))) {
      return { gpuName, isSoftwareGl, recommendedPreset: 'low', recommendedScale: isMobile ? 0.76 : 0.9 };
    }
    if (!isMobile && highEndGpu && memGb >= 8 && cores >= 6) {
      return { gpuName, isSoftwareGl, recommendedPreset: 'ultra', recommendedScale: 1.15 };
    }
    if (isMobile || memGb <= 6 || pixels > 2800000) {
      return { gpuName, isSoftwareGl, recommendedPreset: 'medium', recommendedScale: isMobile ? 0.88 : 1.0 };
    }
    return { gpuName, isSoftwareGl, recommendedPreset: 'high', recommendedScale: 1.0 };
  } catch {
    return { gpuName, isSoftwareGl: false, recommendedPreset: isMobile ? 'low' : 'medium', recommendedScale: isMobile ? 0.78 : 1.0 };
  }
}

export class AutoGraphicsController {
  private readonly targetFps: number;
  private cooldownTimer = 8.0; // Allow initial world warm-up before any adjustment
  private slowDuration = 0;
  private fastDuration = 0;

  constructor(isMobile: boolean) {
    this.targetFps = isMobile ? 30 : 54;
  }

  /**
   * Monitors sustained FPS with hysteresis so presets never thrash rapidly.
   * Returns a partial config update when an automatic step-down or step-up is warranted.
   */
  public evaluate(
    dt: number,
    fps: number,
    current: GraphicsConfig,
    currentPreset: ConcretePresetId
  ): { nextPreset: ConcretePresetId; patch: Partial<GraphicsConfig> } | null {
    if (!current.adaptiveEnabled) return null;

    this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    if (this.cooldownTimer > 0) return null;

    const order: ConcretePresetId[] = ['low', 'medium', 'high', 'ultra'];
    const idx = order.indexOf(currentPreset);

    if (fps < this.targetFps - 5) {
      this.slowDuration += dt;
      this.fastDuration = 0;
      if (this.slowDuration >= 3.8) {
        this.slowDuration = 0;
        this.cooldownTimer = 9.0;
        // First nudge resolution scale down gently before dropping whole preset tier
        if (current.resolutionScale > 0.62) {
          return {
            nextPreset: currentPreset,
            patch: { resolutionScale: Math.max(0.58, Number((current.resolutionScale - 0.1).toFixed(2))) },
          };
        }
        if (idx > 0) {
          const lower = order[idx - 1];
          return { nextPreset: lower, patch: { ...PRESET_CONFIGS[lower] } };
        }
      }
    } else if (fps > this.targetFps + 14) {
      this.fastDuration += dt;
      this.slowDuration = 0;
      if (this.fastDuration >= 11.0 && idx < order.length - 1) {
        this.fastDuration = 0;
        this.cooldownTimer = 14.0;
        const higher = order[idx + 1];
        return { nextPreset: higher, patch: { ...PRESET_CONFIGS[higher] } };
      }
    } else {
      this.slowDuration = Math.max(0, this.slowDuration - dt * 0.5);
      this.fastDuration = Math.max(0, this.fastDuration - dt * 0.5);
    }

    return null;
  }
}
