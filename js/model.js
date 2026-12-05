/* Sagrada Família — procedural geometry.
 *
 * Units are metres. Building coordinates: the crossing is at the origin,
 * the apse points to -Z, the Glory façade to +Z, the Nativity façade to +X
 * and the Passion façade to -X. Heights and plan dimensions follow the real
 * building; the detail is deliberately stylised.
 *
 * SF.buildParts() returns one entry per id in SF.schedule:
 *   { geometries: Map(materialKey -> BufferGeometry), tower?: {x, z, r(y)} }
 */
(function () {
  const SF = window.SF;
  const V3 = THREE.Vector3;

  SF.palette = {
    stoneOld: { color: 0x9d8a6e },
    stoneOldDk: { color: 0x75654f },
    stoneMid: { color: 0xb5a184 },
    stoneMidDk: { color: 0x8f7d64 },
    stoneNew: { color: 0xd6c8ab },
    stoneNewDk: { color: 0xb0a187 },
    stonePale: { color: 0xe9e1cf },
    stonePaleDk: { color: 0xcbc1ac },
    stoneWhite: { color: 0xf4efe3, rough: 0.7 },
    roof: { color: 0xb9ab92 },
    dark: { color: 0x2c251e },
    iron: { color: 0x4a443d, rough: 0.6 },
    brick: { color: 0xb07a55 },
    roofTile: { color: 0x9c4f37 },
    cypress: { color: 0x3f7a4a },
    mosaicRed: { color: 0xc8402f, rough: 0.45 },
    mosaicGold: { color: 0xe6b93c, rough: 0.4 },
    mosaicWhite: { color: 0xf5f1e6, rough: 0.45 },
    maryBlue: { color: 0xbcd6ee, rough: 0.4 },
    glassPane: { color: 0x5f7f9c, rough: 0.25 },
    glassCool: { color: 0x2f7fc4, emissive: 0x1b5c9a, rough: 0.3 },
    glassGreen: { color: 0x3fa37a, emissive: 0x1f7a55, rough: 0.3 },
    glassWarm: { color: 0xe08a2c, emissive: 0xa85a10, rough: 0.3 },
    glassRed: { color: 0xcf4a2e, emissive: 0x96280f, rough: 0.3 },
    glassGold: { color: 0xe9c54a, emissive: 0xa8841a, rough: 0.3 },
    star: { color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 1.4, rough: 0.2 },
    cross: { color: 0xffffff, emissive: 0xcfd8e2, emissiveIntensity: 0.55, rough: 0.25 },
  };

  function mulberry32(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function TRS(x, y, z, ry = 0, rx = 0, rz = 0) {
    return new THREE.Matrix4().compose(
      new V3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new V3(1, 1, 1)
    );
  }

  function prismGeo(w, h, d) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return g;
  }

  // Raised vertical ribs that follow a tower's profile; rAt takes an absolute height.
  function ribsGeo(rAt, y0, y1, n, count, halfW, proud) {
    const P = [];
    const pt = (y, a, r) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let k = 0; k < count; k++) {
      const phi = (k / count) * Math.PI * 2;
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const y = y0 + ((y1 - y0) * i) / n;
        const r = rAt(y);
        const cur = [
          pt(y, phi - halfW, r - 0.15),
          pt(y, phi - halfW, r + proud),
          pt(y, phi + halfW, r + proud),
          pt(y, phi + halfW, r - 0.15),
        ];
        if (prev) for (let j = 0; j < 3; j++) quad(prev[j], prev[j + 1], cur[j + 1], cur[j]);
        prev = cur;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return g;
  }

  function mergeGeometries(list) {
    let count = 0;
    for (const g of list) count += g.attributes.position.count;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o);
      nor.set(g.attributes.normal.array, o);
      o += g.attributes.position.count * 3;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
  }

  /* Collects primitives per material key and merges them into one geometry each. */
  class Builder {
    constructor() {
      this.buckets = new Map();
      this.base = new THREE.Matrix4();
    }
    setBase(m) {
      this.base.copy(m);
    }
    add(geo, key, m) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      // shapes with only a few sides are meant to be faceted; the rest shade smoothly
      const p = geo.parameters || {};
      const sides = p.radialSegments !== undefined ? p.radialSegments : p.widthSegments !== undefined ? p.widthSegments : p.segments;
      if (sides !== undefined && sides < 8) g.computeVertexNormals();
      const mm = this.base.clone();
      if (m) mm.multiply(m);
      g.applyMatrix4(mm);
      if (!this.buckets.has(key)) this.buckets.set(key, []);
      this.buckets.get(key).push(g);
    }
    // y is always the base of the primitive, not its centre
    box(key, w, h, d, x, y, z, ry = 0) {
      this.add(new THREE.BoxGeometry(w, h, d), key, TRS(x, y + h / 2, z, ry));
    }
    cyl(key, rTop, rBottom, h, x, y, z, seg = 10) {
      this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), key, TRS(x, y + h / 2, z));
    }
    cone(key, r, h, x, y, z, seg = 8, ry = 0) {
      this.add(new THREE.CylinderGeometry(0, r, h, seg), key, TRS(x, y + h / 2, z, ry));
    }
    sphere(key, r, x, y, z, ws = 10, hs = 8) {
      this.add(new THREE.SphereGeometry(r, ws, hs), key, TRS(x, y, z));
    }
    prism(key, w, h, d, x, y, z, ry = 0) {
      this.add(prismGeo(w, h, d), key, TRS(x, y, z, ry));
    }
    lathe(key, pts, x, y, z, seg = 12) {
      const v = pts.map((p) => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : p));
      this.add(new THREE.LatheGeometry(v, seg), key, TRS(x, y, z));
    }
    // a disc standing upright, facing along local +Z after the ry turn
    disc(key, r, x, y, z, ry = 0, seg = 10) {
      this.add(new THREE.CylinderGeometry(r, r, 0.3, seg), key, TRS(x, y, z, ry, Math.PI / 2));
    }
    merged() {
      const out = new Map();
      for (const [key, list] of this.buckets) out.set(key, mergeGeometries(list));
      return out;
    }
  }

  /* ---------- reusable details ---------- */

  // Twin lancets under a small rose, in a pale stone frame. ry turns local +Z to face outward.
  function gothicWindow(b, glass, x, y, z, ry, W, H, frame = 'stonePale') {
    const at = (lx, lz) => [x + Math.cos(ry) * lx + Math.sin(ry) * lz, z - Math.sin(ry) * lx + Math.cos(ry) * lz];
    const lw = W * 0.36;
    const [fx, fz] = at(0, 0);
    b.box(frame, W + 0.9, H + 0.6, 0.3, fx, y - 0.3, fz, ry);
    for (const s of [-1, 1]) {
      const [px, pz] = at(s * W * 0.26, 0.15);
      b.box(glass, lw, H * 0.6, 0.3, px, y, pz, ry);
      b.prism(glass, lw, lw * 1.1, 0.3, px, y + H * 0.6, pz, ry);
    }
    const [cx, cz] = at(0, 0.15);
    b.disc(glass, W * 0.22, cx, y + H * 0.86, cz, ry);
  }

  function pinnacle(b, key, x, y, z, w, shaft, spire, ry = 0) {
    b.box(key, w, shaft, w, x, y, z, ry);
    b.cone(key, w * 0.78, spire, x, y + shaft, z, 4, ry + Math.PI / 4);
    b.sphere(key, w * 0.3, x, y + shaft + spire, z, 6, 4);
  }

  // a standing figure, as abstract as the scale allows
  function figure(b, key, x, y, z, h) {
    b.box(key, h * 0.3, h * 0.74, h * 0.22, x, y, z);
    b.sphere(key, h * 0.13, x, y + h * 0.87, z, 6, 4);
  }
  // a sculpture group on its ledge, under a small canopy
  function figureGroup(b, key, ledge, x, y, z, n, h) {
    const w = n * h * 0.42 + 0.7;
    b.box(ledge, w, 0.35, 1.3, x, y - 0.35, z);
    b.prism(ledge, w + 0.4, 0.9, 1.1, x, y + h * 1.12, z);
    for (let i = 0; i < n; i++) figure(b, key, x + (i - (n - 1) / 2) * h * 0.42, y, z + 0.1, h * (0.86 + 0.07 * ((i * 7) % 3)));
  }
  // a tapered strut between two points
  const UP = new V3(0, 1, 0);
  function strut(b, key, from, to, r0, r1, seg = 6) {
    const d = new V3().subVectors(to, from);
    const len = d.length();
    const m = new THREE.Matrix4().compose(
      new V3().addVectors(from, to).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
      new V3(1, 1, 1)
    );
    b.add(new THREE.CylinderGeometry(r1, r0, len, seg), key, m);
  }

  /* ---------- towers ---------- */

  // The twelve bell towers: plain base, louvred parabolic shaft between twelve
  // stone ribs, Venetian-glass pinnacle. Returns the radius at a given height.
  function bellTower(b, x, z, H, R, stone) {
    const Hs = H * 0.83;
    const rAt = (y) => {
      const t = y / Hs;
      if (t <= 0.25) return R;
      const s = Math.min(1, (t - 0.25) / 0.75);
      return R * (1 - 0.68 * Math.pow(s, 1.7));
    };
    const yBase = Hs * 0.25;
    b.lathe(stone, [[R, 0], [R, yBase]], x, 0, z, 12);
    b.lathe(stone, [[R + 0.2, 0], [R + 0.75, 0.5], [R + 0.75, 1.3], [R + 0.2, 1.6]], x, yBase - 0.8, z, 12);

    // louvres: a rippled core in a darker tone, read as shadowed openings
    const pts = [];
    const n = Math.round((Hs - yBase) / 1.2);
    for (let i = 0; i <= n; i++) {
      const y = yBase + ((Hs - yBase) * i) / n;
      const edge = i === 0 || i === n;
      pts.push([rAt(y) + (edge ? 0 : i % 2 ? 0.2 : -0.14), y]);
    }
    b.lathe(stone + 'Dk', pts, x, 0, z, 12);
    b.add(ribsGeo(rAt, yBase, Hs, 44, 12, 0.105, 0.5), stone, TRS(x, 0, z));

    // balconies
    for (const t of [0.5, 0.72]) {
      const y = Hs * t;
      const r = rAt(y) + 0.45;
      b.lathe(stone, [[r, 0], [r + 0.75, 0.35], [r + 0.75, 1.5], [r + 0.4, 1.5]], x, y, z, 12);
    }

    const rN = rAt(Hs);
    const ph = H - Hs;
    b.lathe('mosaicWhite', [[rN + 0.5, 0], [rN * 1.6, ph * 0.1], [rN * 1.05, ph * 0.2]], x, Hs, z, 10);
    for (let k = 0; k < 4; k++) {
      const r = rN * (1 - 0.07 * k);
      b.cyl(k % 2 ? 'mosaicRed' : 'mosaicGold', r * 0.93, r, ph * 0.1, x, Hs + ph * (0.2 + 0.1 * k), z, 10);
    }
    b.lathe(
      'mosaicWhite',
      [[rN * 0.72, ph * 0.6], [rN * 1.7, ph * 0.7], [rN * 1.95, ph * 0.77], [rN * 1.2, ph * 0.86], [rN * 0.3, ph * 0.92]],
      x, Hs, z, 8
    );
    b.lathe('mosaicRed', [[rN * 1.95, 0], [rN * 2.15, 0.25], [rN * 1.95, 0.5]], x, Hs + ph * 0.77 - 0.25, z, 8);
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4 + Math.PI / 8;
      const big = a % 2 === 0;
      b.sphere(
        big ? 'mosaicGold' : 'mosaicWhite', rN * (big ? 0.5 : 0.3),
        x + Math.cos(ang) * rN * 1.95, Hs + ph * (big ? 0.77 : 0.72), z + Math.sin(ang) * rN * 1.95, 8, 6
      );
    }
    b.box('mosaicGold', rN * 0.5, ph * 0.1, rN * 0.5, x, Hs + ph * 0.9, z);
    b.box('mosaicRed', rN * 1.7, rN * 0.45, rN * 0.45, x, Hs + ph * 0.94, z);
    b.box('mosaicRed', rN * 0.45, rN * 0.45, rN * 1.7, x, Hs + ph * 0.94, z);

    return (y) => (y < Hs ? rAt(y) : rN * 2);
  }

  // Shaft shared by the six central towers: pale panels between twelve white
  // ribs, pierced by bands of small windows. Returns { rAt, rT }.
  function centralShaft(b, x, z, y0, Hs, R) {
    const span = Hs - y0;
    const rAt = (y) => {
      const s = Math.min(1, Math.max(0, (y - y0) / span));
      return R * (1 - 0.76 * Math.pow(s, 1.8));
    };
    const pts = [];
    const n = Math.round(span / 1.5);
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      let r = rAt(y0 + span * s);
      if (s > 0.04 && s < 0.97) r += i % 2 ? 0.14 : -0.06;
      pts.push([r, span * s]);
    }
    b.lathe('stonePale', pts, x, y0, z, 12);
    b.add(ribsGeo(rAt, y0, Hs, 48, 12, 0.085, 0.42), 'stoneWhite', TRS(x, 0, z));

    const cosFace = Math.cos(Math.PI / 12);
    for (let y = y0 + 5; y < Hs - 4; y += 5.8) {
      const r = rAt(y);
      if (r < 2.4) break;
      for (let k = 0; k < 12; k++) {
        const phi = ((k + 0.5) / 12) * Math.PI * 2;
        const rf = r * cosFace + 0.18;
        b.box('glassPane', r * 0.15, 1.5, 0.3, x + Math.sin(phi) * rf, y, z + Math.cos(phi) * rf, phi);
        b.prism('glassPane', r * 0.15, r * 0.2, 0.3, x + Math.sin(phi) * rf, y + 1.5, z + Math.cos(phi) * rf, phi);
      }
    }
    const rT = rAt(Hs);
    b.lathe('stoneWhite', [[rT + 0.3, 0], [rT + 0.9, 0.5], [rT + 0.9, 1.2], [rT + 0.3, 1.5]], x, Hs - 1.5, z, 12);
    return { rAt, rT };
  }

  function evangelistTower(b, x, z) {
    const y0 = 56, Hs = 121, top = 135;
    const { rAt, rT } = centralShaft(b, x, z, y0, Hs, 6);
    const th = top - Hs;
    b.lathe('mosaicWhite', [[rT, 0], [rT * 1.5, th * 0.2], [rT * 1.15, th * 0.45], [rT * 0.5, th * 0.66]], x, Hs, z, 8);
    b.lathe('mosaicGold', [[rT * 1.5, 0], [rT * 1.7, 0.3], [rT * 1.5, 0.6]], x, Hs + th * 0.2 - 0.3, z, 8);
    b.sphere('mosaicGold', th * 0.13, x, Hs + th * 0.76, z);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(th * 0.45, th * 0.16, 0.4), 'mosaicWhite', TRS(x + s * th * 0.26, Hs + th * 0.84, z, 0, 0, s * 0.5));
    }
    b.cone('mosaicGold', 0.5, th * 0.16, x, Hs + th * 0.84, z, 6);
    return (y) => (y < Hs ? rAt(y) : rT * 2.2);
  }

  function icosahedronDirections() {
    const p = (1 + Math.sqrt(5)) / 2;
    const out = [];
    for (const a of [-1, 1])
      for (const c of [-p, p]) {
        out.push(new V3(0, a, c).normalize(), new V3(a, c, 0).normalize(), new V3(c, 0, a).normalize());
      }
    return out;
  }

  function maryTower(b, x, z) {
    const y0 = 60, Hs = 120, top = 138;
    const { rAt, rT } = centralShaft(b, x, z, y0, Hs, 7.6);
    const th = top - Hs;
    b.lathe('mosaicWhite', [[rT, 0], [rT * 2.0, 2.2], [rT * 1.7, 3.6], [rT * 0.9, 4.2]], x, Hs, z, 12);
    // the crown: twelve points around the rim
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      b.cone('maryBlue', 0.45, 1.8, x + Math.sin(a) * rT * 1.85, Hs + 3.2, z + Math.cos(a) * rT * 1.85, 4);
    }
    b.lathe('maryBlue', [[rT * 0.9, 4.2], [rT * 0.5, 8], [rT * 0.42, 10.5], [rT * 0.62, th - 6.3]], x, Hs, z, 10);
    // twelve-pointed star
    const cy = top - 3.75;
    const up = new V3(0, 1, 0);
    const dirs = icosahedronDirections();
    const turn = new THREE.Quaternion().setFromUnitVectors(dirs[0], up); // one ray straight up
    const one = new V3(1, 1, 1);
    b.add(new THREE.IcosahedronGeometry(1.7, 0), 'star', new THREE.Matrix4().compose(new V3(x, cy, z), turn, one));
    for (const d of dirs) {
      const dir = d.clone().applyQuaternion(turn);
      const m = new THREE.Matrix4().compose(
        new V3(x, cy, z).addScaledVector(dir, 2.5),
        new THREE.Quaternion().setFromUnitVectors(up, dir),
        one
      );
      b.add(new THREE.CylinderGeometry(0, 0.85, 2.5, 5), 'star', m);
    }
    return (y) => (y < Hs ? rAt(y) : rT * 2.2);
  }

  function jesusTower(b, x, z) {
    const y0 = 60, Hs = 142.5, crossBase = 155.5, top = 172.5;
    const { rAt, rT } = centralShaft(b, x, z, y0, Hs, 10.5);
    b.lathe('mosaicWhite', [[rT, 0], [rT * 1.35, 2], [rT * 1.1, 5], [rT * 0.8, 9], [rT * 0.62, crossBase - Hs]], x, Hs, z, 12);
    b.lathe('mosaicGold', [[rT * 1.35, 0], [rT * 1.5, 0.3], [rT * 1.35, 0.6]], x, Hs + 1.7, z, 12);
    // four-armed cross, 17 m tall
    b.box('cross', 3.2, top - crossBase, 3.2, x, crossBase, z);
    b.box('cross', 13.5, 3.2, 3.2, x, crossBase + 8.6, z);
    b.box('cross', 13.5, 3.2, 3.2, x, crossBase + 8.6, z, Math.PI / 2);
    return (y) => (y < Hs ? rAt(y) : y < crossBase ? rT * 1.4 : 7);
  }

  /* ---------- the parts ---------- */

  SF.buildParts = function () {
    const parts = {};
    const def = (id, fn) => {
      const b = new Builder();
      const info = fn(b) || {};
      parts[id] = Object.assign({ geometries: b.merged() }, info);
    };

    const APSE = { x: 0, z: -18 }; // centre of the apse semicircle
    const NAT = TRS(30, 0, 0, Math.PI / 2); // façade frames: local +Z faces outward
    const PAS = TRS(-30, 0, 0, -Math.PI / 2);
    const GLO = TRS(0, 0, 60, 0);
    const chapelAngle = (i) => Math.PI / 2 + ((i + 0.5) * Math.PI) / 7;
    const onApse = (ang, r) => [APSE.x + Math.sin(ang) * r, APSE.z + Math.cos(ang) * r];

    /* 1882–1889: the crypt, a half-drum under the future apse */
    def('crypt', (b) => {
      b.add(new THREE.CylinderGeometry(21, 22, 8, 28, 1, false, Math.PI / 2, Math.PI), 'stoneOld', TRS(APSE.x, 4, APSE.z));
      b.add(new THREE.CylinderGeometry(22.6, 22.6, 1.2, 28, 1, false, Math.PI / 2, Math.PI), 'stoneOldDk', TRS(APSE.x, 0.6, APSE.z));
      b.box('stoneOld', 43, 8, 3.2, 0, 0, APSE.z + 1.5);
      for (let i = 0; i < 7; i++) {
        const [x, z] = onApse(chapelAngle(i), 21.6);
        b.box('dark', 2.4, 3, 0.5, x, 3.4, z, chapelAngle(i));
        b.prism('dark', 2.4, 1.6, 0.5, x, 6.4, z, chapelAngle(i));
      }
    });

    def('workshop', (b) => {
      b.box('brick', 14, 5, 8, -42, 0, -40);
      b.prism('roofTile', 14.8, 3, 8.6, -42, 5, -40, Math.PI / 2);
      for (const x of [-46, -42, -38]) b.box('dark', 1.6, 2.2, 0.3, x, 1.6, -35.9);
    });

    /* 1889–1894: apse wall with seven radiating chapels and pinnacles */
    def('apse', (b) => {
      b.add(new THREE.CylinderGeometry(19.5, 19.5, 26, 28, 1, true, Math.PI / 2, Math.PI), 'stoneOld', TRS(APSE.x, 8 + 13, APSE.z));
      for (const s of [-1, 1]) {
        b.box('stoneOld', 2, 26, 3.4, s * 19.5, 8, APSE.z + 1.6);
        // the two spiral-stair turrets that flank the apse
        const tx = s * 22, tz = APSE.z + 3.4;
        b.cyl('stoneOld', 2.3, 2.5, 36, tx, 8, tz, 8);
        b.cyl('stoneOldDk', 2.8, 2.8, 0.7, tx, 43.6, tz, 8);
        b.cone('stoneOld', 2.6, 10, tx, 44, tz, 8);
        b.sphere('stoneOld', 0.6, tx, 54.3, tz, 6, 4);
        for (let k = 0; k < 7; k++) {
          const a = s * (0.6 + k * 0.9);
          b.box('dark', 0.7, 2, 0.3, tx + Math.sin(a) * 2.42, 11 + k * 4.4, tz + Math.cos(a) * 2.42, a);
        }
      }
      const glass = ['glassCool', 'glassGreen', 'glassGold'];
      for (let i = 0; i < 7; i++) {
        const ang = chapelAngle(i);
        const [x, z] = onApse(ang, 19);
        b.cyl('stoneOld', 5.4, 5.4, 24, x, 8, z, 8);
        b.cyl('stoneOldDk', 5.75, 5.75, 0.8, x, 31.4, z, 8);
        b.cone('stoneOld', 5.6, 8, x, 32, z, 8);
        b.cone('stoneOld', 0.7, 5, x, 39, z, 6);
        b.sphere('stoneOld', 0.55, x, 44.2, z, 6, 4);
        const [gx, gz] = onApse(ang, 24.1);
        gothicWindow(b, glass[i % 3], gx, 12, gz, ang, 3.4, 13, 'stoneMid');
        const [ux, uz] = onApse(ang, 24.15);
        b.disc('dark', 0.9, ux, 28.6, uz, ang, 8);
      }
      for (let i = 0; i <= 7; i++) {
        const ang = Math.PI / 2 + (i * Math.PI) / 7;
        const [x, z] = onApse(ang, 22.6);
        b.box('stoneOld', 1.8, 30, 1.8, x, 8, z, ang);
        b.box('stoneOldDk', 2.3, 0.7, 2.3, x, 30, z, ang);
        b.cone('stoneOld', 1.3, 10, x, 38, z, 6);
        b.sphere('stoneOld', 0.5, x, 48.2, z, 6, 4);
        for (const s of [-1, 1]) {
          const [px, pz] = onApse(ang + s * 0.055, 22.9);
          b.cone('stoneOld', 0.5, 4, px, 38, pz, 5);
        }
      }
    });

    /* 1894–1930: Nativity façade and its four bell towers */
    def('natFacade', (b) => {
      b.setBase(NAT);
      const rnd = mulberry32(1894);
      b.box('stoneOld', 46, 36, 3, 0, 0, 1.5);
      b.box('stoneOld', 34, 12, 2.4, 0, 36, 1.5);
      for (let x = -12; x <= 12; x += 4.8) {
        b.box('dark', 1.3, 4.4, 0.3, x, 39, 2.75);
        b.prism('dark', 1.3, 1.3, 0.3, x, 43.4, 2.75);
      }

      // a gabled porch, encrusted with sculpture and dripping stone
      const portal = (x, w, h, d, gable, doorW, doorH) => {
        const zc = 3 + d / 2, zf = 3 + d;
        b.box('stoneOld', w, h, d, x, 0, zc);
        b.prism('stoneOld', w + 0.6, gable, d, x, h, zc);
        b.box('stoneOldDk', doorW + 1.8, doorH + 1.2, 0.3, x, 0, zf);
        b.prism('stoneOldDk', doorW + 1.8, (doorW + 1.8) * 0.8, 0.3, x, doorH + 1.2, zf);
        b.box('dark', doorW, doorH, 0.5, x, 0, zf + 0.05);
        b.prism('dark', doorW, doorW * 0.8, 0.5, x, doorH, zf + 0.05);
        const n = Math.round(gable / 1.5);
        for (const s of [-1, 1]) {
          for (let i = 1; i < n; i++) {
            const t = i / n;
            const len = 1.1 + rnd() * 1.7;
            b.add(
              new THREE.CylinderGeometry(0.42, 0, len, 5), 'stoneOld',
              TRS(x + s * (w / 2 + 0.2) * (1 - t), h + gable * t - len / 2, zf - 0.35)
            );
          }
        }
        for (let i = 0; i < Math.round(w * 3); i++) {
          const px = x + (rnd() - 0.5) * (w - 1.2);
          const py = doorH + 3 + rnd() * (h + gable * 0.35 - doorH - 4);
          if (Math.abs(px - x) < doorW / 2 + 0.6 && py < doorH + doorW) continue;
          b.sphere(rnd() < 0.3 ? 'stoneOldDk' : 'stoneOld', 0.28 + rnd() * 0.34, px, py, zf - 0.08, 5, 3);
        }
        for (const s of [-1, 1]) b.cone('stoneOld', 0.6, 4, x + s * (w / 2 - 0.3), h, zf - 0.6, 5);
      };
      portal(0, 13, 28, 6, 17, 5, 11); // Charity
      portal(-14.5, 10, 20, 5, 12, 3.6, 8); // Hope
      portal(14.5, 10, 20, 5, 12, 3.6, 8); // Faith

      b.disc('glassCool', 1.9, 0, 25, 9.2);
      b.sphere('mosaicGold', 0.55, 0, 20.4, 9.6, 6, 4); // star of Bethlehem
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.cone('mosaicGold', 0.16, 0.9, Math.sin(a) * 0.85, 19.95 + Math.cos(a) * 0.85, 9.6, 4);
      }
      // the sculpture groups, tier by tier
      const group = (x, y, z, n, h) => figureGroup(b, 'stoneMid', 'stoneOldDk', x, y, z, n, h);
      group(0, 15.8, 9.75, 3, 2.3); // the Holy Family
      group(-4.95, 6.2, 9.75, 3, 2.0); // adoration of the Magi
      group(4.95, 6.2, 9.75, 3, 2.0); // adoration of the shepherds
      group(-3.9, 19.6, 9.75, 2, 1.8); // angel musicians
      group(3.9, 19.6, 9.75, 2, 1.8);
      group(0, 30.5, 9.75, 2, 2.6); // coronation of Mary
      for (const s of [-1, 1]) {
        group(s * 14.5 - 3.1, 4.6, 8.75, 2, 1.9); // flight into Egypt / the Visitation
        group(s * 14.5 + 3.1, 4.6, 8.75, 2, 1.9); // massacre of the innocents / Jesus the carpenter
        group(s * 14.5, 13, 8.75, 3, 2.0); // betrothal of Mary and Joseph / Jesus among the doctors
        group(s * 14.5, 22.2, 8.75, 1, 2.2);
      }
      // the cypress, with its doves
      b.cone('cypress', 2.3, 10, 0, 43, 6, 8);
      b.cone('cypress', 1.7, 4, 0, 50.5, 6, 8);
      b.box('mosaicRed', 0.3, 1.6, 0.3, 0, 54.4, 6);
      b.box('mosaicRed', 1.1, 0.3, 0.3, 0, 55.2, 6);
      [[1.3, 47, 7.4], [-1.2, 48.5, 7.0], [0.3, 50.5, 6.9], [-0.9, 45.5, 7.7], [1.0, 44.2, 7.9]].forEach(([x, y, z]) =>
        b.sphere('mosaicWhite', 0.38, x, y, z, 6, 4)
      );
      // palm-topped columns of Joseph and Mary, and the piers between the portals
      for (const s of [-1, 1]) {
        b.cyl('stoneOld', 0.55, 0.7, 13, s * 6.9, 0, 9.6, 8);
        b.cyl('stoneOld', 1.5, 0.55, 1.8, s * 6.9, 13, 9.6, 8);
        pinnacle(b, 'stoneOld', s * 7.6, 0, 7, 1.5, 30, 6);
        pinnacle(b, 'stoneOld', s * 21.5, 0, 4.5, 1.6, 24, 6);
        b.cone('stoneOld', 0.8, 5, s * 14.5, 31.5, 5.5, 6);
      }
    });

    const facadeTower = (id, base, lx, H, R, stone, extra) =>
      def(id, (b) => {
        b.setBase(base);
        const r = bellTower(b, lx, 1.5, H, R, stone);
        if (extra) extra(b);
        const p = new V3(lx, 0, 1.5).applyMatrix4(base);
        return { tower: { x: p.x, z: p.z, r } };
      });
    // the bridge that links the two inner towers of each façade
    const bridge = (stone) => (b) => {
      b.box(stone, 4.4, 2.6, 2.2, 0, 57, 1.5);
      b.box(stone + 'Dk', 4.4, 0.4, 2.6, 0, 59.6, 1.5);
    };

    facadeTower('natT1', NAT, -16.5, 98.4, 4.8, 'stoneOld');
    facadeTower('natT2', NAT, -5.5, 107, 4.8, 'stoneOld', bridge('stoneOld'));
    facadeTower('natT3', NAT, 5.5, 107, 4.8, 'stoneOld');
    facadeTower('natT4', NAT, 16.5, 98.4, 4.8, 'stoneOld');

    // Cloister wings beside a façade (drawn in the façade's own frame).
    const cloisterWings = (b, stone, portalSide) => {
      for (const s of [-1, 1]) {
        b.box(stone, 14, 10, 6.5, s * 30.5, 0, 3.6);
        b.box(stone + 'Dk', 14.6, 0.6, 7.1, s * 30.5, 10, 3.6);
        for (const dx of [-4.2, 0, 4.2]) {
          const x = s * 30.5 + dx;
          b.prism(stone, 3.6, 3.2, 0.8, x, 10.6, 6.6);
          if (s === portalSide && dx === 0) {
            b.box('dark', 2.2, 5, 0.4, x, 0, 6.9);
            b.prism('dark', 2.2, 1.8, 0.4, x, 5, 6.9);
          } else {
            b.box('glassPane', 1.5, 4.4, 0.3, x, 3, 6.9);
            b.prism('glassPane', 1.5, 1.5, 0.3, x, 7.4, 6.9);
          }
        }
      }
    };
    def('cloisterNat', (b) => {
      b.setBase(NAT);
      cloisterWings(b, 'stoneOld', 1); // the Rosary portal is in the wing towards the apse
    });

    def('schools', (b) => {
      b.box('brick', 22, 4.5, 9, -43, 0, 46);
      b.box('roofTile', 23, 0.5, 10, -43, 4.5, 46);
      for (let i = 0; i < 5; i++) b.prism('roofTile', 4.6, 1.1, 10, -43 - 9.2 + i * 4.6, 5, 46);
      for (let i = 0; i < 6; i++) b.box('dark', 1.4, 2.2, 0.3, -51.5 + i * 3.4, 1.4, 50.6);
    });

    /* 1954–1976: Passion façade and towers; porch 1986–2005; pediment 2018 */
    def('passFacade', (b) => {
      b.setBase(PAS);
      b.box('stoneMid', 46, 36, 3, 0, 0, 1.5);
      b.box('stoneMid', 34, 12, 2.4, 0, 36, 1.5);
      b.box('dark', 6, 12, 0.5, 0, 0, 3.1);
      for (const s of [-1, 1]) b.box('dark', 4, 9, 0.5, s * 13, 0, 3.1);
      for (const x of [-20, -7, 7, 20]) b.box('stoneMid', 2, 34, 2.4, x, 0, 3.6);
      for (let y = 14; y < 34; y += 6.5) b.box('stoneMidDk', 40, 0.5, 0.5, 0, y, 3.2);
      b.disc('glassWarm', 2.2, 0, 41.5, 2.8);
    });

    facadeTower('passT1', PAS, -16.5, 107.5, 4.8, 'stoneMid');
    facadeTower('passT2', PAS, -5.5, 112, 4.8, 'stoneMid', bridge('stoneMid'));
    facadeTower('passT3', PAS, 5.5, 112, 4.8, 'stoneMid');
    facadeTower('passT4', PAS, 16.5, 107.5, 4.8, 'stoneMid');

    def('passPorch', (b) => {
      b.setBase(PAS);
      const rnd = mulberry32(1986);
      b.add(new THREE.BoxGeometry(42, 1.6, 14), 'stoneMid', TRS(0, 26.2, 9.5, 0, 0.2, 0));
      // six leaning columns, like bones or sequoia trunks
      for (const x of [-17.5, -10.5, -3.5, 3.5, 10.5, 17.5]) {
        b.add(new THREE.CylinderGeometry(0.65, 1.15, 26.03, 8), 'stonePale', TRS(x, 12.3, 12.75, 0, -0.3326, 0));
        b.cyl('stonePale', 1.2, 1.7, 1.4, x, 0, 17, 8);
      }
      // Subirachs's angular sculpture groups, in three tiers
      for (let tier = 0; tier < 3; tier++) {
        for (let i = 0; i < 6; i++) {
          const x = -15.5 + i * 6.2 + (rnd() - 0.5) * 1.6;
          if (tier === 0 && Math.abs(x) < 4) continue;
          const n = 2 + Math.floor(rnd() * 3);
          for (let k = 0; k < n; k++) {
            const w = 0.8 + rnd() * 0.5, h = 2.4 + rnd() * 1.2;
            b.box('stonePale', w, h, 0.9, x + (k - (n - 1) / 2) * 1.15, 1.2 + tier * 7.4, 3.9, (rnd() - 0.5) * 0.5);
          }
          b.box('stoneMidDk', 4.6, 0.5, 1.6, x, 0.7 + tier * 7.4, 3.9);
        }
      }
      // the crucifixion, hung from an iron beam
      b.box('iron', 0.5, 5.4, 0.5, 0, 16.4, 5.4);
      b.box('iron', 3.6, 0.5, 0.5, 0, 20, 5.4);
      b.box('stonePale', 0.7, 3.2, 0.6, 0, 17.2, 5.9);
    });

    def('passPediment', (b) => {
      b.setBase(PAS);
      b.box('stonePale', 39, 1, 2.2, 0, 36, 4);
      for (let i = 0; i < 18; i++) {
        const x = -17 + 2 * i;
        const top = 40.5 + 7.5 * (1 - Math.abs(x) / 19);
        b.cyl('stonePale', 0.4, 0.5, top - 37, x, 37, 4, 6);
      }
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(20.8, 1, 2.2), 'stonePale', TRS(s * 9.6, 45, 4, 0, 0, -s * 0.376));
      }
      b.box('stonePale', 0.7, 4.5, 0.7, 0, 48.6, 4);
      b.box('stonePale', 2.6, 0.7, 0.7, 0, 51.2, 4);
      b.sphere('mosaicGold', 0.9, 0, 61, 1.5, 8, 6); // the risen Christ, on the bridge between the towers
      b.box('mosaicGold', 0.6, 1.6, 0.6, 0, 59.6, 1.5);
    });

    def('cloisterPas', (b) => {
      b.setBase(PAS);
      cloisterWings(b, 'stoneMid', 0);
    });

    /* 1978–2000: the nave */
    const BAYS = 6, BAY = 7.5, NAVE_Z0 = 15.2;
    const bayZ = (k) => NAVE_Z0 + BAY * (k + 0.5);
    const fruit = ['mosaicRed', 'mosaicGold', 'cypress'];

    def('naveAisles', (b) => {
      b.box('stoneMid', 46, 1.6, 45.6, 0, 0, NAVE_Z0 + 22.4);
      b.box('stoneNew', 45, 30, 44.8, 0, 0, NAVE_Z0 + 22.4);
      for (const x of [-15, -7.5, 7.5, 15])
        for (let k = 0; k < BAYS; k++) {
          const z = bayZ(k);
          b.cyl('stoneNew', 0.8, 1, 20.5, x, 0, z, 8);
          b.cyl('stonePale', 1.4, 0.8, 1.8, x, 20.5, z, 8); // the knot where each column branches
          for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            strut(b, 'stoneNew', new V3(x, 22, z), new V3(x + dx * 2.9, 30, z + dz * 2.9), 0.5, 0.3);
          }
        }
      for (const s of [-1, 1]) {
        const glass = s > 0 ? ['glassCool', 'glassGreen'] : ['glassWarm', 'glassRed'];
        for (let k = 0; k < BAYS; k++) {
          const z = bayZ(k);
          gothicWindow(b, glass[k % 2], s * 22.55, 12.5, z, (s * Math.PI) / 2, 4.6, 14.5);
          b.prism('stoneNew', 6.6, 8, 1.2, s * 22.2, 30, z, Math.PI / 2);
          b.disc('glassGold', 0.85, s * 22.85, 32.4, z, (s * Math.PI) / 2, 8);
          // baskets of fruit on the gables
          b.cyl('stonePale', 0.9, 0.5, 1, s * 22.2, 38, z, 6);
          b.sphere(fruit[k % 3], 0.95, s * 22.2, 39.5, z, 8, 6);
          b.sphere(fruit[(k + 1) % 3], 0.5, s * 22.2, 39.3, z + 0.9, 6, 4);
          b.sphere(fruit[(k + 2) % 3], 0.5, s * 22.2, 39.3, z - 0.9, 6, 4);
          b.cone('roof', 4.4, 4.5, s * 15.3, 30, z, 4, Math.PI / 4);
        }
        for (let k = 0; k <= BAYS; k++) pinnacle(b, 'stoneNew', s * 23, 0, NAVE_Z0 + BAY * k, 1.6, 34, 6);
      }
    });

    // the low cloister that runs along both sides of the nave
    def('cloisterNave', (b) => {
      for (const s of [-1, 1]) {
        b.box('stoneMid', 6.4, 10, 40, s * 26.2, 0, 39);
        b.box('stoneMidDk', 7, 0.6, 40.6, s * 26.2, 10, 39);
        for (let k = 0; k < 8; k++) {
          const z = 21.5 + k * 5;
          b.prism('stoneMid', 3.6, 3, 0.8, s * 29.2, 10.6, z, Math.PI / 2);
          b.box('glassPane', 0.3, 4.4, 1.5, s * 29.5, 3, z);
          b.prism('glassPane', 1.5, 1.5, 0.3, s * 29.5, 7.4, z, Math.PI / 2);
        }
      }
    });

    def('naveVault', (b) => {
      b.box('stoneNew', 17, 18.2, 44.8, 0, 29.8, NAVE_Z0 + 22.4);
      b.prism('roof', 18, 8, 44.8, 0, 48, NAVE_Z0 + 22.4);
      for (let k = 0; k < BAYS; k++) {
        const z = bayZ(k);
        for (const s of [-1, 1]) {
          gothicWindow(b, s > 0 ? 'glassCool' : 'glassWarm', s * 8.55, 34, z, (s * Math.PI) / 2, 3.8, 11);
          b.prism('stoneNew', 5.4, 5, 1, s * 8.3, 48, z, Math.PI / 2);
          b.sphere(fruit[(k + 1) % 3], 0.7, s * 8.3, 53.5, z, 8, 6);
        }
        b.cone('stonePale', 3.6, 11, 0, 53, z, 4, Math.PI / 4);
        b.sphere('mosaicGold', 0.7, 0, 64.3, z, 8, 6);
      }
      for (let k = 0; k <= BAYS; k++)
        for (const s of [-1, 1]) pinnacle(b, 'stoneNew', s * 8.6, 44, NAVE_Z0 + BAY * k, 1.1, 5, 4);
    });

    /* 1995–2010: transepts, crossing, apse vault */
    def('transept', (b) => {
      b.box('stoneNew', 60, 30, 30.4, 0, 0, 0);
      b.box('stoneNew', 60, 18.2, 18, 0, 29.8, 0);
      b.prism('roof', 19, 8, 60, 0, 48, 0, Math.PI / 2);
      for (const sx of [-1, 1])
        for (const xx of [20, 26.5]) {
          b.cone('stonePale', 3.2, 9, sx * xx, 53, 0, 4, Math.PI / 4);
          b.sphere('mosaicGold', 0.6, sx * xx, 62.3, 0, 8, 6);
        }
      b.box('stoneNew', 31, 60, 31, 0, 0, 0); // crossing block that carries the central towers
      b.box('stoneNewDk', 31.8, 0.9, 31.8, 0, 59.4, 0);
      b.add(new THREE.CylinderGeometry(13, 21.9, 6, 4), 'roof', TRS(0, 63, 0, Math.PI / 4));
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          gothicWindow(b, sx > 0 ? 'glassCool' : 'glassWarm', sx * 26, 12.5, sz * 15.25, sz > 0 ? 0 : Math.PI, 4.2, 14.5);
          gothicWindow(b, sx > 0 ? 'glassGreen' : 'glassRed', sx * 23, 34, sz * 9.05, sz > 0 ? 0 : Math.PI, 3.8, 11);
          pinnacle(b, 'stoneNew', sx * 30, 0, sz * 15.2, 1.6, 34, 6);
          pinnacle(b, 'stoneNew', sx * 15.5, 60, sz * 15.5, 1.5, 3, 6);
          b.cone('roof', 4.2, 4.5, sx * 23, 30, sz * 12.4, 4, Math.PI / 4);
          gothicWindow(b, 'glassGold', sx * 15.55, 36, sz * 12.3, (sx * Math.PI) / 2, 3.6, 16);
        }
    });

    def('apseUpper', (b) => {
      b.add(new THREE.CylinderGeometry(13.5, 13.5, 30, 20, 1, true, Math.PI / 2, Math.PI), 'stoneNew', TRS(APSE.x, 34 + 15, APSE.z));
      b.add(new THREE.CylinderGeometry(14, 14, 0.9, 20, 1, false, Math.PI / 2, Math.PI), 'stoneNewDk', TRS(APSE.x, 63.6, APSE.z));
      for (const s of [-1, 1]) b.box('stoneNew', 1.6, 30, 3.4, s * 13.5, 34, APSE.z + 1.6);
      b.add(new THREE.CylinderGeometry(6, 14.5, 10, 14, 1, false, Math.PI / 2, Math.PI), 'roof', TRS(APSE.x, 64 + 5, APSE.z));
      const glass = ['glassGold', 'glassCool', 'glassGreen'];
      for (let i = 0; i < 7; i++) {
        const ang = chapelAngle(i);
        const [x, z] = onApse(ang, 13.45);
        gothicWindow(b, glass[i % 3], x, 39, z, ang, 3.6, 20);
        const [px, pz] = onApse(ang + Math.PI / 14, 13.8);
        b.cone('stoneNew', 1, 8, px, 64, pz, 6);
        b.sphere('mosaicGold', 0.4, px, 72.2, pz, 6, 4);
      }
    });

    /* 2002–today: Glory façade, lower levels */
    def('gloryBase', (b) => {
      b.setBase(GLO);
      b.box('stoneNew', 52, 30, 4, 0, 0, 2);
      b.box('stoneNewDk', 52.6, 0.8, 4.6, 0, 29.6, 2);
      [-18, -12, -6, 0, 6, 12, 18].forEach((x) => {
        const h = x === 0 ? 11 : 8;
        b.box('dark', 3.4, h, 0.5, x, 0, 4.1);
        b.prism('dark', 3.4, 2.6, 0.5, x, h, 4.1);
      });
      for (let x = -21; x <= 21; x += 6) pinnacle(b, 'stoneNew', x, 0, 4.5, 1.4, 30.4, 4);
      for (const s of [-1, 1]) {
        b.cyl('stoneNew', 7, 7, 24, s * 30, 0, -3, 10);
        b.cyl('stoneNewDk', 7.4, 7.4, 0.8, s * 30, 23.4, -3, 10);
        b.cone('roof', 7.4, 8, s * 30, 24, -3, 10);
        b.sphere('mosaicGold', 0.7, s * 30, 32.4, -3, 8, 6);
        for (let k = 0; k < 3; k++) {
          const a = s * (0.5 + k * 0.75);
          b.box('glassPane', 1.6, 9, 0.3, s * 30 + Math.sin(a) * 6.8, 8, -3 + Math.cos(a) * 6.8, a);
        }
      }
    });

    def('sacristy', (b) => {
      const H = 42, R = 9.5;
      const rAt = (y) => R * (1 - Math.pow(Math.min(1, Math.max(0, y) / H), 2.3));
      const pts = [];
      for (let i = 0; i <= 20; i++) pts.push([rAt((H * i) / 20), (H * i) / 20]);
      b.lathe('stoneNew', pts, -44, 0, -44, 12);
      b.add(ribsGeo(rAt, 0, H * 0.96, 30, 12, 0.07, 0.4), 'stonePale', TRS(-44, 0, -44));
      const cosFace = Math.cos(Math.PI / 12);
      for (let y = 6; y < 34; y += 5.5) {
        const r = rAt(y);
        for (let k = 0; k < 12; k++) {
          const phi = ((k + 0.5) / 12) * Math.PI * 2;
          const rf = r * cosFace + 0.15;
          b.prism('glassPane', r * 0.26, 2.6, 0.3, -44 + Math.sin(phi) * rf, y, -44 + Math.cos(phi) * rf, phi);
        }
      }
      b.cyl('stonePale', 0.5, 0.9, 2, -44, 41, -44, 6);
      b.sphere('mosaicGold', 1.1, -44, 43.6, -44, 8, 6);
      return { tower: { x: -44, z: -44, r: rAt } };
    });

    /* 2014–2026: the six central towers */
    def('mary', (b) => ({ tower: { x: APSE.x, z: APSE.z, r: maryTower(b, APSE.x, APSE.z) } }));
    const EV = 10.5;
    [['evLuke', 1, 1], ['evMark', -1, 1], ['evMatthew', 1, -1], ['evJohn', -1, -1]].forEach(([id, sx, sz]) =>
      def(id, (b) => ({ tower: { x: sx * EV, z: sz * EV, r: evangelistTower(b, sx * EV, sz * EV) } }))
    );
    def('jesus', (b) => ({ tower: { x: 0, z: 0, r: jesusTower(b, 0, 0) } }));

    def('assumption', (b) => {
      b.cyl('stonePale', 6, 6, 15, 0, 0, -47.5, 8);
      b.cyl('stonePaleDk', 6.4, 6.4, 0.7, 0, 14.6, -47.5, 8);
      b.cone('maryBlue', 6.4, 11, 0, 15, -47.5, 8);
      b.sphere('mosaicGold', 0.8, 0, 26.6, -47.5, 8, 6);
      for (let k = 0; k < 5; k++) {
        const a = Math.PI + (k - 2) * (Math.PI / 4);
        b.box('glassCool', 1.3, 7, 0.3, Math.sin(a) * 5.6, 4.5, -47.5 + Math.cos(a) * 5.6, a);
      }
    });

    /* Forecast: the rest of the Glory façade */
    def('gloryPorch', (b) => {
      b.setBase(GLO);
      b.box('stoneNew', 44, 14, 3, 0, 30, 1.5);
      for (let x = -21; x <= 21; x += 7) {
        b.cyl('stoneNew', 1.1, 1.4, 34, x, 0, 13, 8);
        b.cyl('stoneNew', 2, 1.1, 2, x, 32, 13, 8);
      }
      b.box('stoneNew', 50, 2, 12, 0, 34, 8.5);
      // the hyperboloid lanterns Gaudí drew above the porch
      for (let x = -24.5; x <= 24.5; x += 3.5) {
        const h = 13 + 17 * (1 - Math.abs(x) / 26);
        b.cone('mosaicWhite', 1.6, h, x, 36, 8.5, 6);
        b.sphere('mosaicGold', 0.35, x, 36 + h, 8.5, 6, 4);
      }
      b.disc('glassGold', 4, 0, 38, 3.2, 0, 14);
      for (let i = 0; i < 6; i++) b.box('stoneNew', 48 - i * 1.2, 0.5, 14 - i * 1.6, 0, i * 0.5, 21 - i * 0.8);
    });

    facadeTower('gloryT1', GLO, -21, 111, 5.3, 'stoneNew');
    facadeTower('gloryT2', GLO, -7.5, 120, 5.3, 'stoneNew');
    facadeTower('gloryT3', GLO, 7.5, 120, 5.3, 'stoneNew');
    facadeTower('gloryT4', GLO, 21, 111, 5.3, 'stoneNew');

    return parts;
  };
})();
