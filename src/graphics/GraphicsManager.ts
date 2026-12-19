import {
  ConcretePresetId,
  GRAPHICS_STORAGE_KEY,
  GraphicsConfig,
  GraphicsPresetId,
  GraphicsStatus,
} from './types';
import { createDefaultAutoConfig, createPresetConfig, PRESET_CONFIGS } from './QualityPresets';
import { AutoGraphicsController, detectInitialGraphics } from './AutoGraphics';
import { PerformanceMonitor } from './PerformanceMonitor';
import { DynamicResolution } from './DynamicResolution';

export class GraphicsManager {
  public config: GraphicsConfig;
  public activePreset: ConcretePresetId;
  public readonly gpuName: string;
  public readonly isSoftwareGl: boolean;
  public readonly isMobile: boolean;
  public readonly monitor = new PerformanceMonitor();
  public readonly dynamicRes = new DynamicResolution();
  private readonly autoCtrl: AutoGraphicsController;

  constructor(isMobile: boolean) {
    this.isMobile = isMobile;
    const detected = detectInitialGraphics(isMobile);
    this.gpuName = detected.gpuName;
    this.isSoftwareGl = detected.isSoftwareGl;
    this.autoCtrl = new AutoGraphicsController(isMobile);

    const saved = this.loadSaved();
    if (saved) {
      this.config = saved;
      this.activePreset = saved.preset === 'auto' ? detected.recommendedPreset : saved.preset;
    } else {
      this.activePreset = detected.recommendedPreset;
      this.config = {
        ...createDefaultAutoConfig(isMobile),
        ...PRESET_CONFIGS[detected.recommendedPreset],
        preset: 'auto',
        adaptiveEnabled: true,
        resolutionScale: detected.recommendedScale,
      };
    }
  }

  private loadSaved(): GraphicsConfig | null {
    try {
      const raw = localStorage.getItem(GRAPHICS_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<GraphicsConfig>;
      if (!parsed || typeof parsed !== 'object' || !parsed.preset) return null;
      const base = createDefaultAutoConfig(this.isMobile);
      return { ...base, ...parsed };
    } catch {
      return null;
    }
  }

  public save(): void {
    try {
      localStorage.setItem(GRAPHICS_STORAGE_KEY, JSON.stringify(this.config));
    } catch {
      // Ignore quota errors inside restricted webviews
    }
  }

  public selectPreset(preset: GraphicsPresetId): GraphicsConfig {
    if (preset === 'auto') {
      const detected = detectInitialGraphics(this.isMobile);
      this.activePreset = detected.recommendedPreset;
      this.config = {
        preset: 'auto',
        adaptiveEnabled: true,
        ...PRESET_CONFIGS[detected.recommendedPreset],
        resolutionScale: detected.recommendedScale,
      };
    } else {
      this.activePreset = preset;
      this.config = createPresetConfig(preset, false);
    }
    this.monitor.reset();
    this.save();
    return { ...this.config };
  }

  public updateManual(partial: Partial<GraphicsConfig>): GraphicsConfig {
    this.config = {
      ...this.config,
      ...partial,
      preset: partial.preset ?? this.config.preset,
    };
    if (partial.preset && partial.preset !== 'auto') {
      this.activePreset = partial.preset;
    }
    this.save();
    return { ...this.config };
  }

  public restoreDefaults(): GraphicsConfig {
    return this.selectPreset('auto');
  }

  public tick(dt: number): boolean {
    this.monitor.recordFrame(dt);
    const result = this.autoCtrl.evaluate(dt, this.monitor.currentFps, this.config, this.activePreset);
    if (result) {
      this.activePreset = result.nextPreset;
      this.config = { ...this.config, ...result.patch };
      return true;
    }
    return false;
  }

  public getStatus(): GraphicsStatus {
    return {
      fps: this.monitor.currentFps,
      avgFrameMs: Math.round(this.monitor.avgFrameMs * 10) / 10,
      activePreset: this.activePreset,
      effectiveResolutionScale: this.config.resolutionScale,
      mode: this.config.preset,
      gpuName: this.gpuName,
    };
  }
}
