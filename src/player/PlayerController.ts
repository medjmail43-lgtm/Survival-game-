import * as THREE from 'three';
import { SurfaceType, WATER_LEVEL } from '../types/game';
import type { WorldManager } from '../world/WorldManager';
import type { InputManager } from '../core/InputManager';
import type { PlayerCamera } from './PlayerCamera';
import { clamp } from '../utils/noise';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wishDir = new THREE.Vector3();

export class PlayerController {
  public readonly position = new THREE.Vector3(0, 1.5, 18);
  public readonly velocity = new THREE.Vector3();

  public readonly radius = 0.45;
  public health = 100;
  public readonly maxHealth = 100;
  public stamina = 100;
  public readonly maxStamina = 100;

  public isGrounded = true;
  public isSprinting = false;
  public isCrouching = false;
  public isSwimming = false;
  public isUnderwater = false;
  public currentSurface: SurfaceType = 'grass';
  public horizontalSpeed = 0;

  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private wasJumpPressed = false;
  private footstepAccum = 0;
  private readonly gravity = 22.5;
  private readonly jumpSpeed = 8.4;

  private readonly world: WorldManager;
  private readonly cameraRig: PlayerCamera;
  private readonly onFootstep?: (surface: SurfaceType, sprinting: boolean) => void;
  private readonly onLand?: (surface: SurfaceType, impact: number) => void;

  constructor(
    world: WorldManager,
    cameraRig: PlayerCamera,
    onFootstep?: (surface: SurfaceType, sprinting: boolean) => void,
    onLand?: (surface: SurfaceType, impact: number) => void
  ) {
    this.world = world;
    this.cameraRig = cameraRig;
    this.onFootstep = onFootstep;
    this.onLand = onLand;
    this.respawn();
  }

  public respawn(): void {
    this.position.set(0, this.world.getGroundHeightAt(0, 18, 10).height + 0.05, 18);
    this.velocity.set(0, 0, 0);
    this.cameraRig.yaw = 0.36; // Frames Waystone, Forest path, Ruins ridge, and distant peaks
    this.cameraRig.pitch = -0.02;
    this.stamina = this.maxStamina;
    this.health = this.maxHealth;
    this.isGrounded = true;
    this.isSwimming = false;
    this.isUnderwater = false;
  }

  public update(dt: number, input: InputManager): void {
    const look = input.consumeLookDelta();
    this.cameraRig.addLook(look.x, look.y);

    const axes = input.getMoveAxes();
    const wantsJump = input.isJumping();
    if (wantsJump && !this.wasJumpPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
    this.wasJumpPressed = wantsJump;

    this.isCrouching = input.isCrouching() && !this.isSwimming;
    const moving = Math.hypot(axes.x, axes.z) > 0.1;

    // Sprint & stamina logic
    const wantsSprint = input.isSprinting() && moving && !this.isCrouching && axes.z > -0.1;
    if (wantsSprint && this.stamina > (this.isSprinting ? 1 : 14)) {
      this.isSprinting = true;
      this.stamina = Math.max(0, this.stamina - (this.isSwimming ? 14 : 18) * dt);
    } else {
      this.isSprinting = false;
      const regen = moving ? 10 : 21;
      this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);
    }

    // Horizontal wish direction aligned with camera yaw
    _forward.set(-Math.sin(this.cameraRig.yaw), 0, -Math.cos(this.cameraRig.yaw));
    _right.set(Math.cos(this.cameraRig.yaw), 0, -Math.sin(this.cameraRig.yaw));
    _wishDir.set(0, 0, 0).addScaledVector(_forward, axes.z).addScaledVector(_right, axes.x);
    if (_wishDir.lengthSq() > 1e-5) _wishDir.normalize();

    const maxSpeed = this.isSwimming
      ? this.isSprinting
        ? 5.6
        : 3.9
      : this.isCrouching
        ? 3.1
        : this.isSprinting
          ? 9.2
          : 5.5;

    const accel = this.isGrounded ? 14.0 : this.isSwimming ? 6.5 : 4.2;
    const decel = this.isGrounded ? 11.5 : this.isSwimming ? 4.8 : 1.8;

    const targetVx = _wishDir.x * maxSpeed;
    const targetVz = _wishDir.z * maxSpeed;
    const blend = moving ? accel : decel;

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, blend, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, blend, dt);

    // Check slope resistance when moving uphill onto very steep cliffs
    const prevGround = this.world.getGroundHeightAt(this.position.x, this.position.z, this.position.y);
    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const nextGround = this.world.getGroundHeightAt(nextX, nextZ, this.position.y);
    const stepDeltaY = nextGround.height - prevGround.height;
    const stepDist = Math.hypot(this.velocity.x * dt, this.velocity.z * dt);

    if (stepDist > 0.001 && stepDeltaY > 0.42 && stepDeltaY / stepDist > 1.38 && !this.isSwimming) {
      // Too steep to walk directly up — gently deflect/block upward movement
      this.velocity.x *= 0.25;
      this.velocity.z *= 0.25;
    }

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Resolve tree, rock, ruins pillar, and cave wall sliding collisions
    this.world.resolveHorizontalCollision(this.position, this.radius);

    // Sample updated ground height & water depth
    const groundInfo = this.world.getGroundHeightAt(this.position.x, this.position.z, this.position.y);
    const waterDepth = WATER_LEVEL - groundInfo.height;
    this.isSwimming = waterDepth > 0.85 && this.position.y < WATER_LEVEL - 0.15;

    if (this.isSwimming) {
      this.isGrounded = false;
      this.coyoteTimer = 0;
      const targetFloatY = WATER_LEVEL - 1.05;
      const floatError = targetFloatY - this.position.y;
      if (wantsJump) {
        this.velocity.y = THREE.MathUtils.damp(this.velocity.y, 4.0, 5.5, dt);
      } else if (this.isCrouching) {
        this.velocity.y = THREE.MathUtils.damp(this.velocity.y, -3.2, 5.5, dt);
      } else {
        this.velocity.y = THREE.MathUtils.damp(this.velocity.y, clamp(floatError * 4.5, -3.2, 3.6), 4.0, dt);
      }
      this.position.y += this.velocity.y * dt;
      // Don't clip beneath lakebed
      if (this.position.y < groundInfo.height) {
        this.position.y = groundInfo.height;
        this.velocity.y = Math.max(0, this.velocity.y);
      }
      this.currentSurface = 'water';
    } else {
      // Gravity & grounded coyote time
      if (this.isGrounded) {
        this.coyoteTimer = 0.12;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.velocity.y = this.jumpSpeed;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }

      const wasGrounded = this.isGrounded;
      const preImpactVy = this.velocity.y;

      this.velocity.y -= this.gravity * dt;
      this.position.y += this.velocity.y * dt;

      if (this.position.y <= groundInfo.height) {
        this.position.y = groundInfo.height;
        if (!wasGrounded && preImpactVy < -4.2) {
          this.cameraRig.triggerLandingImpact(-preImpactVy);
          this.onLand?.(groundInfo.surface, clamp(-preImpactVy / 14, 0.2, 1.0));
        }
        this.velocity.y = 0;
        this.isGrounded = true;
      } else if (wasGrounded && this.position.y - groundInfo.height < 0.45 && this.velocity.y <= 0) {
        // Stick smoothly to downward terrain slopes & ruin steps without hopping
        this.position.y = groundInfo.height;
        this.velocity.y = 0;
        this.isGrounded = true;
      } else {
        this.isGrounded = false;
      }

      this.currentSurface = waterDepth > 0.12 ? 'water' : groundInfo.surface;
    }

    this.isUnderwater = this.position.y + this.cameraRig.currentEyeHeight < WATER_LEVEL - 0.05;
    this.horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);

    // Cadenced footsteps synced to locomotion state
    if ((this.isGrounded || this.isSwimming) && this.horizontalSpeed > 0.7) {
      const stride = this.isSwimming ? 2.6 : this.isSprinting ? 2.15 : this.isCrouching ? 1.75 : 2.3;
      this.footstepAccum += this.horizontalSpeed * dt;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        this.onFootstep?.(this.currentSurface, this.isSprinting);
      }
    } else {
      this.footstepAccum = 0.8;
    }
  }
}
