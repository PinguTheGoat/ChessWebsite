import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.getElementById('hero-3d-canvas');
const container = document.getElementById('hero-3d-wrap');

if (canvas && container) {
  initHero3D(canvas, container);
}

function initHero3D(canvasEl, wrapEl) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    return;
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.72;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.set(4.8, 4.1, 6.2);
  camera.lookAt(0, 0.75, 0);

  // 3-Point Studio Lighting
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.3);
  keyLight.position.set(6, 10, 7);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 25;
  keyLight.shadow.camera.left = -4.5;
  keyLight.shadow.camera.right = 4.5;
  keyLight.shadow.camera.top = 4.5;
  keyLight.shadow.camera.bottom = -4.5;
  keyLight.shadow.bias = -0.0008;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xc9d6e8, 0.8);
  fillLight.position.set(-6, 5, -4);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight(0xd4a359, 6, 18);
  rimLight.position.set(-3.2, 3.6, -4.4);
  scene.add(rimLight);

  // Materials
  const matWalnut = new THREE.MeshStandardMaterial({
    color: 0x2a1e16,
    roughness: 0.45,
    metalness: 0.08,
  });

  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xc9a259,
    roughness: 0.22,
    metalness: 0.88,
  });

  const matTravertine = new THREE.MeshStandardMaterial({
    color: 0xe8e0cf,
    roughness: 0.34,
    metalness: 0.04,
  });

  const matBasalt = new THREE.MeshStandardMaterial({
    color: 0x22211f,
    roughness: 0.42,
    metalness: 0.12,
  });

  const matObsidian = new THREE.MeshStandardMaterial({
    color: 0x1b1a18,
    roughness: 0.18,
    metalness: 0.35,
  });

  const matAlabaster = new THREE.MeshStandardMaterial({
    color: 0xece5d5,
    roughness: 0.26,
    metalness: 0.05,
  });

  // Root Diorama Group
  const diorama = new THREE.Group();
  scene.add(diorama);

  // Plinth Base (4x4 Architectural Center Board)
  const tileSize = 1.05;
  const boardSpan = tileSize * 4;

  const walnutBase = new THREE.Mesh(
    new THREE.BoxGeometry(boardSpan + 0.56, 0.32, boardSpan + 0.56),
    matWalnut
  );
  walnutBase.position.y = -0.16;
  walnutBase.receiveShadow = true;
  diorama.add(walnutBase);

  const brassTrim = new THREE.Mesh(
    new THREE.BoxGeometry(boardSpan + 0.62, 0.06, boardSpan + 0.62),
    matBrass
  );
  brassTrim.position.y = -0.02;
  diorama.add(brassTrim);

  const tileGeo = new THREE.BoxGeometry(tileSize - 0.02, 0.08, tileSize - 0.02);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const isLight = (r + c) % 2 === 0;
      const tile = new THREE.Mesh(tileGeo, isLight ? matTravertine : matBasalt);
      tile.position.set(
        (c - 1.5) * tileSize,
        0.04,
        (r - 1.5) * tileSize
      );
      tile.receiveShadow = true;
      diorama.add(tile);
    }
  }

  // Subtle Floating Coordinate Grid beneath Plinth
  const gridPoints = [];
  const gridHalf = 4.5;
  const gridStep = 1.5;
  for (let i = -gridHalf; i <= gridHalf; i += gridStep) {
    gridPoints.push(new THREE.Vector3(i, -0.85, -gridHalf), new THREE.Vector3(i, -0.85, gridHalf));
    gridPoints.push(new THREE.Vector3(-gridHalf, -0.85, i), new THREE.Vector3(gridHalf, -0.85, i));
  }
  const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPoints);
  const gridLines = new THREE.LineSegments(
    gridGeo,
    new THREE.LineBasicMaterial({ color: 0x3a3630, transparent: true, opacity: 0.45 })
  );
  diorama.add(gridLines);

  // Lathe Helper for Crisp Staunton Profiles
  function buildLathePiece(pts, material) {
    const vectors = pts.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(vectors, 48);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // 1. Hero King (Architectural Brass on d4)
  const kingGroup = new THREE.Group();
  const kingBody = buildLathePiece(
    [
      [0, 0],
      [0.36, 0],
      [0.36, 0.08],
      [0.31, 0.14],
      [0.33, 0.2],
      [0.24, 0.28],
      [0.18, 0.55],
      [0.14, 0.95],
      [0.16, 1.28],
      [0.25, 1.35],
      [0.25, 1.41],
      [0.18, 1.46],
      [0.24, 1.72],
      [0.27, 1.84],
      [0.15, 1.9],
      [0.06, 1.94],
      [0, 1.95],
    ],
    matBrass
  );
  kingGroup.add(kingBody);

  // King Cross Finial
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.075), matBrass);
  crossV.position.y = 2.08;
  crossV.castShadow = true;
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.075), matBrass);
  crossH.position.y = 2.12;
  crossH.castShadow = true;
  kingGroup.add(crossV, crossH);

  kingGroup.position.set(-0.525, 0.08, 0.525);
  diorama.add(kingGroup);

  // 2. Opposing Queen (Polished Obsidian on e5)
  const queenGroup = new THREE.Group();
  const queenBody = buildLathePiece(
    [
      [0, 0],
      [0.34, 0],
      [0.34, 0.08],
      [0.29, 0.14],
      [0.31, 0.19],
      [0.22, 0.27],
      [0.16, 0.55],
      [0.13, 0.92],
      [0.15, 1.2],
      [0.23, 1.27],
      [0.23, 1.32],
      [0.17, 1.37],
      [0.24, 1.62],
      [0.2, 1.68],
      [0.1, 1.72],
      [0, 1.74],
    ],
    matObsidian
  );
  const queenFinial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 24, 16), matObsidian);
  queenFinial.position.y = 1.8;
  queenFinial.castShadow = true;
  queenGroup.add(queenBody, queenFinial);
  queenGroup.position.set(0.525, 0.08, -0.525);
  diorama.add(queenGroup);

  // 3. Flanking Bishop (Warm Alabaster on c3)
  const bishopGroup = new THREE.Group();
  const bishopBody = buildLathePiece(
    [
      [0, 0],
      [0.29, 0],
      [0.29, 0.07],
      [0.25, 0.12],
      [0.2, 0.22],
      [0.14, 0.5],
      [0.11, 0.82],
      [0.19, 0.9],
      [0.19, 0.95],
      [0.14, 1.0],
      [0.19, 1.22],
      [0.13, 1.38],
      [0.05, 1.45],
      [0, 1.47],
    ],
    matAlabaster
  );
  const bishopTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), matAlabaster);
  bishopTip.position.y = 1.52;
  bishopTip.castShadow = true;
  bishopGroup.add(bishopBody, bishopTip);
  bishopGroup.position.set(-1.575, 0.08, 1.575);
  diorama.add(bishopGroup);

  // 4. Flanking Rook (Matte Basalt on f6)
  const rookGroup = new THREE.Group();
  const rookBody = buildLathePiece(
    [
      [0, 0],
      [0.3, 0],
      [0.3, 0.07],
      [0.26, 0.13],
      [0.2, 0.22],
      [0.16, 0.55],
      [0.15, 0.92],
      [0.22, 1.0],
      [0.22, 1.22],
      [0.14, 1.22],
      [0.14, 1.15],
      [0, 1.15],
    ],
    matBasalt
  );
  rookGroup.add(rookBody);
  // Battlement Crests
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.07), matBasalt);
    merlon.position.set(Math.cos(angle) * 0.18, 1.26, Math.sin(angle) * 0.18);
    merlon.rotation.y = -angle;
    merlon.castShadow = true;
    rookGroup.add(merlon);
  }
  rookGroup.position.set(1.575, 0.08, -1.575);
  diorama.add(rookGroup);

  // Interactive Parallax & Drag Orbit State
  let targetRotY = -0.35;
  let targetRotX = 0.04;
  let currentRotY = targetRotY;
  let currentRotX = targetRotX;
  let isDragging = false;
  let prevX = 0;
  let prevY = 0;

  wrapEl.addEventListener('pointerdown', (e) => {
    isDragging = true;
    prevX = e.clientX;
    prevY = e.clientY;
    wrapEl.style.cursor = 'grabbing';
  });

  window.addEventListener('pointerup', () => {
    if (isDragging) {
      isDragging = false;
      wrapEl.style.cursor = 'grab';
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (isDragging) {
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      targetRotY += dx * 0.008;
      targetRotX = Math.max(-0.22, Math.min(0.28, targetRotX + dy * 0.004));
      return;
    }
    const rect = wrapEl.getBoundingClientRect();
    if (e.clientY <= rect.bottom + 80) {
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      targetRotY = -0.35 + nx * 0.18;
      targetRotX = 0.04 + ny * 0.06;
    }
  });

  // Resize Handling
  function resize() {
    const width = wrapEl.clientWidth || 600;
    const height = wrapEl.clientHeight || 480;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(wrapEl);
  resize();

  const timer = new THREE.Timer();
  timer.connect(document);

  let isVisible = true;
  let elapsed = 0;

  function renderFrame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    elapsed += dt;

    // Gentle idle drift when not dragging
    const idleOffset = isDragging ? 0 : Math.sin(elapsed * 0.45) * 0.08;
    currentRotY += (targetRotY + idleOffset - currentRotY) * 0.08;
    currentRotX += (targetRotX - currentRotX) * 0.08;

    diorama.rotation.y = currentRotY;
    diorama.rotation.x = currentRotX;
    kingGroup.position.y = 0.08 + Math.sin(elapsed * 1.4) * 0.025;

    renderer.render(scene, camera);
  }

  if (prefersReducedMotion) {
    diorama.rotation.y = targetRotY;
    diorama.rotation.x = targetRotX;
    renderer.render(scene, camera);
    return;
  }

  function startLoop() {
    if (isVisible) {
      renderer.setAnimationLoop(renderFrame);
    }
  }

  function stopLoop() {
    renderer.setAnimationLoop(null);
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        isVisible = entry.isIntersecting;
        if (isVisible) startLoop();
        else stopLoop();
      });
    },
    { threshold: 0.05 }
  );
  io.observe(wrapEl);

  startLoop();
}
