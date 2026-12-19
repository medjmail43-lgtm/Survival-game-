export interface TouchInputState {
  moveX: number; // -1..1
  moveY: number; // -1 (back) .. 1 (forward)
  sprint: boolean;
  autoRun: boolean;
  crouch: boolean;
  jump: boolean;
}

export class InputManager {
  public readonly keys = new Set<string>();
  public pointerLocked = false;
  public sensitivity = 1.0;
  public invertY = false;

  public readonly touch: TouchInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    autoRun: false,
    crouch: false,
    jump: false,
  };

  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private active = false;

  private readonly target: HTMLElement;
  private readonly onPauseRequest: () => void;
  private readonly onPointerLockChange?: (locked: boolean) => void;
  private readonly onFirstGesture?: () => void;
  private readonly onPrimaryClick?: () => void;
  private gestureFired = false;

  private readonly boundKeyDown: (e: KeyboardEvent) => void;
  private readonly boundKeyUp: (e: KeyboardEvent) => void;
  private readonly boundMouseMove: (e: MouseEvent) => void;
  private readonly boundMouseDown: (e: MouseEvent) => void;
  private readonly boundMouseUp: () => void;
  private readonly boundPointerLockChange: () => void;
  private readonly boundBlur: () => void;

  constructor(
    target: HTMLElement,
    onPauseRequest: () => void,
    onPointerLockChange?: (locked: boolean) => void,
    onFirstGesture?: () => void,
    onPrimaryClick?: () => void
  ) {
    this.target = target;
    this.onPauseRequest = onPauseRequest;
    this.onPointerLockChange = onPointerLockChange;
    this.onFirstGesture = onFirstGesture;
    this.onPrimaryClick = onPrimaryClick;

    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundMouseMove = (e) => this.handleMouseMove(e);
    this.boundMouseDown = (e) => this.handleMouseDown(e);
    this.boundMouseUp = () => {
      this.isDraggingLook = false;
    };
    this.boundPointerLockChange = () => this.handlePointerLockChange();
    this.boundBlur = () => {
      this.keys.clear();
      this.isDraggingLook = false;
    };

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    this.target.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    window.addEventListener('blur', this.boundBlur);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.isDraggingLook = false;
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;
      this.touch.moveX = 0;
      this.touch.moveY = 0;
      this.touch.jump = false;
      this.touch.autoRun = false;
      this.exitPointerLock();
    }
  }

  public requestPointerLock(): void {
    try {
      if (document.pointerLockElement !== this.target && this.target.requestPointerLock) {
        const res = this.target.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Iframe or browser declined pointer lock; drag-to-look fallback remains active.
          });
        }
      }
    } catch {
      // Safe fallback to drag-to-look
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  public addTouchLook(dx: number, dy: number): void {
    if (!this.active) return;
    this.lookDeltaX += dx * 1.4;
    this.lookDeltaY += dy * 1.4;
  }

  public consumeLookDelta(): { x: number; y: number } {
    const scale = 0.0022 * this.sensitivity;
    const x = this.lookDeltaX * scale;
    const y = this.lookDeltaY * scale * (this.invertY ? -1 : 1);
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { x, y };
  }

  public getMoveAxes(): { x: number; z: number } {
    let x = this.touch.moveX;
    let z = this.touch.moveY;
    if (this.touch.autoRun && z < 1) {
      z = 1;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z -= 1;

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  public isSprinting(): boolean {
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touch.sprint ||
      this.touch.autoRun
    );
  }

  public isCrouching(): boolean {
    return this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touch.crouch;
  }

  public isJumping(): boolean {
    return this.keys.has('Space') || this.touch.jump;
  }

  private fireGesture(): void {
    if (!this.gestureFired && this.onFirstGesture) {
      this.gestureFired = true;
      this.onFirstGesture();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.fireGesture();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.active) {
        e.preventDefault();
        this.onPauseRequest();
      }
      return;
    }
    if (!this.active) return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    this.fireGesture();
    if (!this.active || e.button !== 0) return;
    if (this.pointerLocked) {
      this.onPrimaryClick?.();
      return;
    }
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.requestPointerLock();
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.active) return;
    if (this.pointerLocked) {
      // Clamp sudden browser warp spikes
      const dx = Math.max(-140, Math.min(140, e.movementX || 0));
      const dy = Math.max(-140, Math.min(140, e.movementY || 0));
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.lookDeltaX += dx * 1.15;
      this.lookDeltaY += dy * 1.15;
    }
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.target;
    this.onPointerLockChange?.(this.pointerLocked);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    this.target.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    window.removeEventListener('blur', this.boundBlur);
  }
}
