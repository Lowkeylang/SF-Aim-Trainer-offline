import * as THREE from '../../vendor/three/three.module.js';

const STYLE_PALETTES = {
  sf: {
    armor: new THREE.MeshStandardMaterial({ color: '#2b394a', roughness: 0.65, metalness: 0.25 }),
    uniform: new THREE.MeshStandardMaterial({ color: '#3b4a3f', roughness: 0.82, metalness: 0.08 }),
    helmet: new THREE.MeshStandardMaterial({ color: '#1e2733', roughness: 0.55, metalness: 0.35 }),
    skin: new THREE.MeshStandardMaterial({ color: '#d3a585', roughness: 0.72, metalness: 0.04 }),
    visor: new THREE.MeshStandardMaterial({
      color: '#00d8ff',
      emissive: '#004e66',
      roughness: 0.25,
      metalness: 0.6,
    }),
    plate: new THREE.MeshStandardMaterial({ color: '#1e2733', roughness: 0.55, metalness: 0.35 }),
    boots: new THREE.MeshStandardMaterial({ color: '#161a20', roughness: 0.85, metalness: 0.1 }),
    gunMetal: new THREE.MeshStandardMaterial({ color: '#15191f', roughness: 0.4, metalness: 0.75 }),
  },
  csgo_ct: {
    armor: new THREE.MeshStandardMaterial({ color: '#1a2738', roughness: 0.62, metalness: 0.22 }),
    uniform: new THREE.MeshStandardMaterial({ color: '#26384e', roughness: 0.78, metalness: 0.1 }),
    helmet: new THREE.MeshStandardMaterial({ color: '#39463c', roughness: 0.6, metalness: 0.25 }),
    skin: new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.8, metalness: 0.05 }),
    visor: new THREE.MeshStandardMaterial({
      color: '#88c5e8',
      emissive: '#17384d',
      roughness: 0.22,
      metalness: 0.55,
    }),
    plate: new THREE.MeshStandardMaterial({ color: '#131b26', roughness: 0.58, metalness: 0.28 }),
    boots: new THREE.MeshStandardMaterial({ color: '#12151a', roughness: 0.85, metalness: 0.1 }),
    gunMetal: new THREE.MeshStandardMaterial({ color: '#171b22', roughness: 0.42, metalness: 0.75 }),
  },
  csgo_t: {
    armor: new THREE.MeshStandardMaterial({ color: '#333834', roughness: 0.78, metalness: 0.1 }),
    uniform: new THREE.MeshStandardMaterial({ color: '#7a684d', roughness: 0.86, metalness: 0.05 }),
    helmet: new THREE.MeshStandardMaterial({ color: '#232629', roughness: 0.85, metalness: 0.05 }),
    skin: new THREE.MeshStandardMaterial({ color: '#c89b79', roughness: 0.72, metalness: 0.04 }),
    visor: new THREE.MeshStandardMaterial({
      color: '#7a2c24',
      emissive: '#220b08',
      roughness: 0.75,
      metalness: 0.1,
    }),
    plate: new THREE.MeshStandardMaterial({ color: '#262422', roughness: 0.7, metalness: 0.15 }),
    boots: new THREE.MeshStandardMaterial({ color: '#201b16', roughness: 0.85, metalness: 0.08 }),
    gunMetal: new THREE.MeshStandardMaterial({ color: '#3a2718', roughness: 0.55, metalness: 0.45 }),
  },
};

function resolveBotStyle(requested) {
  if (requested === 'csgo_mixed') {
    return Math.random() < 0.5 ? 'csgo_ct' : 'csgo_t';
  }
  if (requested === 'csgo_ct' || requested === 'csgo_t') {
    return requested;
  }
  return 'sf';
}

export class SoldierTarget {
  constructor(id, config) {
    this.id = id;
    this.config = config;
    this.botStyle = resolveBotStyle(config.botStyle || config.defaultBotStyle || 'sf');
    this.palette = STYLE_PALETTES[this.botStyle] || STYLE_PALETTES.sf;
    this.maxHp = config.targetHp || 100;
    this.hp = this.maxHp;
    this.alive = true;
    this.spawnTime = performance.now();
    this.firstHitRecorded = false;

    this.root = new THREE.Group();
    this.bodyRig = new THREE.Group();
    this.root.add(this.bodyRig);

    this.hitboxes = [];
    this.buildSoldierMesh();
    this.buildHealthBar();

    // Movement & AI state (K-Jump + CS:GO Counter-Strafe)
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.baseZ = -18;
    this.laneHalfWidth = 10.5;
    this.grounded = true;
    this.crouchTuck = 0; // 0 = standing, 1 = crouch/mid-air tuck
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.rushDir = 1;
    this.strafeTimer = 0.45 + Math.random() * 0.9;
    this.jumpCooldown = 0.35 + Math.random() * 0.8;
    this.kJumpPhase = Math.random() * Math.PI * 2;
    this.csgoPhase = 'peek'; // 'peek' | 'stop'
    this.csgoPhaseTimer = 0.35 + Math.random() * 0.4;
    this.csgoCrouching = false;
    this.hitFlashTimer = 0;
    this.animCycle = Math.random() * Math.PI * 2;
  }

  registerPart(mesh, zone) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.targetId = this.id;
    mesh.userData.hitboxZone = zone; // 'head' | 'body' | 'limb'
    this.hitboxes.push(mesh);
    return mesh;
  }

  buildSoldierMesh() {
    const mats = this.palette;
    const isCsgoCt = this.botStyle === 'csgo_ct';
    const isCsgoT = this.botStyle === 'csgo_t';

    // Feet / Legs pivots at hip height (0.86m)
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(-0.14, 0.86, 0);
    this.bodyRig.add(this.leftLegPivot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0.14, 0.86, 0);
    this.bodyRig.add(this.rightLegPivot);

    const thighGeo = new THREE.BoxGeometry(0.18, 0.44, 0.2);
    const shinGeo = new THREE.BoxGeometry(0.16, 0.42, 0.18);

    const lThigh = this.registerPart(new THREE.Mesh(thighGeo, mats.uniform), 'limb');
    lThigh.position.y = -0.22;
    const lShin = this.registerPart(new THREE.Mesh(shinGeo, mats.boots), 'limb');
    lShin.position.y = -0.64;
    this.leftLegPivot.add(lThigh, lShin);

    const rThigh = this.registerPart(new THREE.Mesh(thighGeo, mats.uniform), 'limb');
    rThigh.position.y = -0.22;
    const rShin = this.registerPart(new THREE.Mesh(shinGeo, mats.boots), 'limb');
    rShin.position.y = -0.64;
    this.rightLegPivot.add(rThigh, rShin);

    // Upper torso group (shifts down during K-Jump or CS:GO crouch peek)
    this.upperBody = new THREE.Group();
    this.upperBody.position.set(0, 0.86, 0);
    this.bodyRig.add(this.upperBody);

    const pelvis = this.registerPart(
      new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.24), mats.uniform),
      'body'
    );
    pelvis.position.y = 0.08;
    this.upperBody.add(pelvis);

    const chest = this.registerPart(
      new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.28), mats.armor),
      'body'
    );
    chest.position.y = 0.41;
    this.upperBody.add(chest);

    // Tactical vest / chest rig
    const plate = this.registerPart(
      new THREE.Mesh(
        new THREE.BoxGeometry(isCsgoCt ? 0.42 : 0.36, 0.3, isCsgoCt ? 0.33 : 0.31),
        mats.plate
      ),
      'body'
    );
    plate.position.set(0, 0.43, 0.01);
    this.upperBody.add(plate);

    if (isCsgoCt) {
      // CT tactical backpack / collar silhouette
      const pack = this.registerPart(
        new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.14), mats.plate),
        'body'
      );
      pack.position.set(0, 0.44, -0.18);
      this.upperBody.add(pack);
    }

    // Head + Helmet / Balaclava + Visor
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.79, 0);
    this.upperBody.add(this.headGroup);

    const headMesh = this.registerPart(
      new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), mats.skin),
      'head'
    );
    this.headGroup.add(headMesh);

    if (isCsgoT) {
      // Terrorist beanie / headband silhouette
      const cap = this.registerPart(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
          mats.helmet
        ),
        'head'
      );
      cap.position.y = 0.015;
      const bandMesh = this.registerPart(
        new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.154, 0.055, 14), mats.visor),
        'head'
      );
      bandMesh.position.y = 0.04;
      this.headGroup.add(cap, bandMesh);
    } else {
      const helmet = this.registerPart(
        new THREE.Mesh(
          new THREE.SphereGeometry(isCsgoCt ? 0.172 : 0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
          mats.helmet
        ),
        'head'
      );
      helmet.position.y = 0.02;
      this.headGroup.add(helmet);

      const visor = this.registerPart(
        new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.09), mats.visor),
        'head'
      );
      visor.position.set(0, 0.02, 0.13);
      this.headGroup.add(visor);
    }

    // Arms + Rifle held at ready
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.32, 0.58, 0);
    this.upperBody.add(this.leftArmPivot);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.32, 0.58, 0);
    this.upperBody.add(this.rightArmPivot);

    const armMat = isCsgoT ? mats.armor : mats.uniform;
    const armGeo = new THREE.BoxGeometry(0.14, 0.48, 0.15);
    const lArm = this.registerPart(new THREE.Mesh(armGeo, armMat), 'limb');
    lArm.position.set(0, -0.18, 0.14);
    lArm.rotation.x = -Math.PI * 0.35;
    this.leftArmPivot.add(lArm);

    const rArm = this.registerPart(new THREE.Mesh(armGeo, armMat), 'limb');
    rArm.position.set(0, -0.18, 0.16);
    rArm.rotation.x = -Math.PI * 0.42;
    this.rightArmPivot.add(rArm);

    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.72), mats.gunMetal);
    rifle.position.set(0.12, 0.44, 0.34);
    this.upperBody.add(rifle);
  }

  buildHealthBar() {
    this.hpGroup = new THREE.Group();
    this.hpGroup.position.set(0, 2.02, 0);

    const bgMat = new THREE.MeshBasicMaterial({ color: '#0c1219', side: THREE.DoubleSide });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.075), bgMat);
    this.hpGroup.add(bg);

    this.hpFillMat = new THREE.MeshBasicMaterial({ color: '#39e58c', side: THREE.DoubleSide });
    this.hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.045), this.hpFillMat);
    this.hpFill.position.z = 0.005;
    this.hpGroup.add(this.hpFill);

    this.root.add(this.hpGroup);
  }

  spawnAt(x, z) {
    this.pos.set(x, 0, z);
    this.baseZ = z;
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.crouchTuck = 0;
    this.hp = this.maxHp;
    this.alive = true;
    this.spawnTime = performance.now();
    this.firstHitRecorded = false;
    this.root.position.copy(this.pos);
    this.updateHealthBar();
  }

  applyDamage(amount, isHeadshot) {
    if (!this.alive) return { killed: false, damageApplied: 0 };
    const applied = Math.min(this.hp, amount);
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = isHeadshot ? 0.16 : 0.1;
    this.updateHealthBar();
    if (this.hp <= 0) {
      this.alive = false;
      return { killed: true, damageApplied: applied };
    }
    return { killed: false, damageApplied: applied };
  }

  updateHealthBar() {
    const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));
    this.hpFill.scale.x = Math.max(0.001, ratio);
    this.hpFill.position.x = -0.32 * (1 - ratio);
    if (ratio > 0.55) {
      this.hpFillMat.color.set('#39e58c');
    } else if (ratio > 0.25) {
      this.hpFillMat.color.set('#ffb020');
    } else {
      this.hpFillMat.color.set('#ff453a');
    }
  }

  update(dt, playerPos) {
    if (!this.alive) return;

    const mode = this.config.movementMode || 'kjump';
    const strafeSpeed = this.config.strafeSpeed ?? 5.0;
    const kJumpIntensity = this.config.kJumpIntensity ?? 0.85;
    const jumpFrequency = this.config.jumpFrequency ?? 1.3;
    const airStrafeFactor = this.config.airStrafeFactor ?? 0.8;

    // 1. Horizontal AI movement
    if (mode === 'static') {
      this.vel.x = 0;
      this.vel.z = 0;
      this.csgoCrouching = false;
    } else if (mode === 'csgo') {
      // CS:GO Counter-Strafe A-D Peeks + Shot-Stop + Tactical Crouch Peek
      this.csgoPhaseTimer -= dt;
      if (this.csgoPhaseTimer <= 0) {
        if (this.csgoPhase === 'peek') {
          this.csgoPhase = 'stop';
          this.csgoPhaseTimer = 0.22 + Math.random() * 0.28;
          this.csgoCrouching = Math.random() < 0.35;
        } else {
          this.csgoPhase = 'peek';
          this.csgoPhaseTimer = 0.32 + Math.random() * 0.45;
          this.csgoCrouching = Math.random() < 0.15;
          this.strafeDir = Math.random() < 0.78 ? -this.strafeDir : this.strafeDir;
        }
      }

      const speedScalar = this.csgoCrouching ? 0.38 : 1.0;
      const targetVx = this.csgoPhase === 'peek' ? this.strafeDir * strafeSpeed * speedScalar : 0;
      const accel = this.csgoPhase === 'stop' ? 42 : 30;
      this.vel.x += (targetVx - this.vel.x) * Math.min(1, accel * dt);

      // Keep slight depth discipline
      this.kJumpPhase += dt * 1.3;
      const desiredZ = this.baseZ + Math.sin(this.kJumpPhase) * 0.5;
      this.vel.z = (desiredZ - this.pos.z) * 2.0;
    } else {
      this.csgoCrouching = false;
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        // K-Jump AI switches strafe direction aggressively right before or during hops
        this.strafeDir = Math.random() < 0.72 ? -this.strafeDir : this.strafeDir;
        const baseInterval = mode === 'kjump' ? 0.35 : 0.65;
        this.strafeTimer = baseInterval + Math.random() * (mode === 'kjump' ? 0.6 : 1.0);
      }

      const kJumpSpeedBoost = mode === 'kjump' ? 1.12 : 1.0;
      const speedMult = (this.grounded ? 1.0 : 0.88 + airStrafeFactor * 0.48) * kJumpSpeedBoost;
      const targetVx = this.strafeDir * strafeSpeed * speedMult;
      const accel = this.grounded ? 28 : 14 + airStrafeFactor * 15;
      this.vel.x += (targetVx - this.vel.x) * Math.min(1, accel * dt);

      if (mode === 'rush') {
        const minZ = -(this.config.minDistance || 10);
        const maxZ = -(this.config.maxDistance || 30);
        if (this.pos.z >= minZ) this.rushDir = -1;
        if (this.pos.z <= maxZ) this.rushDir = 1;
        this.vel.z = this.rushDir * (strafeSpeed * 0.42);
      } else {
        // Subtle depth weave in K-Jump / Strafe modes
        this.kJumpPhase += dt * (mode === 'kjump' ? 2.45 : 2.1);
        const desiredZ = this.baseZ + Math.sin(this.kJumpPhase) * (mode === 'kjump' ? 1.35 : 0.6);
        this.vel.z = (desiredZ - this.pos.z) * 2.5;
      }
    }

    // 2. K-Jump Vertical & Air-Tuck Simulation
    if (mode !== 'static' && jumpFrequency > 0 && kJumpIntensity > 0) {
      this.jumpCooldown -= dt;
      if (this.grounded && this.jumpCooldown <= 0) {
        // Trigger SF K-Jump: crisp upward impulse + optional rapid strafe flip
        const jumpPower = 5.7 + kJumpIntensity * 2.3 + Math.random() * 0.85;
        this.vel.y = jumpPower;
        this.grounded = false;
        if (Math.random() < 0.65 * kJumpIntensity) {
          this.strafeDir = -this.strafeDir;
        }
        const avgWait = 1.0 / Math.max(0.25, jumpFrequency);
        this.jumpCooldown = avgWait * (0.55 + Math.random() * 0.85);
      }
    }

    // Gravity
    if (!this.grounded) {
      this.vel.y -= (mode === 'kjump' ? 20.0 : 18.5) * dt;
    }

    // Integrate position
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // Arena lane bounds
    if (this.pos.x > this.laneHalfWidth) {
      this.pos.x = this.laneHalfWidth;
      this.strafeDir = -1;
      this.vel.x = -Math.abs(this.vel.x);
    } else if (this.pos.x < -this.laneHalfWidth) {
      this.pos.x = -this.laneHalfWidth;
      this.strafeDir = 1;
      this.vel.x = Math.abs(this.vel.x);
    }

    // Ground landing
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.vel.y = 0;
      this.grounded = true;
    }

    // K-Jump mid-air crouch tuck OR CS:GO grounded crouch peek
    let targetTuck = 0;
    if (!this.grounded && kJumpIntensity > 0.2) {
      targetTuck = 0.65 + kJumpIntensity * 0.35;
    } else if (this.grounded && this.csgoCrouching) {
      targetTuck = 1.0;
    }
    this.crouchTuck += (targetTuck - this.crouchTuck) * Math.min(1, 15 * dt);

    // Update Soldier rig animations
    this.root.position.copy(this.pos);

    // Face the shooter smoothly
    const dx = playerPos.x - this.pos.x;
    const dz = playerPos.z - this.pos.z;
    this.root.rotation.y = Math.atan2(dx, dz);

    // Limb & posture animation
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const groundCrouchDrop = this.grounded ? 0.34 * this.crouchTuck : 0;
    if (this.grounded) {
      this.animCycle += dt * (2.5 + horizSpeed * 2.1);
      const stride = Math.min(0.65, horizSpeed * 0.12) * Math.sin(this.animCycle);
      this.leftLegPivot.rotation.x = stride * (1 - 0.6 * this.crouchTuck) - 0.65 * this.crouchTuck;
      this.rightLegPivot.rotation.x = -stride * (1 - 0.6 * this.crouchTuck) + 0.45 * this.crouchTuck;
      this.upperBody.position.y = 0.86 - Math.abs(stride) * 0.04 - groundCrouchDrop;
      this.bodyRig.rotation.z = -this.vel.x * 0.022;
    } else {
      // Mid-air K-Jump tuck: knees raised, upper torso slightly compressed & leaning into strafe
      this.leftLegPivot.rotation.x = -0.85 * this.crouchTuck;
      this.rightLegPivot.rotation.x = -0.55 * this.crouchTuck;
      this.upperBody.position.y = 0.86 - 0.16 * this.crouchTuck;
      this.bodyRig.rotation.z = -this.vel.x * 0.032;
    }

    // Keep HP bar facing camera
    const airDrop = !this.grounded ? 0.16 * this.crouchTuck : 0;
    this.hpGroup.position.y = 2.02 - airDrop - groundCrouchDrop;
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
    }
  }
}
