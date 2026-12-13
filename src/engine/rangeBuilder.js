import * as THREE from '../../vendor/three/three.module.js';

function createGridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b242f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete noise speckle
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor grid lines
  ctx.strokeStyle = 'rgba(130, 175, 220, 0.12)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 512; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Major meter border
  ctx.strokeStyle = 'rgba(255, 118, 52, 0.26)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#24303e';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#1c2632';
  ctx.fillRect(0, 180, 512, 76);

  ctx.fillStyle = '#ff6a33';
  ctx.fillRect(0, 174, 512, 6);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 128) {
    ctx.strokeRect(x, 0, 128, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDistanceSignTexture(label) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#101822';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#ff6a33';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#e8f1fa';
  ctx.font = 'bold 44px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTrainingRange(scene) {
  scene.background = new THREE.Color('#0e151f');
  scene.fog = new THREE.Fog('#0e151f', 28, 72);

  // Lighting
  const hemi = new THREE.HemisphereLight('#bfd9ff', '#1c242e', 0.85);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight('#fff4e6', 1.35);
  dirLight.position.set(10, 22, 12);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 65;
  dirLight.shadow.camera.left = -22;
  dirLight.shadow.camera.right = 22;
  dirLight.shadow.camera.top = 22;
  dirLight.shadow.camera.bottom = -22;
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight('#7bb3ff', 0.45);
  fillLight.position.set(-14, 10, -18);
  scene.add(fillLight);

  // Range floor
  const floorGeo = new THREE.PlaneGeometry(44, 68);
  const floorMat = new THREE.MeshStandardMaterial({
    map: createGridTexture(),
    roughness: 0.88,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -24);
  floor.receiveShadow = true;
  floor.userData.isEnvironment = true;
  scene.add(floor);

  // Shooting platform line
  const lineMat = new THREE.MeshBasicMaterial({ color: '#00e5ff' });
  const firingLine = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.14), lineMat);
  firingLine.rotation.x = -Math.PI / 2;
  firingLine.position.set(0, 0.015, -2.2);
  scene.add(firingLine);

  // Side walls & backstop
  const wallMat = new THREE.MeshStandardMaterial({
    map: createWallTexture(),
    roughness: 0.8,
    metalness: 0.15,
  });

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 68), wallMat);
  leftWall.position.set(-16.5, 4.5, -24);
  leftWall.receiveShadow = true;
  leftWall.userData.isEnvironment = true;
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 68), wallMat);
  rightWall.position.set(16.5, 4.5, -24);
  rightWall.receiveShadow = true;
  rightWall.userData.isEnvironment = true;
  scene.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 1.0), wallMat);
  backWall.position.set(0, 5, -46);
  backWall.receiveShadow = true;
  backWall.userData.isEnvironment = true;
  scene.add(backWall);

  // Overhead range beams + emissive light strips
  const beamMat = new THREE.MeshStandardMaterial({
    color: '#1b2532',
    roughness: 0.6,
    metalness: 0.45,
  });
  const stripMat = new THREE.MeshBasicMaterial({ color: '#d9ecff' });
  for (let z = -6; z >= -42; z -= 9) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(33, 0.45, 0.65), beamMat);
    beam.position.set(0, 8.8, z);
    scene.add(beam);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(20, 0.08, 0.25), stripMat);
    strip.position.set(0, 8.54, z);
    scene.add(strip);
  }

  // Distance strips & side markers (10m, 20m, 30m, 40m)
  const distLineMat = new THREE.MeshBasicMaterial({
    color: '#ff7634',
    transparent: true,
    opacity: 0.48,
  });
  for (const dist of [10, 20, 30, 40]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(31, 0.1), distLineMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.012, -dist);
    scene.add(strip);

    const signMat = new THREE.MeshBasicMaterial({
      map: createDistanceSignTexture(`${dist}M`),
    });
    for (const side of [-15.9, 15.9]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.8), signMat);
      sign.position.set(side, 2.4, -dist);
      sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(sign);
    }
  }

  // Tactical cover crates along edges (won't block center lanes)
  const crateMat = new THREE.MeshStandardMaterial({
    color: '#34465a',
    roughness: 0.72,
    metalness: 0.2,
  });
  const crateTrimMat = new THREE.MeshStandardMaterial({
    color: '#ff6a33',
    roughness: 0.5,
    metalness: 0.3,
  });

  const crateSpecs = [
    [-12.8, 0.75, -13, 2.2, 1.5, 1.4],
    [12.8, 0.75, -16, 2.2, 1.5, 1.4],
    [-11.8, 1.0, -28, 2.5, 2.0, 1.6],
    [11.8, 1.0, -31, 2.5, 2.0, 1.6],
  ];
  for (const [x, y, z, w, h, d] of crateSpecs) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
    crate.position.set(x, y, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    crate.userData.isEnvironment = true;
    scene.add(crate);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.1, d + 0.04), crateTrimMat);
    trim.position.set(x, y + h * 0.32, z);
    scene.add(trim);
  }

  // Transient FX manager (tracers & impact sparks)
  const effects = [];

  function spawnTracer(start, end, isHeadshot = false) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: isHeadshot ? '#ff4433' : '#ffd27a',
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    effects.push({ obj: line, mat, geo, life: 0.08, maxLife: 0.08 });
  }

  function spawnImpact(pos, color = '#ffaa44') {
    const geo = new THREE.SphereGeometry(0.065, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
    });
    const spark = new THREE.Mesh(geo, mat);
    spark.position.copy(pos);
    scene.add(spark);
    effects.push({ obj: spark, mat, geo, life: 0.18, maxLife: 0.18, scaleUp: true });
  }

  function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const fx = effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        scene.remove(fx.obj);
        fx.geo.dispose();
        fx.mat.dispose();
        effects.splice(i, 1);
      } else {
        const ratio = fx.life / fx.maxLife;
        fx.mat.opacity = ratio;
        if (fx.scaleUp) {
          const s = 1 + (1 - ratio) * 1.8;
          fx.obj.scale.setScalar(s);
        }
      }
    }
  }

  function clearEffects() {
    for (const fx of effects) {
      scene.remove(fx.obj);
      fx.geo.dispose();
      fx.mat.dispose();
    }
    effects.length = 0;
  }

  return {
    spawnTracer,
    spawnImpact,
    updateEffects,
    clearEffects,
  };
}
