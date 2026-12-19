import * as THREE from 'three';
import { clamp } from '../utils/noise';

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class PlayerCamera {
  public yaw = 0.25; // Facing slightly north-east toward the Ruins & Crystal Lake panorama
  public pitch = -0.05;

  public readonly standHeight = 1.72;
  public readonly crouchHeight = 1.05;
  public currentEyeHeight = 1.72;

  private bobPhase = 0;
  private bobAmount = 0;
  private rollAngle = 0;
  private landingDip = 0;
  private landingVel = 0;
  private currentFov = 68;
  private readonly baseFov = 68;
  private readonly sprintFov = 75.5;

  public addLook(deltaYaw: number, deltaPitch: number): void {
    this.yaw -= deltaYaw;
    this.pitch = clamp(this.pitch - deltaPitch, -Math.PI * 0.47, Math.PI * 0.47);
  }

  public triggerLandingImpact(fallSpeed: number): void {
    const strength = clamp(fallSpeed / 14, 0.08, 0.95);
    this.landingVel -= strength * 2.2;
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    feetPos: THREE.Vector3,
    horizontalSpeed: number,
    strafeAxis: number,
    isGrounded: boolean,
    isSprinting: boolean,
    isCrouching: boolean,
    isSwimming: boolean,
    elapsed: number
  ): void {
    // Smooth eye height transition for crouch/stand
    const targetEye = isCrouching ? this.crouchHeight : this.standHeight;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEye, 11.5, dt);

    // Subtle natural head bobbing scaled smoothly by movement speed
    const moving = horizontalSpeed > 0.25 && (isGrounded || isSwimming);
    const targetBob = moving ? (isSprinting ? 1.0 : isCrouching ? 0.35 : 0.62) : 0;
    this.bobAmount = THREE.MathUtils.damp(this.bobAmount, targetBob, 8.5, dt);
    if (moving) {
      const freq = isSwimming ? 4.2 : isSprinting ? 12.6 : isCrouching ? 6.4 : 9.1;
      this.bobPhase += dt * freq;
    }

    const bobY =
      (Math.sin(this.bobPhase) * 0.048 * this.bobAmount) +
      (isSwimming ? Math.sin(elapsed * 2.1) * 0.06 : Math.sin(elapsed * 1.4) * 0.008);
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.026 * this.bobAmount;

    // Spring-damped landing dip
    const springK = 140;
    const dampK = 18;
    const accel = -springK * this.landingDip - dampK * this.landingVel;
    this.landingVel += accel * dt;
    this.landingDip += this.landingVel * dt;

    // Subtle roll lean while strafing
    const targetRoll = -strafeAxis * 0.022;
    this.rollAngle = THREE.MathUtils.damp(this.rollAngle, targetRoll, 9.0, dt);

    // Smooth sprint FOV expansion
    const targetFov = isSprinting && horizontalSpeed > 3.2 ? this.sprintFov : this.baseFov;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7.5, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    // Apply transform
    _euler.set(this.pitch, this.yaw, this.rollAngle, 'YXZ');
    camera.quaternion.setFromEuler(_euler);

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    camera.position.set(
      feetPos.x + rightX * bobX,
      feetPos.y + this.currentEyeHeight + bobY + this.landingDip,
      feetPos.z + rightZ * bobX
    );
  }
}
