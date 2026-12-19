import type { WebGLRenderer } from 'three';

/**
 * Applies resolution scaling safely relative to device pixel ratio, keeping
 * mobile GPUs like Adreno 610 (Galaxy A05s) cool and responsive.
 */
export class DynamicResolution {
  private lastAppliedRatio = 0;

  public apply(
    renderer: WebGLRenderer,
    scale: number,
    isMobile: boolean,
    isSoftwareGl: boolean
  ): number {
    if (isSoftwareGl) {
      if (this.lastAppliedRatio !== 1) {
        renderer.setPixelRatio(1);
        this.lastAppliedRatio = 1;
      }
      return 1;
    }

    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const maxCap = isMobile ? 1.5 : 2.0;
    const ratio = Math.max(0.55, Math.min(maxCap, nativeDpr * Math.max(0.55, Math.min(1.5, scale))));

    if (Math.abs(ratio - this.lastAppliedRatio) > 0.02) {
      renderer.setPixelRatio(ratio);
      this.lastAppliedRatio = ratio;
    }
    return ratio;
  }

  public getEffectiveScale(): number {
    return this.lastAppliedRatio || 1;
  }
}
