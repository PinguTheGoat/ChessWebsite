import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.getElementById('pawn-stage-canvas');
const preloader = document.getElementById('site-preloader');

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const DESKTOP_KEYS = [
  { p: 0.0,  x: 1.35,  y: -0.15, z: 0.35,  rotY: 0.0,            rotZ: -0.06, scale: 1.18, halo: 0.0 },
  { p: 0.25, x: -2.05, y: 0.18,  z: 0.15,  rotY: Math.PI * 1.15, rotZ: 0.15,  scale: 1.05, halo: 0.0 },
  { p: 0.52, x: 2.55,  y: -0.22, z: -1.45, rotY: Math.PI * 2.25, rotZ: -0.1,  scale: 0.82, halo: 0.0 },
  { p: 0.78, x: -2.1,  y: 0.24,  z: -0.2,  rotY: Math.PI * 3.35, rotZ: 0.08,  scale: 1.02, halo: 0.12 },
  { p: 1.0,  x: 1.45,  y: 0.14,  z: 0.35,  rotY: Math.PI * 4.2,  rotZ: 0.0,   scale: 1.15, halo: 0.92 },
];

const MOBILE_KEYS = [
  { p: 0.0,  x: 0.0, y: -0.35, z: -1.2, rotY: 0.0,            rotZ: -0.04, scale: 0.72, halo: 0.0 },
  { p: 0.25, x: 0.0, y: 0.15,  z: -1.3, rotY: Math.PI * 1.1,  rotZ: 0.06,  scale: 0.7,  halo: 0.0 },
  { p: 0.52, x: 0.0, y: -0.25, z: -1.5, rotY: Math.PI * 2.2,  rotZ: -0.05, scale: 0.66, halo: 0.0 },
  { p: 0.78, x: 0.0, y: 0.2,   z: -1.35,rotY: Math.PI * 3.3,  rotZ: 0.04,  scale: 0.7,  halo: 0.12 },
  { p: 1.0,  x: 0.0, y: 0.05,  z: -1.2, rotY: Math.PI * 4.2,  rotZ: 0.0,   scale: 0.74, halo: 0.88 },
];

function evaluateScrollPose(progress, isDesktop) {
  const keys = isDesktop ? DESKTOP_KEYS : MOBILE_KEYS;
  const p = Math.max(0, Math.min(1, progress));

  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (p >= keys[i].p && p <= keys[i + 1].p) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, b.p - a.p);
  const t = smoothstep((p - a.p) / span);

  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    rotY: lerp(a.rotY, b.rotY, t),
    rotZ: lerp(a.rotZ, b.rotZ, t),
    scale: lerp(a.scale, b.scale, t),
    halo: lerp(a.halo, b.halo, t),
  };
}

function initPawnStage(canvasEl) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function finishPreloaderImmediately() {
    if (preloader) {
      preloader.style.display = 'none';
    }
    document.documentElement.classList.remove('is-preloading');
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    finishPreloaderImmediately();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 50);
  camera.position.set(0, 0.45, 7.2);
  camera.lookAt(0, 0.25, 0);

  // 3-Point Studio Lighting
  const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.5);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc8a45d, 1.8);
  rimLight.position.set(-5, 4, -5);
  scene.add(rimLight);

  const coolFill = new THREE.DirectionalLight(0x9fb8d6, 0.85);
  coolFill.position.set(-4, -2, 4);
  scene.add(coolFill);

  // Materials
  const matObsidian = new THREE.MeshPhysicalMaterial({
    color: 0x16161a,
    metalness: 0.42,
    roughness: 0.22,
    clearcoat: 0.5,
    clearcoatRoughness: 0.18,
  });

  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xc8a45d,
    metalness: 0.92,
    roughness: 0.2,
  });

  const matHalo = new THREE.MeshStandardMaterial({
    color: 0xc8a45d,
    metalness: 0.9,
    roughness: 0.22,
    transparent: true,
    opacity: 0,
  });

  // Root Pawn Rig
  const pawnRig = new THREE.Group();
  const pawnMeshGroup = new THREE.Group();
  pawnRig.add(pawnMeshGroup);
  scene.add(pawnRig);

  // Sculptural 64-segment Staunton Pawn Lathe Profile
  const profile = [
    [0.0, -1.25],
    [0.72, -1.25],
    [0.72, -1.12],
    [0.64, -1.04],
    [0.67, -0.94],
    [0.54, -0.82],
    [0.44, -0.62],
    [0.34, -0.25],
    [0.25, 0.22],
    [0.21, 0.52],
    [0.38, 0.62],
    [0.38, 0.69],
    [0.24, 0.74],
    [0.2, 0.84],
    [0.36, 0.98],
    [0.42, 1.18],
    [0.35, 1.38],
    [0.2, 1.5],
    [0.0, 1.54],
  ].map(([r, y]) => new THREE.Vector2(r, y));

  const pawnBody = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), matObsidian);
  pawnMeshGroup.add(pawnBody);

  // Brass Base Inlay Ring
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.022, 16, 64), matBrass);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -1.08;
  pawnMeshGroup.add(baseRing);

  // Brass Neck Collar Ring
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 16, 64), matBrass);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.655;
  pawnMeshGroup.add(collarRing);

  // Promotion Halo Ring (smoothly scales & fades in near bottom)
  const promoHalo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.016, 16, 64), matHalo);
  promoHalo.rotation.x = Math.PI / 2 - 0.22;
  promoHalo.position.y = 1.62;
  promoHalo.scale.setScalar(0.7);
  pawnMeshGroup.add(promoHalo);

  // Subtle Geometric Coordinate Orbit Ring
  const ringPts = [];
  const segs = 96;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * 1.45, -1.25, Math.sin(a) * 1.45));
  }
  const orbitRing = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: 0x383842, transparent: true, opacity: 0.65 })
  );
  pawnMeshGroup.add(orbitRing);

  // Concentric Brass Impact Shockwave Rings for Freestyle Drop
  const matShock1 = new THREE.MeshBasicMaterial({ color: 0xc8a45d, transparent: true, opacity: 0 });
  const matShock2 = new THREE.MeshBasicMaterial({ color: 0xf3f1eb, transparent: true, opacity: 0 });
  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, -0.25, 1.1);
  scene.add(shockGroup);

  const shockRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.015, 12, 64), matShock1);
  shockRing1.rotation.x = Math.PI / 2;
  shockRing1.position.y = -1.24;
  shockRing1.scale.setScalar(0.4);

  const shockRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.011, 12, 64), matShock2);
  shockRing2.rotation.x = Math.PI / 2;
  shockRing2.position.y = -1.24;
  shockRing2.scale.setScalar(0.35);

  shockGroup.add(shockRing1, shockRing2);

  // Resize Handler
  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  window.addEventListener('resize', handleResize);
  handleResize();

  // Mouse Parallax (damped)
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;
  window.addEventListener(
    'pointermove',
    (e) => {
      targetMouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetMouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    },
    { passive: true }
  );

  // Reduced Motion Fallback
  if (prefersReducedMotion) {
    finishPreloaderImmediately();
    const isDesktop = window.innerWidth >= 960;
    pawnRig.position.set(isDesktop ? 1.35 : 0, -0.15, isDesktop ? 0.35 : -1.2);
    pawnRig.scale.setScalar(isDesktop ? 1.18 : 0.72);
    pawnMeshGroup.rotation.y = -0.45;
    renderer.render(scene, camera);
    return;
  }

  // Scroll State (decoupled from introTl)
  let scrollActive = false;
  let rawScrollProgress = 0;
  let smoothProgress = 0;
  let scrollTriggerInst = null;

  // Render Loop with Exponential Damping
  let idleSpin = 0;
  const timer = new THREE.Timer();
  timer.connect(document);

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    idleSpin += dt * 0.25;

    const kMouse = 1 - Math.exp(-6.0 * dt);
    smoothMouseX += (targetMouseX - smoothMouseX) * kMouse;
    smoothMouseY += (targetMouseY - smoothMouseY) * kMouse;

    if (scrollActive) {
      const kProg = 1 - Math.exp(-5.5 * dt);
      const prevSmooth = smoothProgress;
      smoothProgress += (rawScrollProgress - smoothProgress) * kProg;
      const scrollVel = (smoothProgress - prevSmooth) / Math.max(0.001, dt);
      const clampedLean = Math.max(-0.22, Math.min(0.22, scrollVel * 0.35));

      const isDesktop = window.innerWidth >= 960;
      const pose = evaluateScrollPose(smoothProgress, isDesktop);
      const kRig = 1 - Math.exp(-7.5 * dt);

      pawnRig.position.x += (pose.x - pawnRig.position.x) * kRig;
      pawnRig.position.y += (pose.y - pawnRig.position.y) * kRig;
      pawnRig.position.z += (pose.z - pawnRig.position.z) * kRig;

      pawnRig.rotation.y += (pose.rotY - pawnRig.rotation.y) * kRig;
      pawnRig.rotation.z += (pose.rotZ - pawnRig.rotation.z) * kRig;
      pawnRig.rotation.x += (clampedLean - pawnRig.rotation.x) * kRig;

      const curScale = pawnRig.scale.x + (pose.scale - pawnRig.scale.x) * kRig;
      pawnRig.scale.setScalar(curScale);

      matHalo.opacity += (pose.halo - matHalo.opacity) * kRig;
      const haloScale = 0.7 + pose.halo * 0.32;
      promoHalo.scale.setScalar(haloScale);
    }

    pawnMeshGroup.rotation.y = idleSpin + smoothMouseX * 0.22;
    pawnMeshGroup.rotation.x = smoothMouseY * 0.08;
    orbitRing.rotation.y = -idleSpin * 0.5;

    renderer.render(scene, camera);
  });

  // Freestyle 3D Pawn Reload Choreography + GSAP ScrollTrigger Binding
  function setupChoreography() {
    if (typeof window.gsap === 'undefined') {
      finishPreloaderImmediately();
      scrollActive = true;
      return;
    }

    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

    // Beat 0: Start Pawn High Above Center Frame
    pawnRig.position.set(0, 3.2, 1.1);
    pawnRig.rotation.set(0.26, -Math.PI * 1.4, -0.14);
    pawnRig.scale.setScalar(0.78);
    orbitRing.scale.setScalar(0.01);
    camera.position.z = 6.1;

    const lenis = window.__chessLenis;
    if (lenis) lenis.stop();

    const isDesktop = window.innerWidth >= 960;
    const startPose = evaluateScrollPose(0, isDesktop);

    if (ScrollTrigger) {
      const storyEl = document.getElementById('scroll-story');
      if (storyEl) {
        scrollTriggerInst = ScrollTrigger.create({
          trigger: storyEl,
          start: 'top top',
          end: 'bottom bottom',
          onUpdate: (self) => {
            rawScrollProgress = self.progress;
          },
        });
      }
    }

    const introTl = gsap.timeline({
      onComplete: () => {
        if (preloader) preloader.style.display = 'none';
        shockGroup.visible = false;
        document.documentElement.classList.remove('is-preloading');
        if (lenis) lenis.start();
        if (ScrollTrigger) ScrollTrigger.refresh();

        if (scrollTriggerInst) {
          rawScrollProgress = scrollTriggerInst.progress;
          smoothProgress = rawScrollProgress;
        }
        pawnRig.rotation.y = 0;
        scrollActive = true;
      },
    });

    introTl
      // Beat 1: Weighted Drop & Touchdown (0.0 -> 0.50s)
      .to(
        pawnRig.position,
        { y: -0.25, duration: 0.5, ease: 'power4.out' },
        0
      )
      .to(
        pawnRig.rotation,
        { x: 0, y: 0, z: 0, duration: 0.5, ease: 'power3.out' },
        0
      )
      .to(
        pawnRig.scale,
        { x: 0.96, y: 0.96, z: 0.96, duration: 0.5, ease: 'power3.out' },
        0
      )
      // Impact Shockwave + Recoil Bounce + Camera Micro-Push
      .to(
        pawnMeshGroup.position,
        { y: -0.09, duration: 0.1, ease: 'power2.out', yoyo: true, repeat: 1 },
        0.44
      )
      .to(
        camera.position,
        { z: 5.75, duration: 0.14, ease: 'power2.out' },
        0.44
      )
      .to(
        matShock1,
        { opacity: 0.85, duration: 0.08, ease: 'power1.out' },
        0.44
      )
      .to(
        shockRing1.scale,
        { x: 3.4, y: 3.4, z: 3.4, duration: 0.72, ease: 'power3.out' },
        0.44
      )
      .to(
        matShock1,
        { opacity: 0, duration: 0.62, ease: 'power2.out' },
        0.54
      )
      .to(
        matShock2,
        { opacity: 0.55, duration: 0.08, ease: 'power1.out' },
        0.52
      )
      .to(
        shockRing2.scale,
        { x: 2.6, y: 2.6, z: 2.6, duration: 0.65, ease: 'power3.out' },
        0.52
      )
      .to(
        matShock2,
        { opacity: 0, duration: 0.55, ease: 'power2.out' },
        0.62
      )
      // Beat 2: Freestyle Whip-Spin & Orbit Ring Bloom (0.52 -> 1.15s)
      .to(
        pawnRig.rotation,
        { y: Math.PI * 2, duration: 0.65, ease: 'power3.inOut' },
        0.52
      )
      .to(
        pawnRig.rotation,
        { z: -0.15, duration: 0.25, ease: 'power2.out' },
        0.55
      )
      .to(
        orbitRing.scale,
        { x: 1, y: 1, z: 1, duration: 0.55, ease: 'back.out(1.4)' },
        0.55
      )
      // Beat 3: Glide into Hero Stance & Sweep Curtain (1.02 -> 1.75s)
      .to(
        camera.position,
        { z: 7.2, duration: 0.7, ease: 'power3.inOut' },
        0.95
      )
      .to(
        pawnRig.position,
        { x: startPose.x, y: startPose.y, z: startPose.z, duration: 0.72, ease: 'power3.inOut' },
        1.0
      )
      .to(
        pawnRig.rotation,
        { z: startPose.rotZ, duration: 0.72, ease: 'power3.inOut' },
        1.0
      )
      .to(
        pawnRig.scale,
        { x: startPose.scale, y: startPose.scale, z: startPose.scale, duration: 0.72, ease: 'power3.inOut' },
        1.0
      )
      .to(
        preloader,
        { yPercent: -100, duration: 0.7, ease: 'power4.inOut' },
        1.02
      )
      .from(
        '[data-hero-reveal]',
        {
          y: 26,
          opacity: 0,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        },
        1.2
      );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupChoreography);
  } else {
    setupChoreography();
  }
}

if (canvas) {
  initPawnStage(canvas);
}
