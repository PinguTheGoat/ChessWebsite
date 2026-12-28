import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/* The chess set: ebony and ivory with brass fittings. One square is one unit. */
export function createSet(THREE) {
  const SEG = 48;
  const brass = new THREE.MeshStandardMaterial({ color: 0xc8a45d, metalness: 0.92, roughness: 0.24 });
  const body = {
    w: new THREE.MeshPhysicalMaterial({ color: 0xf3ead6, roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    b: new THREE.MeshPhysicalMaterial({ color: 0x17171b, metalness: 0.35, roughness: 0.24, clearcoat: 0.5, clearcoatRoughness: 0.18 }),
  };

  const lathe = (draw) => {
    const path = new THREE.Path();
    path.moveTo(0.0001, 0);
    draw(path);
    const pts = path.getPoints(14).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y));
    return new THREE.LatheGeometry(pts, SEG);
  };

  /* Foot, waist and collar shared by every turned piece. */
  const stem = (p, r, neckY, neckR, collarR) => {
    p.lineTo(r, 0);
    p.quadraticCurveTo(r + 0.012, 0.045, r, 0.09);
    p.lineTo(r * 0.88, 0.12);
    p.quadraticCurveTo(r * 0.94, 0.17, r * 0.76, 0.21);
    p.bezierCurveTo(r * 0.5, 0.3, neckR, neckY * 0.55, neckR, neckY);
    p.lineTo(collarR, neckY + 0.035);
    p.lineTo(collarR, neckY + 0.065);
    p.lineTo(neckR * 1.05, neckY + 0.1);
  };

  const mesh = (geo, y = 0) => { geo.translate(0, y, 0); return geo; };
  const ring = (r, y, tube = 0.013) => mesh(new THREE.TorusGeometry(r, tube, 10, SEG).rotateX(Math.PI / 2), y);
  const ball = (r, y) => mesh(new THREE.SphereGeometry(r, 24, 16), y);

  const rookTop = () => {
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const span = Math.PI / 4.6;
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.235, a, a + span, false);
      s.absarc(0, 0, 0.15, a + span, a, true);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.11, bevelEnabled: false, curveSegments: 8 });
      parts.push(g.rotateX(-Math.PI / 2).translate(0, 0.8, 0));
    }
    return parts;
  };

  const horse = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.2, 0.2);
    s.bezierCurveTo(-0.33, 0.5, -0.33, 0.86, -0.1, 0.99);
    s.lineTo(-0.055, 1.12);
    s.lineTo(0.02, 1.0);
    s.bezierCurveTo(0.12, 0.96, 0.2, 0.86, 0.33, 0.7);
    s.bezierCurveTo(0.38, 0.63, 0.34, 0.54, 0.26, 0.54);
    s.bezierCurveTo(0.19, 0.55, 0.14, 0.62, 0.05, 0.63);
    s.bezierCurveTo(0.04, 0.5, 0.2, 0.42, 0.2, 0.2);
    s.closePath();
    let g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.06, bevelOffset: -0.025, bevelThickness: 0.11, bevelSegments: 10, curveSegments: 24 });
    g.translate(0, 0, -0.025);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 0.001);
    /* Slimmer towards the muzzle and ears so it reads as a head, not a slab. */
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const k = 1.15 - Math.max(0, x) * 1.3 - Math.max(0, y - 0.75) * 0.9;
      pos.setZ(i, pos.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  };

  const base = (r) => lathe((p) => {
    p.lineTo(r, 0);
    p.quadraticCurveTo(r + 0.012, 0.045, r, 0.09);
    p.lineTo(r * 0.88, 0.12);
    p.quadraticCurveTo(r * 0.94, 0.17, r * 0.76, 0.21);
    p.lineTo(0.0001, 0.23);
  });

  const GEO = {
    p: {
      body: [lathe((p) => { stem(p, 0.27, 0.46, 0.09, 0.165); p.absarc(0, 0.68, 0.155, -1.1, Math.PI / 2, false); })],
      brass: [ring(0.262, 0.105), ring(0.166, 0.511, 0.01)],
    },
    r: {
      body: [lathe((p) => {
        stem(p, 0.32, 0.6, 0.165, 0.215);
        p.lineTo(0.18, 0.7); p.lineTo(0.235, 0.74); p.lineTo(0.235, 0.81); p.lineTo(0.15, 0.81); p.lineTo(0.14, 0.78); p.lineTo(0.0001, 0.78);
      }), ...rookTop()],
      brass: [ring(0.31, 0.105), ring(0.216, 0.651, 0.01)],
    },
    n: { body: [base(0.32), horse()], brass: [ring(0.31, 0.105)] },
    b: {
      body: [lathe((p) => {
        stem(p, 0.31, 0.68, 0.095, 0.19);
        p.bezierCurveTo(0.21, 0.84, 0.17, 1.0, 0.035, 1.12); p.lineTo(0.0001, 1.13);
      })],
      brass: [ring(0.3, 0.105), ring(0.191, 0.731, 0.01), ball(0.045, 1.15)],
    },
    q: {
      body: [lathe((p) => {
        stem(p, 0.35, 0.86, 0.105, 0.21);
        p.bezierCurveTo(0.12, 1.1, 0.17, 1.2, 0.235, 1.29); p.lineTo(0.2, 1.3); p.quadraticCurveTo(0.12, 1.36, 0.0001, 1.38);
      })],
      brass: [ring(0.338, 0.105), ring(0.211, 0.911, 0.011), ball(0.055, 1.42),
        ...Array.from({ length: 9 }, (_, i) => {
          const a = (i / 9) * Math.PI * 2;
          return new THREE.SphereGeometry(0.032, 14, 10).translate(Math.cos(a) * 0.222, 1.31, Math.sin(a) * 0.222);
        })],
    },
    k: {
      body: [lathe((p) => {
        stem(p, 0.36, 0.95, 0.115, 0.22);
        p.bezierCurveTo(0.13, 1.16, 0.17, 1.26, 0.215, 1.36); p.lineTo(0.2, 1.39); p.quadraticCurveTo(0.12, 1.46, 0.0001, 1.48);
      })],
      brass: [ring(0.348, 0.105), ring(0.221, 1.001, 0.011), ring(0.207, 1.375, 0.012),
        new THREE.BoxGeometry(0.05, 0.22, 0.05).translate(0, 1.58, 0),
        new THREE.BoxGeometry(0.16, 0.05, 0.05).translate(0, 1.6, 0)],
    },
  };

  return {
    make(type, color) {
      const g = new THREE.Group();
      const add = (geo, mat) => {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      };
      GEO[type].body.forEach((geo) => add(geo, body[color]));
      GEO[type].brass.forEach((geo) => add(geo, brass));
      /* Turned a little so the player can see the horse's profile. */
      if (type === 'n') g.rotation.y = color === 'w' ? Math.PI * 0.1 : -Math.PI * 0.9;
      g.userData = { type, color };
      return g;
    },
    dispose() {
      Object.values(GEO).forEach((s) => [...s.body, ...s.brass].forEach((geo) => geo.dispose()));
      [brass, body.w, body.b].forEach((m) => m.dispose());
    },
  };
}
