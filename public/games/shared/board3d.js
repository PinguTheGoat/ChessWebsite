/* 3D board. Same interface as Board2D. Draws a frame only when something changes. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSet } from './pieces3d.js';
import { ALL_SQUARES, FILES, parseFen, reducedMotion, sideEffects, toSquare, toXY } from './squares.js';

const HOME = { polar: 0.54 };
const POLAR = [0.12, 1.2];
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const outBounce = (t) => {
  const n = 7.5625; const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
/* White sits at +z. */
const worldOf = (sq) => { const [x, y] = toXY(sq); return [x - 3.5, 3.5 - y]; };

export class Board3D {
  constructor(host, { onPick, onDrop, canDrag }) {
    this.on = { onPick, onDrop, canDrag };
    this.host = host;
    this.orientation = 'w';
    this.pieces = new Map();
    this.tweens = new Set();
    this.dead = false;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.el = this.renderer.domElement;
    this.el.className = 'board3d';
    host.append(this.el);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.55;

    const key = new THREE.DirectionalLight(0xfff0d6, 2.6);
    key.position.set(-5, 9, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 22 });
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
    const rim = new THREE.DirectionalLight(0xc8a45d, 1.1);
    rim.position.set(6, 4, -6);
    this.scene.add(key, rim);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    this.home = { radius: 16, tz: 0 };
    this.view = { azimuth: 0, polar: HOME.polar, radius: 16, tx: 0, tz: 0 };

    this.set = createSet(THREE);
    this.#buildBoard();
    this.#buildMarks();
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.el.addEventListener('pointerdown', (e) => this.#down(e));
    this.onHide = () => { if (document.hidden) this.#finishAll(); };
    document.addEventListener('visibilitychange', this.onHide);
    this.resizer = new ResizeObserver(() => this.#resize());
    this.resizer.observe(host);
    this.#resize();
  }

  /* ---------- scene ---------- */

  #buildBoard() {
    const square = new THREE.BoxGeometry(1, 0.12, 1);
    const mats = [0x574f44, 0xb3a68e].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.02 }));
    ALL_SQUARES.forEach((sq) => {
      const [x, y] = toXY(sq);
      const m = new THREE.Mesh(square, mats[(x + y) % 2]);
      const [wx, wz] = worldOf(sq);
      m.position.set(wx, -0.06, wz);
      m.receiveShadow = true;
      this.scene.add(m);
    });
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(9.1, 0.34, 9.1),
      new THREE.MeshPhysicalMaterial({ color: 0x141417, roughness: 0.35, metalness: 0.2, clearcoat: 0.4 }),
    );
    frame.position.y = -0.19;
    frame.receiveShadow = true;
    this.scene.add(frame);

    const brass = new THREE.MeshStandardMaterial({ color: 0xc8a45d, metalness: 0.92, roughness: 0.28 });
    [[0, 4.03, 8.1, 0.03], [0, -4.03, 8.1, 0.03], [4.03, 0, 0.03, 8.1], [-4.03, 0, 0.03, 8.1]].forEach(([x, z, w, d]) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), brass);
      strip.position.set(x, -0.012, z);
      this.scene.add(strip);
    });

    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = this.labelCanvas.height = 1456;
    this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTex.colorSpace = THREE.SRGBColorSpace;
    this.labelTex.anisotropy = 8;
    const labels = new THREE.Mesh(
      new THREE.PlaneGeometry(9.1, 9.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: this.labelTex, transparent: true, depthWrite: false }),
    );
    labels.position.y = -0.016;
    this.scene.add(labels);
    this.#drawLabels();
    document.fonts?.ready.then(() => { if (!this.dead) this.#drawLabels(); });
  }

  #drawLabels() {
    const c = this.labelCanvas.getContext('2d');
    const u = 160;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 1456, 1456);
    c.translate(728, 728);
    if (this.orientation === 'b') c.rotate(Math.PI);
    c.fillStyle = '#a9a397';
    c.font = '600 44px Archivo, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const at = (i - 3.5) * u;
      const file = this.orientation === 'w' ? i : 7 - i;
      const rank = this.orientation === 'w' ? 8 - i : i + 1;
      c.fillText(FILES[file], at, 4.3 * u);
      c.fillText(String(rank), -4.3 * u, at);
    }
    this.labelTex.needsUpdate = true;
    this.#draw();
  }

  #buildMarks() {
    const flat = (geo) => geo.rotateX(-Math.PI / 2);
    const tile = flat(new THREE.PlaneGeometry(1, 1));
    const dot = flat(new THREE.CircleGeometry(0.15, 28));
    const halo = flat(new THREE.RingGeometry(0.4, 0.47, 40));
    const edge = flat(new THREE.RingGeometry(0.62, 0.7, 4, 1, Math.PI / 4));
    const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false });
    this.markTypes = {
      last: [tile, mat(0xc8a45d, 0.42)],
      selected: [tile, mat(0xd8b774, 0.8)],
      check: [tile, mat(0xc94a4a, 0.85)],
      hint: [edge, mat(0xf0c868, 1)],
      target: [dot, mat(0x2f6f4f, 0.95)],
      taking: [halo, mat(0x2f6f4f, 0.95)],
      cursor: [edge, mat(0xffffff, 1)],
    };
    this.marks = new THREE.Group();
    this.scene.add(this.marks);
  }

  /* ---------- drawing and motion ---------- */

  #draw() {
    if (this.frame || this.dead) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = null;
      if (this.dead) return;
      this.tweens.forEach((t) => t.step(now));
      this.#aim();
      this.renderer.render(this.scene, this.camera);
      if (this.tweens.size) this.#draw();
    });
  }

  #tween(ms, apply, ease = inOut) {
    return new Promise((resolve) => {
      const finish = () => { this.tweens.delete(t); apply(1); resolve(); };
      let start = null;
      const t = {
        finish,
        step: (now) => {
          start ??= now;
          const k = (now - start) / ms;
          if (k >= 1) finish();
          else apply(ease(k));
        },
      };
      if (this.dead || document.hidden || ms <= 0 || reducedMotion()) { apply(1); this.#draw(); return resolve(); }
      this.tweens.add(t);
      this.#draw();
    });
  }

  #finishAll() { while (this.tweens.size) this.tweens.forEach((t) => t.finish()); }

  #aim(view = this.view) {
    const { azimuth, polar, radius, tx, tz } = view;
    this.camera.position.set(
      tx + radius * Math.sin(polar) * Math.sin(azimuth),
      radius * Math.cos(polar),
      tz + radius * Math.sin(polar) * Math.cos(azimuth),
    );
    this.camera.lookAt(tx, 0.1, tz);
    this.camera.updateMatrixWorld();
  }

  /* Closest distance at which the whole board, with pieces, is in view. */
  #fit() {
    const v = new THREE.Vector3();
    const corners = [-4.5, 4.5].flatMap((x) => [-4.5, 4.5].flatMap((z) => [[x, -0.3, z], [x * 0.87, 1.5, z * 0.87]]));
    for (let radius = 9; radius < 45; radius += 0.25) {
      for (let tz = -1; tz <= 1.5; tz += 0.1) {
        this.#aim({ azimuth: 0, polar: HOME.polar, radius, tx: 0, tz });
        if (corners.every((c) => { v.set(...c).project(this.camera); return Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98; })) return { radius, tz };
      }
    }
    return { radius: 45, tz: 0 };
  }

  #resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h || this.dead) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    /* A glide in progress is heading for the old size's position. */
    if (!this.focused) this.#finishAll();
    this.home = this.#fit();
    if (!this.focused) Object.assign(this.view, this.#homeView);
    this.#draw();
  }

  #glide(to, ms) {
    const from = { ...this.view };
    /* Go the short way round. */
    const turn = Math.atan2(Math.sin(to.azimuth - from.azimuth), Math.cos(to.azimuth - from.azimuth));
    return this.#tween(ms, (k) => {
      ['polar', 'radius', 'tx', 'tz'].forEach((p) => { this.view[p] = from[p] + (to[p] - from[p]) * k; });
      this.view.azimuth = from.azimuth + turn * k;
    });
  }

  get #homeView() {
    const sign = this.orientation === 'w' ? 1 : -1;
    return { polar: HOME.polar, azimuth: this.#homeAzimuth, radius: this.home.radius, tx: 0, tz: this.home.tz * sign };
  }

  get #homeAzimuth() { return this.orientation === 'w' ? 0 : Math.PI; }

  resetCamera(ms = 900) {
    this.focused = false;
    return this.#glide(this.#homeView, ms);
  }

  /* Low, close view of the given squares. */
  focusOn(squares, ms = 1400) {
    if (reducedMotion()) return Promise.resolve();
    this.focused = true;
    const pts = squares.map(worldOf);
    const mid = (i) => pts.reduce((s, p) => s + p[i], 0) / pts.length;
    const spread = Math.max(...pts.map((p) => Math.hypot(p[0] - mid(0), p[1] - mid(1))));
    const side = mid(0) > 0 ? -1 : 1;
    const flip = this.orientation === 'w' ? 1 : -1;
    return this.#glide({
      azimuth: this.#homeAzimuth + side * flip * 0.55,
      polar: 1.05,
      radius: (6.5 + spread * 2) * Math.max(1, 1.1 / this.camera.aspect),
      tx: mid(0),
      tz: mid(1),
    }, ms);
  }

  /* ---------- input ---------- */

  #cast(e) {
    const r = this.el.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.#aim();
    this.ray.setFromCamera(ndc, this.camera);
  }

  #ground(e) {
    this.#cast(e);
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.plane, p) ? p : null;
  }

  #groundSquare(e) {
    const p = this.#ground(e);
    return p ? toSquare(Math.floor(p.x + 4), Math.floor(4 - p.z)) : null;
  }

  /* A tall piece can cover the square behind it. Take the piece if it is yours,
     otherwise the square under the pointer. */
  #pickSquare(e) {
    this.#cast(e);
    const hit = this.ray.intersectObjects([...this.pieces.values()], true)[0];
    if (hit) {
      let o = hit.object;
      while (o.parent && !o.userData.type) o = o.parent;
      const sq = [...this.pieces].find(([, g]) => g === o)?.[0];
      const ground = this.#groundSquare(e);
      if (this.targets?.includes(ground) && !this.targets.includes(sq)) return ground;
      if (sq) return sq;
    }
    return this.#groundSquare(e);
  }

  #down(e) {
    if (e.button) return;
    const from = this.#pickSquare(e);
    const drag = from && this.on.canDrag(from) ? this.pieces.get(from) : null;
    const start = [e.clientX, e.clientY];
    const view = { ...this.view };
    let moved = false;
    if (drag) this.on.onPick(from);

    const move = (ev) => {
      const dx = ev.clientX - start[0];
      const dy = ev.clientY - start[1];
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      if (drag) {
        const p = this.#ground(ev);
        if (p) drag.position.set(p.x, 0.25, p.z);
      } else if (!this.focused) {
        this.view.azimuth = view.azimuth - dx * 0.006;
        this.view.polar = Math.min(POLAR[1], Math.max(POLAR[0], view.polar - dy * 0.005));
      }
      this.#draw();
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (drag && moved) {
        const [x, z] = worldOf(from);
        drag.position.set(x, 0, z);
        this.#draw();
        const to = ev.type === 'pointerup' ? this.#groundSquare(ev) : null;
        if (to && to !== from) this.on.onDrop(from, to);
      } else if (!drag && !moved && from && ev.type === 'pointerup') {
        this.on.onPick(from);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  /* ---------- board interface ---------- */

  #add(sq, { type, color }) {
    const g = this.set.make(type, color);
    const [x, z] = worldOf(sq);
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.pieces.set(sq, g);
    return g;
  }

  setPosition(fen) {
    this.#finishAll();
    this.pieces.forEach((g) => this.scene.remove(g));
    this.pieces.clear();
    parseFen(fen).forEach((p, sq) => this.#add(sq, p));
    this.#draw();
  }

  async animateMove(move, { slow = false, onImpact } = {}) {
    this.#finishAll();
    const { rook, taken } = sideEffects(move);
    const piece = this.pieces.get(move.from);
    const victim = taken ? this.pieces.get(taken) : null;
    if (!piece) return;
    if (taken) this.pieces.delete(taken);

    const slide = (g, from, to, ms, lift) => {
      this.pieces.delete(from);
      this.pieces.set(to, g);
      const [x0, z0] = worldOf(from);
      const [x1, z1] = worldOf(to);
      return this.#tween(ms, (k) => {
        g.position.set(x0 + (x1 - x0) * k, Math.sin(Math.PI * k) * lift, z0 + (z1 - z0) * k);
      });
    };

    const ms = slow ? 1100 : 340;
    const lift = move.piece === 'n' ? 1.3 : victim ? 0.55 : 0.12;
    const travel = [slide(piece, move.from, move.to, ms, lift)];
    if (rook && this.pieces.has(rook[0])) travel.push(slide(this.pieces.get(rook[0]), ...rook, ms, 0.12));
    await travel[0];
    onImpact?.();

    if (move.promotion) {
      this.scene.remove(piece);
      if (this.pieces.get(move.to) === piece) {
        const made = this.#add(move.to, { type: move.promotion, color: move.color });
        this.#tween(320, (k) => made.scale.setScalar(0.6 + 0.4 * k));
      }
    }
    if (victim) this.#knock(victim, move, slow);
    await Promise.all(travel);
  }

  /* The taken piece is hit away from the attacker, tips over and drops off. */
  async #knock(victim, move, slow) {
    const [ax, az] = worldOf(move.from);
    const { x, z } = victim.position;
    const d = Math.hypot(x - ax, z - az) || 1;
    const [dx, dz] = [(x - ax) / d, (z - az) / d];
    const axis = new THREE.Vector3(dz, 0, -dx);
    const q0 = victim.quaternion.clone();
    const turn = new THREE.Quaternion();
    const radius = this.view.radius;
    if (!this.focused) this.#tween(180, (k) => { this.view.radius = radius * (1 - 0.012 * Math.sin(Math.PI * k)); });
    await this.#tween(slow ? 900 : 420, (k) => {
      victim.position.set(x + dx * 1.1 * k, Math.sin(Math.PI * k) * 0.5, z + dz * 1.1 * k);
      victim.quaternion.copy(turn.setFromAxisAngle(axis, k * 1.7)).multiply(q0);
      victim.scale.setScalar(1 - Math.max(0, k - 0.55) / 0.45);
    }, (t) => t);
    this.scene.remove(victim);
    this.#draw();
  }

  async fallKing(sq) {
    const king = this.pieces.get(sq);
    if (!king) return;
    const side = king.position.x > 0 ? 1 : -1;
    await this.#tween(1000, (k) => {
      king.rotation.z = side * k * (Math.PI / 2 - 0.12);
      king.position.y = k * 0.3;
    }, outBounce);
  }

  setOrientation(color) {
    if (color === this.orientation) return;
    this.orientation = color;
    this.#drawLabels();
    this.resetCamera(800);
  }

  highlight({ selected, targets = [], last = [], hint = [], check, cursor } = {}) {
    this.targets = targets;
    this.marks.clear();
    const put = (kind, sq, y) => {
      if (!sq) return;
      const m = new THREE.Mesh(...this.markTypes[kind]);
      const [x, z] = worldOf(sq);
      m.position.set(x, y, z);
      m.renderOrder = y * 1000;
      this.marks.add(m);
    };
    last.forEach((sq) => put('last', sq, 0.004));
    put('check', check, 0.006);
    put('selected', selected, 0.007);
    targets.forEach((sq) => put(this.pieces.has(sq) ? 'taking' : 'target', sq, 0.009));
    hint.forEach((sq) => put('hint', sq, 0.01));
    put('cursor', cursor, 0.012);
    this.#draw();
  }

  destroy() {
    this.#finishAll();
    this.dead = true;
    cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    document.removeEventListener('visibilitychange', this.onHide);
    this.set.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.el.remove();
  }
}
