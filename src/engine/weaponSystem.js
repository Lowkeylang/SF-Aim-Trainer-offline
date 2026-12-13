import * as THREE from '../../vendor/three/three.module.js';

export class WeaponSystem {
  constructor(camera, audioEngine) {
    this.camera = camera;
    this.audio = audioEngine;

    this.weapon = null;
    this.sensConfig = null;
    this.showViewmodel = true;
    this.infiniteAmmo = false;

    // Ammo & fire timing
    this.ammo = 30;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.triggerHeld = false;
    this.semiFiredThisClick = false;
    this.isAds = false;
    this.adsAlpha = 0;

    // Recoil & spread state
    this.recoilPitchDeg = 0;
    this.recoilYawDeg = 0;
    this.spreadBloomDeg = 0;
    this.shotIndexInBurst = 0;
    this.viewmodelKickZ = 0;
    this.viewmodelKickRot = 0;
    this.muzzleFlashTimer = 0;

    // Player camera orientation (base aim before recoil offset)
    this.baseYawRad = 0;
    this.basePitchRad = 0;

    // Player platform movement (WASD + Space + Shift Auto K-Jump)
    this.playerPos = new THREE.Vector3(0, 1.68, 0);
    this.playerVel = new THREE.Vector3(0, 0, 0);
    this.playerGrounded = true;
    this.isPlayerKJumping = false;
    this.playerCrouchDip = 0;

    this.raycaster = new THREE.Raycaster();
    this.viewmodelGroup = new THREE.Group();
    this.buildViewmodel();
    this.camera.add(this.viewmodelGroup);
  }

  buildViewmodel() {
    const gunMat = new THREE.MeshStandardMaterial({ color: '#1b222b', roughness: 0.42, metalness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#39495c', roughness: 0.55, metalness: 0.45 });
    const opticMat = new THREE.MeshStandardMaterial({ color: '#0d1117', roughness: 0.3, metalness: 0.8 });

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.42), gunMat);
    receiver.position.set(0, 0, -0.05);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 10), opticMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.38);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.068, 0.24), accentMat);
    handguard.position.set(0, 0.01, -0.26);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.16, 0.072), opticMat);
    mag.position.set(0, -0.1, -0.12);
    mag.rotation.x = 0.22;

    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.1), opticMat);
    sight.position.set(0, 0.072, -0.05);

    const flashMat = new THREE.MeshBasicMaterial({
      color: '#ffd166',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), flashMat);
    this.muzzleFlash.position.set(0, 0.02, -0.57);
    this.muzzleFlash.scale.set(1.0, 1.0, 2.2);

    this.muzzlePoint = new THREE.Object3D();
    this.muzzlePoint.position.set(0, 0.02, -0.56);

    this.viewmodelGroup.add(receiver, barrel, handguard, mag, sight, this.muzzleFlash, this.muzzlePoint);
    this.viewmodelGroup.position.set(0.22, -0.21, -0.38);
  }

  configure(weapon, sensConfig, showViewmodel = true, infiniteAmmo = false) {
    this.weapon = weapon;
    this.sensConfig = sensConfig;
    this.showViewmodel = showViewmodel;
    this.infiniteAmmo = Boolean(infiniteAmmo);
    this.viewmodelGroup.visible = showViewmodel;
    this.resetState();
  }

  resetState() {
    this.ammo = this.weapon ? this.weapon.magSize : 30;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.triggerHeld = false;
    this.semiFiredThisClick = false;
    this.isAds = false;
    this.adsAlpha = 0;
    this.recoilPitchDeg = 0;
    this.recoilYawDeg = 0;
    this.spreadBloomDeg = 0;
    this.shotIndexInBurst = 0;
    this.viewmodelKickZ = 0;
    this.viewmodelKickRot = 0;
    this.muzzleFlashTimer = 0;
    this.baseYawRad = 0;
    this.basePitchRad = 0;
    this.playerPos.set(0, 1.68, 0);
    this.playerVel.set(0, 0, 0);
    this.playerGrounded = true;
    this.isPlayerKJumping = false;
    this.playerCrouchDip = 0;
    this.applyCameraTransform();
  }

  handleMouseMove(dx, dy) {
    if (!this.sensConfig) return;
    // Standard tactical FPS scaling (~0.0022 rad per count at 1.0 sens)
    const adsScale = this.isAds ? this.sensConfig.adsMultiplier : 1.0;
    const radPerCount = 0.0022 * this.sensConfig.sensitivity * adsScale;
    const ySign = this.sensConfig.invertY ? 1 : -1;
    const yRatio = this.sensConfig.yawPitchRatio || 1.0;

    this.baseYawRad -= dx * radPerCount;
    this.basePitchRad += dy * radPerCount * yRatio * ySign;

    const maxPitch = THREE.MathUtils.degToRad(82);
    this.basePitchRad = Math.max(-maxPitch, Math.min(maxPitch, this.basePitchRad));
  }

  startReload() {
    if (!this.weapon || this.isReloading || this.ammo >= this.weapon.magSize) return;
    this.isReloading = true;
    this.reloadTimer = this.weapon.reloadTimeSec;
    this.audio.playReload();
  }

  setTrigger(down) {
    this.triggerHeld = down;
    if (!down) {
      this.semiFiredThisClick = false;
      this.shotIndexInBurst = 0;
    }
  }

  setAds(down) {
    this.isAds = down;
  }

  getCurrentSpreadDeg() {
    if (!this.weapon) return 0;
    const base = this.isAds ? this.weapon.adsSpreadDeg : this.weapon.baseSpreadDeg;
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const moveRatio = Math.min(1, horizSpeed / 4.5);
    const airBonus = this.playerGrounded ? 0 : this.weapon.moveSpreadDeg * 1.45;
    const movePenalty = moveRatio * this.weapon.moveSpreadDeg * (this.isAds ? 0.65 : 1.0);
    return Math.min(this.weapon.maxSpreadDeg, base + this.spreadBloomDeg + movePenalty + airBonus);
  }

  update(dt, keys, targets, environmentObjects, onShotResult) {
    if (!this.weapon || !this.sensConfig) return;

    // 1. Player deck movement (WASD + Space + Shift hold auto K-Jump)
    const forward = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const isAutoKJump = Boolean(keys.ShiftLeft || keys.ShiftRight);
    this.isPlayerKJumping = isAutoKJump;
    const moveSpeed = this.isAds ? 3.0 : isAutoKJump ? 5.9 : 4.5;

    const sinY = Math.sin(this.baseYawRad);
    const cosY = Math.cos(this.baseYawRad);
    let wishX = strafe * cosY - forward * sinY;
    let wishZ = -strafe * sinY - forward * cosY;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.001) {
      wishX = (wishX / wishLen) * moveSpeed;
      wishZ = (wishZ / wishLen) * moveSpeed;
    }

    const accel = isAutoKJump ? 22 : 16;
    this.playerVel.x += (wishX - this.playerVel.x) * Math.min(1, accel * dt);
    this.playerVel.z += (wishZ - this.playerVel.z) * Math.min(1, accel * dt);

    if ((keys.Space || isAutoKJump) && this.playerGrounded) {
      this.playerVel.y = isAutoKJump ? 6.0 : 5.6;
      this.playerGrounded = false;
    }
    if (!this.playerGrounded) {
      this.playerVel.y -= (isAutoKJump ? 20.0 : 18.0) * dt;
    }

    this.playerPos.x = Math.max(-4.5, Math.min(4.5, this.playerPos.x + this.playerVel.x * dt));
    this.playerPos.z = Math.max(-1.6, Math.min(2.2, this.playerPos.z + this.playerVel.z * dt));
    this.playerPos.y += this.playerVel.y * dt;
    if (this.playerPos.y <= 1.68) {
      this.playerPos.y = 1.68;
      this.playerVel.y = 0;
      this.playerGrounded = true;
    }

    const targetDip = !this.playerGrounded && isAutoKJump ? 0.14 : 0;
    this.playerCrouchDip += (targetDip - this.playerCrouchDip) * Math.min(1, 16 * dt);

    // 2. Reload & cooldown timers
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = this.weapon.magSize;
      }
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }

    // 3. Fire logic
    const canFireMode =
      this.weapon.fireMode === 'auto' ||
      (this.weapon.fireMode === 'semi' && !this.semiFiredThisClick);

    if (this.triggerHeld && canFireMode && !this.isReloading && this.fireCooldown <= 0) {
      if (!this.infiniteAmmo && this.ammo <= 0) {
        this.startReload();
      } else {
        this.fireShot(targets, environmentObjects, onShotResult);
        this.semiFiredThisClick = true;
      }
    }

    // 4. Recoil & spread recovery
    const recoilRecRate = this.weapon.recoilRecovery * dt;
    this.recoilPitchDeg = Math.max(0, this.recoilPitchDeg - this.recoilPitchDeg * Math.min(1, recoilRecRate));
    this.recoilYawDeg -= this.recoilYawDeg * Math.min(1, recoilRecRate * 1.1);

    const spreadRecRate = this.weapon.spreadRecovery * dt;
    this.spreadBloomDeg = Math.max(0, this.spreadBloomDeg - spreadRecRate);

    // 5. ADS FOV & viewmodel interpolation
    const targetAds = this.isAds && !this.isReloading ? 1 : 0;
    this.adsAlpha += (targetAds - this.adsAlpha) * Math.min(1, 14 * dt);

    const baseFov = this.sensConfig.fov || 90;
    const zoomDrop = Math.min(baseFov - 25, this.weapon.adsFovZoom || 14);
    const targetFov = baseFov - zoomDrop * this.adsAlpha;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.viewmodelKickZ += (0 - this.viewmodelKickZ) * Math.min(1, 18 * dt);
    this.viewmodelKickRot += (0 - this.viewmodelKickRot) * Math.min(1, 18 * dt);

    const hipPos = { x: 0.22, y: -0.21, z: -0.38 };
    const adsPos = { x: 0.0, y: -0.145, z: -0.31 };
    this.viewmodelGroup.position.set(
      THREE.MathUtils.lerp(hipPos.x, adsPos.x, this.adsAlpha),
      THREE.MathUtils.lerp(hipPos.y, adsPos.y, this.adsAlpha) - (this.isReloading ? 0.12 : 0),
      THREE.MathUtils.lerp(hipPos.z, adsPos.z, this.adsAlpha) + this.viewmodelKickZ
    );
    this.viewmodelGroup.rotation.x = this.viewmodelKickRot - (this.isReloading ? 0.35 : 0);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      this.muzzleFlash.material.opacity = Math.max(0, this.muzzleFlashTimer / 0.045);
    } else {
      this.muzzleFlash.material.opacity = 0;
    }

    this.applyCameraTransform();
  }

  applyCameraTransform() {
    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y - (this.playerCrouchDip || 0),
      this.playerPos.z
    );
    this.camera.rotation.order = 'YXZ';
    const pitch = this.basePitchRad + THREE.MathUtils.degToRad(this.recoilPitchDeg);
    const yaw = this.baseYawRad + THREE.MathUtils.degToRad(this.recoilYawDeg);
    const maxPitch = THREE.MathUtils.degToRad(86);
    this.camera.rotation.x = Math.max(-maxPitch, Math.min(maxPitch, pitch));
    this.camera.rotation.y = yaw;
    this.camera.rotation.z = 0;
  }

  fireShot(targets, environmentObjects, onShotResult) {
    if (!this.infiniteAmmo) {
      this.ammo = Math.max(0, this.ammo - 1);
    }
    this.fireCooldown = 60 / Math.max(60, this.weapon.rpm);
    this.shotIndexInBurst++;
    this.audio.playShot(this.weapon.pitchTone || 1.0);

    // Apply spread BEFORE recoil kick for this shot
    const spreadDeg = this.getCurrentSpreadDeg();
    const spreadRad = THREE.MathUtils.degToRad(spreadDeg);

    this.applyCameraTransform();
    const origin = this.camera.position.clone();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    if (spreadRad > 0.00001) {
      // Uniform cone deviation
      const u = Math.random();
      const v = Math.random();
      const angle = spreadRad * Math.sqrt(u);
      const phi = v * Math.PI * 2;

      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      forward
        .addScaledVector(right, Math.sin(angle) * Math.cos(phi))
        .addScaledVector(up, Math.sin(angle) * Math.sin(phi))
        .normalize();
    }

    this.raycaster.set(origin, forward);
    this.raycaster.far = 120;

    // Gather active soldier hitboxes
    const hitboxMeshes = [];
    for (const t of targets) {
      if (t.alive) {
        hitboxMeshes.push(...t.hitboxes);
      }
    }

    const targetHits = this.raycaster.intersectObjects(hitboxMeshes, false);
    const envHits = this.raycaster.intersectObjects(environmentObjects, false);

    const closestTargetHit = targetHits[0] || null;
    const closestEnvHit = envHits[0] || null;

    let hitResult = null;
    let endPoint = origin.clone().addScaledVector(forward, 55);

    if (
      closestTargetHit &&
      (!closestEnvHit || closestTargetHit.distance <= closestEnvHit.distance)
    ) {
      endPoint = closestTargetHit.point.clone();
      const targetId = closestTargetHit.object.userData.targetId;
      const zone = closestTargetHit.object.userData.hitboxZone || 'body';
      const target = targets.find((t) => t.id === targetId);
      if (target) {
        hitResult = {
          hit: true,
          target,
          zone,
          point: closestTargetHit.point.clone(),
        };
      }
    } else if (closestEnvHit) {
      endPoint = closestEnvHit.point.clone();
      hitResult = {
        hit: false,
        envPoint: closestEnvHit.point.clone(),
      };
    }

    const muzzleWorld = new THREE.Vector3();
    this.muzzlePoint.getWorldPosition(muzzleWorld);

    // Apply recoil kick & spread bloom AFTER firing shot
    const adsRecoilMult = this.isAds ? 0.78 : 1.0;
    const vKick = this.weapon.recoilVertical * adsRecoilMult;
    const hBias = Math.sin(this.shotIndexInBurst * 0.7) * 0.35;
    const hKick = ((Math.random() * 2 - 1) + hBias) * this.weapon.recoilHorizontal * adsRecoilMult;

    this.recoilPitchDeg = Math.min(18, this.recoilPitchDeg + vKick);
    this.recoilYawDeg = Math.max(-10, Math.min(10, this.recoilYawDeg + hKick));
    this.spreadBloomDeg = Math.min(
      this.weapon.maxSpreadDeg,
      this.spreadBloomDeg + this.weapon.spreadPerShotDeg
    );

    this.viewmodelKickZ = 0.055;
    this.viewmodelKickRot = 0.085;
    this.muzzleFlashTimer = 0.045;
    this.applyCameraTransform();

    if (onShotResult) {
      onShotResult({
        muzzleWorld,
        endPoint,
        hitResult,
      });
    }

    if (!this.infiniteAmmo && this.ammo <= 0) {
      this.startReload();
    }
  }
}
