import * as THREE from 'three';

import type { EquippedTool } from '../types/game';

/**
 * First-person articulated forearms and hands attached to the camera.
 * Includes the starter Forged Axe and Steel Longsword for fast hotbar switching.
 */
export class PlayerHands {
  public readonly group = new THREE.Group();
  public readonly rightHandMount = new THREE.Group();
  public readonly leftHandMount = new THREE.Group();

  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;

  private swayX = 0;
  private swayY = 0;
  private walkCycle = 0;
  private swingAmp = 0;
  private prevYaw = 0;
  private prevPitch = 0;
  private initializedAngles = false;
  private attackTimer = 0;
  private attackDuration = 0.34;
  private equippedTool: EquippedTool = 'axe';
  private readonly axeGroup: THREE.Group;
  private readonly swordGroup: THREE.Group;

  constructor() {
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#c99b7b',
      roughness: 0.78,
      metalness: 0.02,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#4b3424',
      roughness: 0.84,
      metalness: 0.06,
    });
    const strapMat = new THREE.MeshStandardMaterial({
      color: '#2c1d13',
      roughness: 0.72,
      metalness: 0.08,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c4a259',
      roughness: 0.34,
      metalness: 0.88,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: '#28323c',
      roughness: 0.92,
      metalness: 0.02,
    });

    this.leftArm = this.buildArm(-1, skinMat, leatherMat, strapMat, brassMat, sleeveMat, this.leftHandMount);
    this.rightArm = this.buildArm(1, skinMat, leatherMat, strapMat, brassMat, sleeveMat, this.rightHandMount);

    this.leftArm.position.set(-0.34, -0.34, -0.44);
    this.leftArm.rotation.set(0.32, 0.24, -0.18);

    this.rightArm.position.set(0.34, -0.34, -0.44);
    this.rightArm.rotation.set(0.32, -0.24, 0.18);

    // Mount both starter Forged Survival Axe and Steel Longsword in the right hand
    this.axeGroup = this.buildStarterAxe();
    this.swordGroup = this.buildLongsword();
    this.swordGroup.visible = false;
    this.rightHandMount.add(this.axeGroup, this.swordGroup);

    this.group.add(this.leftArm, this.rightArm);
    // Keep hands cleanly in view without clipping near plane
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
  }

  private buildArm(
    side: -1 | 1,
    skinMat: THREE.Material,
    leatherMat: THREE.Material,
    strapMat: THREE.Material,
    brassMat: THREE.Material,
    sleeveMat: THREE.Material,
    mount: THREE.Group
  ): THREE.Group {
    const g = new THREE.Group();

    // Dark woven adventurer sleeve edge
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.24, 10), sleeveMat);
    sleeve.rotation.x = Math.PI * 0.5;
    sleeve.position.set(0, 0, 0.28);
    g.add(sleeve);

    // Leather forearm bracer cuff
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.22, 10), leatherMat);
    bracer.rotation.x = Math.PI * 0.5;
    bracer.position.set(0, 0, 0.12);
    g.add(bracer);

    // Bracer straps + brass buckle
    for (const sz of [0.06, 0.17]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 14), strapMat);
      strap.position.set(0, 0, sz);
      g.add(strap);
    }
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.02), brassMat);
    buckle.position.set(side * 0.058, 0.015, 0.115);
    g.add(buckle);

    // Wrist & palm
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.044, 0.115), skinMat);
    palm.position.set(0, 0, -0.04);
    g.add(palm);

    // Subtle curled fingers (4 digits)
    const fingerGeo = new THREE.CapsuleGeometry(0.012, 0.048, 3, 6);
    for (let i = 0; i < 4; i++) {
      const fx = (-0.032 + i * 0.021) * side;
      const lenScale = i === 1 ? 1.08 : i === 3 ? 0.8 : 0.96;
      const finger = new THREE.Mesh(fingerGeo, skinMat);
      finger.position.set(fx, -0.012, -0.11);
      finger.scale.set(1, lenScale, 1);
      finger.rotation.x = 1.18;
      g.add(finger);
    }

    // Opposable thumb
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.042, 3, 6), skinMat);
    thumb.position.set(-side * 0.05, 0.004, -0.055);
    thumb.rotation.set(0.85, 0, side * 0.55);
    g.add(thumb);

    // Tool/weapon attachment anchor for Phase 2
    mount.position.set(0, 0.01, -0.09);
    g.add(mount);

    return g;
  }

  private buildStarterAxe(): THREE.Group {
    const axe = new THREE.Group();
    const hickoryMat = new THREE.MeshStandardMaterial({
      color: '#6b472a',
      roughness: 0.82,
      metalness: 0.04,
    });
    const wrapMat = new THREE.MeshStandardMaterial({
      color: '#2b1e16',
      roughness: 0.88,
      metalness: 0.06,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#464b52',
      roughness: 0.44,
      metalness: 0.82,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: '#b8c0c8',
      roughness: 0.24,
      metalness: 0.94,
    });

    // Long curved hickory shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.62, 8), hickoryMat);
    shaft.position.set(0, 0.19, 0);
    axe.add(shaft);

    // Leather grip wrap rings near hand
    for (let i = 0; i < 4; i++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 5, 10), wrapMat);
      wrap.rotation.x = Math.PI * 0.5;
      wrap.position.set(0, -0.02 + i * 0.028, 0);
      axe.add(wrap);
    }

    // Iron pommel cap
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.019, 0.032, 8), ironMat);
    pommel.position.set(0, -0.11, 0);
    axe.add(pommel);

    // Forged steel socket collar
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.088, 0.058), ironMat);
    collar.position.set(0, 0.44, 0);
    axe.add(collar);

    // Heavy beveled axe cheek + curved sharp cutting blade
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.11), ironMat);
    cheek.position.set(0, 0.44, -0.075);
    axe.add(cheek);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.055);
    bladeShape.quadraticCurveTo(0.08, -0.08, 0.105, -0.105);
    bladeShape.quadraticCurveTo(0.14, 0.0, 0.095, 0.095);
    bladeShape.quadraticCurveTo(0.05, 0.06, 0, 0.052);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.004,
      bevelThickness: 0.004,
    });
    bladeGeo.center();
    bladeGeo.rotateY(Math.PI * 0.5);
    const blade = new THREE.Mesh(bladeGeo, edgeMat);
    blade.position.set(0, 0.435, -0.14);
    axe.add(blade);

    // Back spike lug
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 4), ironMat);
    spike.rotation.x = Math.PI * 0.5;
    spike.position.set(0, 0.44, 0.055);
    axe.add(spike);

    // Natural heroic grip angle pointing forward-upward
    axe.rotation.set(-0.34, 0.14, 0.12);
    axe.position.set(-0.01, -0.02, -0.03);
    return axe;
  }

  private buildLongsword(): THREE.Group {
    const sword = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#d4dce6',
      roughness: 0.16,
      metalness: 0.96,
    });
    const fullerMat = new THREE.MeshStandardMaterial({
      color: '#6b7584',
      roughness: 0.32,
      metalness: 0.88,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c9a456',
      roughness: 0.3,
      metalness: 0.9,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: '#312119',
      roughness: 0.86,
      metalness: 0.04,
    });

    // Leather-wrapped grip + brass wire rings
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.18, 8), gripMat);
    grip.position.set(0, -0.02, 0);
    sword.add(grip);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.003, 5, 10), brassMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(0, -0.075 + i * 0.036, 0);
      sword.add(ring);
    }

    // Faceted brass pommel
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), brassMat);
    pommel.scale.set(0.95, 1.05, 0.95);
    pommel.position.set(0, -0.135, 0);
    sword.add(pommel);

    // Swept crossguard + central rain-guard shield
    const guardBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.036), brassMat);
    guardBar.position.set(0, 0.08, 0);
    const guardCapL = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 5), brassMat);
    guardCapL.rotation.z = Math.PI * 0.5;
    guardCapL.position.set(-0.14, 0.085, 0);
    const guardCapR = guardCapL.clone();
    guardCapR.rotation.z = -Math.PI * 0.5;
    guardCapR.position.x = 0.14;
    const chape = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.042), fullerMat);
    chape.position.set(0, 0.095, 0);
    sword.add(guardBar, guardCapL, guardCapR, chape);

    // Beveled tapered longsword blade using ExtrudeGeometry
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.028, 0);
    bladeShape.lineTo(0.028, 0);
    bladeShape.lineTo(0.018, 0.68);
    bladeShape.lineTo(0, 0.84);
    bladeShape.lineTo(-0.018, 0.68);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.004,
      bevelThickness: 0.005,
    });
    bladeGeo.translate(0, 0, -0.005);
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, 0.095, 0);
    sword.add(blade);

    // Recessed darker fuller groove running up the blade center
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.54, 0.023), fullerMat);
    fuller.position.set(0, 0.37, 0);
    sword.add(fuller);

    // Heroic angled carry ready to slash forward
    sword.rotation.set(-0.42, 0.22, 0.18);
    sword.position.set(0.01, -0.02, -0.04);
    return sword;
  }

  public triggerSwing(): void {
    if (this.attackTimer <= 0.04) {
      this.attackDuration = this.equippedTool === 'sword' ? 0.26 : 0.34;
      this.attackTimer = this.attackDuration;
    }
  }

  public setEquippedTool(tool: EquippedTool): void {
    this.equippedTool = tool;
    this.axeGroup.visible = tool === 'axe';
    this.swordGroup.visible = tool === 'sword';
  }

  public getEquippedTool(): EquippedTool {
    return this.equippedTool;
  }

  public setBuildMode(active: boolean): void {
    this.setEquippedTool(active ? 'build' : this.equippedTool === 'build' ? 'axe' : this.equippedTool);
  }

  public update(
    dt: number,
    elapsed: number,
    yaw: number,
    pitch: number,
    horizontalSpeed: number,
    isGrounded: boolean,
    isSprinting: boolean,
    isSwimming: boolean
  ): void {
    if (!this.initializedAngles) {
      this.prevYaw = yaw;
      this.prevPitch = pitch;
      this.initializedAngles = true;
    }

    const dYaw = yaw - this.prevYaw;
    const dPitch = pitch - this.prevPitch;
    this.prevYaw = yaw;
    this.prevPitch = pitch;

    // Weapon/hand inertia lag from look deltas
    const targetSwayX = THREE.MathUtils.clamp(-dYaw * 0.55, -0.055, 0.055);
    const targetSwayY = THREE.MathUtils.clamp(dPitch * 0.45, -0.045, 0.045);
    this.swayX = THREE.MathUtils.damp(this.swayX, targetSwayX, 12, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, targetSwayY, 12, dt);

    const moving = horizontalSpeed > 0.3 && (isGrounded || isSwimming);
    const targetAmp = moving ? (isSprinting ? 1.0 : 0.55) : 0;
    this.swingAmp = THREE.MathUtils.damp(this.swingAmp, targetAmp, 8, dt);
    if (moving) {
      this.walkCycle += dt * (isSwimming ? 4.4 : isSprinting ? 12.2 : 8.8);
    }

    const breath = Math.sin(elapsed * 1.9) * 0.008;
    const swingL = Math.sin(this.walkCycle) * 0.042 * this.swingAmp;
    const swingR = -Math.sin(this.walkCycle) * 0.042 * this.swingAmp;
    const bobHands = Math.abs(Math.cos(this.walkCycle)) * 0.022 * this.swingAmp;
    const airDip = isGrounded || isSwimming ? 0 : -0.032;
    const sprintTuck = isSprinting && moving ? -0.04 : 0;
    const swimRaise = isSwimming ? 0.08 : 0;

    this.leftArm.position.set(
      -0.34 + this.swayX,
      -0.34 + this.swayY + breath - bobHands + airDip + sprintTuck + swimRaise,
      -0.44 - swingL * 0.9
    );
    this.leftArm.rotation.set(
      0.32 + swingL * 1.8 + (isSwimming ? Math.sin(elapsed * 4.2) * 0.28 : 0),
      0.24 - (isSprinting && moving ? 0.14 : 0),
      -0.18
    );

    // Distinct attack arc: sweeping horizontal slash for sword, heavy diagonal chop for axe
    let attackRotX = 0;
    let attackRotY = 0;
    let attackRotZ = 0;
    let attackPushZ = 0;
    let attackDropY = 0;
    let attackShiftX = 0;
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const t = 1 - this.attackTimer / this.attackDuration;
      if (this.equippedTool === 'sword') {
        // Fast crisp right-to-left sweeping arc
        const swing =
          t < 0.22
            ? -Math.sin((t / 0.22) * Math.PI * 0.5) * 0.65
            : t < 0.58
              ? THREE.MathUtils.lerp(-0.65, 1.38, (t - 0.22) / 0.36)
              : THREE.MathUtils.lerp(1.38, 0, Math.pow((t - 0.58) / 0.42, 0.85));
        attackRotX = -0.35 * Math.sin(t * Math.PI);
        attackRotY = swing * 0.82;
        attackRotZ = -swing * 0.68;
        attackPushZ = Math.sin(t * Math.PI) * 0.2;
        attackShiftX = -Math.max(0, swing) * 0.16;
        attackDropY = Math.sin(t * Math.PI) * 0.04;
      } else {
        // Windup (0..0.28) -> fast strike (0.28..0.58) -> smooth recovery (0.58..1)
        const curve =
          t < 0.28
            ? -Math.sin((t / 0.28) * Math.PI * 0.5) * 0.52
            : t < 0.58
              ? THREE.MathUtils.lerp(-0.52, 1.15, (t - 0.28) / 0.3)
              : THREE.MathUtils.lerp(1.15, 0, Math.pow((t - 0.58) / 0.42, 0.85));
        attackRotX = -curve * 0.95;
        attackRotY = curve * 0.42;
        attackRotZ = curve * 0.36;
        attackPushZ = Math.sin(t * Math.PI) * 0.14;
        attackDropY = Math.max(0, curve) * -0.08;
        attackShiftX = -Math.abs(attackRotY) * 0.12;
      }
    }

    const buildTuckY = this.equippedTool === 'build' ? -0.14 : 0;
    this.axeGroup.visible = this.equippedTool === 'axe';
    this.swordGroup.visible = this.equippedTool === 'sword';

    this.rightArm.position.set(
      0.34 + this.swayX + attackShiftX,
      -0.34 + this.swayY + breath - bobHands + airDip + sprintTuck + swimRaise + attackDropY + buildTuckY,
      -0.44 - swingR * 0.9 - attackPushZ
    );
    this.rightArm.rotation.set(
      0.32 + swingR * 1.8 + (isSwimming ? -Math.sin(elapsed * 4.2) * 0.28 : 0) + attackRotX,
      -0.24 + (isSprinting && moving ? 0.14 : 0) + attackRotY,
      0.18 + attackRotZ
    );
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
