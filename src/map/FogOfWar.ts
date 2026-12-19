import { TERRAIN_SIZE } from '../types/game';

const STORAGE_KEY = 'eclipse_fog_v1';
const GRID_RES = 48; // 48x48 = 2304 compact explored cells across 960m (20m per cell)

/**
 * Persistent fog-of-war exploration tracker.
 * Reveals circular areas around the player as they travel across the 6 biomes
 * and renders a crisp soft parchment-shadow overlay texture for the World Map.
 */
export class FogOfWar {
  private readonly cells: Uint8Array;
  private dirty = true;
  private lastCellX = -1;
  private lastCellZ = -1;
  private canvas: HTMLCanvasElement | null = null;
  private cachedUrl = '';

  constructor() {
    this.cells = new Uint8Array(GRID_RES * GRID_RES);
    this.load();
    // Always reveal the starting clearing & immediate trailhead on new games
    this.reveal(0, 18, 86);
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw || raw.length !== GRID_RES * GRID_RES) return;
      for (let i = 0; i < raw.length; i++) {
        this.cells[i] = raw.charCodeAt(i) === 49 ? 1 : 0;
      }
    } catch {
      // ignore storage errors
    }
  }

  public save(): void {
    try {
      let s = '';
      for (let i = 0; i < this.cells.length; i++) {
        s += this.cells[i] ? '1' : '0';
      }
      localStorage.setItem(STORAGE_KEY, s);
    } catch {
      // ignore storage errors
    }
  }

  public reveal(worldX: number, worldZ: number, radiusMeters = 72): boolean {
    const half = TERRAIN_SIZE * 0.5;
    const cellSize = TERRAIN_SIZE / GRID_RES;
    const cx = Math.floor((worldX + half) / cellSize);
    const cz = Math.floor((worldZ + half) / cellSize);
    if (cx === this.lastCellX && cz === this.lastCellZ) return false;
    this.lastCellX = cx;
    this.lastCellZ = cz;

    const rCells = Math.ceil(radiusMeters / cellSize);
    let changed = false;
    for (let dz = -rCells; dz <= rCells; dz++) {
      const nz = cz + dz;
      if (nz < 0 || nz >= GRID_RES) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= GRID_RES) continue;
        if (dx * dx + dz * dz <= rCells * rCells) {
          const idx = nz * GRID_RES + nx;
          if (!this.cells[idx]) {
            this.cells[idx] = 1;
            changed = true;
          }
        }
      }
    }
    if (changed) {
      this.dirty = true;
      this.save();
    }
    return changed;
  }

  public isExplored(worldX: number, worldZ: number): boolean {
    const half = TERRAIN_SIZE * 0.5;
    const cellSize = TERRAIN_SIZE / GRID_RES;
    const cx = Math.max(0, Math.min(GRID_RES - 1, Math.floor((worldX + half) / cellSize)));
    const cz = Math.max(0, Math.min(GRID_RES - 1, Math.floor((worldZ + half) / cellSize)));
    return this.cells[cz * GRID_RES + cx] === 1;
  }

  public getExploredPercent(): number {
    let count = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i]) count++;
    return Math.round((count / this.cells.length) * 100);
  }

  /**
   * Produces a soft-edged fog-of-war PNG overlay (only rebuilt when new ground is uncovered).
   */
  public getOverlayDataUrl(): string {
    if (!this.dirty && this.cachedUrl) return this.cachedUrl;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 192;
      this.canvas.height = 192;
    }
    const ctx = this.canvas.getContext('2d')!;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(11, 14, 19, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Cut out explored territory with soft feathered radial brush
    ctx.globalCompositeOperation = 'destination-out';
    const stepX = w / GRID_RES;
    const stepY = h / GRID_RES;
    for (let z = 0; z < GRID_RES; z++) {
      for (let x = 0; x < GRID_RES; x++) {
        if (!this.cells[z * GRID_RES + x]) continue;
        const px = (x + 0.5) * stepX;
        const py = (z + 0.5) * stepY;
        const grad = ctx.createRadialGradient(px, py, stepX * 0.25, px, py, stepX * 1.45);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, stepX * 1.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    this.cachedUrl = this.canvas.toDataURL('image/png');
    this.dirty = false;
    return this.cachedUrl;
  }
}
