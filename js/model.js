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
    stoneMid: { color: 0xb5a184 },
    stoneNew: { color: 0xd6c8ab },
    stonePale: { color: 0xe9e1cf },
    roof: { color: 0xb9ab92 },
    dark: { color: 0x2c251e },
    brick: { color: 0xb07a55 },
    roofTile: { color: 0x9c4f37 },
    cypress: { color: 0x3f7a4a },
    mosaicRed: { color: 0xc8402f, rough: 0.45 },
    mosaicGold: { color: 0xe6b93c, rough: 0.4 },
    mosaicWhite: { color: 0xf5f1e6, rough: 0.45 },
    maryBlue: { color: 0xbcd6ee, rough: 0.4 },
    glassCool: { color: 0x2f7fc4, emissive: 0x1b5c9a, rough: 0.3 },
    glassGreen: { color: 0x3fa37a, emissive: 0x1f7a55, rough: 0.3 },
    glassWarm: { color: 0xe08a2c, emissive: 0xa85a10, rough: 0.3 },
    glassRed: { color: 0xcf4a2e, emissive: 0x96280f, rough: 0.3 },
    glassGold: { color: 0xe9c54a, emissive: 0xa8841a, rough: 0.3 },
    star: { color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 1.4, rough: 0.2 },
    cross: { color: 0xffffff, emissive: 0xcfd8e2, emissiveIntensity: 0.55, rough: 0.25 },
  };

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
    sphere(key, r, x, y, z) {
      this.add(new THREE.SphereGeometry(r, 10, 8), key, TRS(x, y, z));
    }
    prism(key, w, h, d, x, y, z, ry = 0) {
      this.add(prismGeo(w, h, d), key, TRS(x, y, z, ry));
    }
    lathe(key, pts, x, y, z, seg = 12) {
      const v = pts.map((p) => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : p));
      this.add(new THREE.LatheGeometry(v, seg), key, TRS(x, y, z));
    }
    merged() {
      const out = new Map();
      for (const [key, list] of this.buckets) out.set(key, mergeGeometries(list));
      return out;
    }
  }

  /* ---------- towers ---------- */

  // The twelve bell towers: square-ish base, louvred parabolic shaft,
  // Venetian-glass pinnacle. Returns the radius at a given height.
  function bellTower(b, x, z, H, R, stone) {
    const Hs = H * 0.83;
    const rAt = (y) => {
      const t = y / Hs;
      if (t <= 0.25) return R;
      const s = Math.min(1, (t - 0.25) / 0.75);
      return R * (1 - 0.68 * Math.pow(s, 1.7));
    };
    const pts = [];
    const n = Math.round(Hs / 1.25);
    for (let i = 0; i <= n; i++) {
      const y = (Hs * i) / n;
      const t = y / Hs;
      let r = rAt(y);
      if (t > 0.28 && t < 0.97) r += i % 2 ? 0.24 : -0.08; // louvres
      pts.push([r, y]);
    }
    b.lathe(stone, pts, x, 0, z, 12);

    const rN = rAt(Hs);
    const ph = H - Hs;
    b.lathe('mosaicWhite', [[rN, 0], [rN * 1.5, ph * 0.1], [rN * 1.05, ph * 0.2]], x, Hs, z, 10);
    for (let k = 0; k < 4; k++) {
      const r = rN * (1 - 0.07 * k);
      b.cyl(k % 2 ? 'mosaicRed' : 'mosaicGold', r * 0.93, r, ph * 0.1, x, Hs + ph * (0.2 + 0.1 * k), z, 10);
    }
    b.lathe(
      'mosaicWhite',
      [[rN * 0.72, ph * 0.6], [rN * 1.7, ph * 0.7], [rN * 1.95, ph * 0.77], [rN * 1.2, ph * 0.86], [rN * 0.3, ph * 0.92]],
      x, Hs, z, 8
    );
    for (let a = 0; a < 4; a++) {
      const ang = (a * Math.PI) / 2 + Math.PI / 4;
      b.sphere('mosaicGold', rN * 0.5, x + Math.cos(ang) * rN * 1.9, Hs + ph * 0.77, z + Math.sin(ang) * rN * 1.9);
    }
    b.box('mosaicGold', rN * 0.5, ph * 0.1, rN * 0.5, x, Hs + ph * 0.9, z);
    b.box('mosaicRed', rN * 1.7, rN * 0.45, rN * 0.45, x, Hs + ph * 0.94, z);

    return (y) => (y < Hs ? rAt(y) : rN * 2);
  }

  // Shaft shared by the six central towers. Returns { rAt, rT } (rT = radius at shaft top).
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
      if (s > 0.04 && s < 0.97) r += i % 2 ? 0.22 : -0.06;
      pts.push([r, span * s]);
    }
    b.lathe('stonePale', pts, x, y0, z, 12);
    return { rAt, rT: rAt(Hs) };
  }

  function evangelistTower(b, x, z) {
    const y0 = 56, Hs = 121, top = 135;
    const { rAt, rT } = centralShaft(b, x, z, y0, Hs, 6);
    const th = top - Hs;
    b.lathe('mosaicWhite', [[rT, 0], [rT * 1.5, th * 0.2], [rT * 1.15, th * 0.45], [rT * 0.5, th * 0.66]], x, Hs, z, 8);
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
    b.lathe('maryBlue', [[rT * 0.9, 4.2], [rT * 0.5, 8], [rT * 0.42, 10.5], [rT * 0.62, th - 6.3]], x, Hs, z, 10);
    // twelve-pointed star
    const cy = top - 3.75;
    b.add(new THREE.IcosahedronGeometry(1.7, 0), 'star', TRS(x, cy, z));
    const up = new V3(0, 1, 0);
    for (const dir of icosahedronDirections()) {
      const m = new THREE.Matrix4().compose(
        new V3(x, cy, z).addScaledVector(dir, 2.5),
        new THREE.Quaternion().setFromUnitVectors(up, dir),
        new V3(1, 1, 1)
      );
      b.add(new THREE.CylinderGeometry(0, 0.85, 2.5, 5), 'star', m);
    }
    return (y) => (y < Hs ? rAt(y) : rT * 2.2);
  }

  function jesusTower(b, x, z) {
    const y0 = 60, Hs = 142.5, crossBase = 155.5, top = 172.5;
    const { rAt, rT } = centralShaft(b, x, z, y0, Hs, 10.5);
    b.lathe('mosaicWhite', [[rT, 0], [rT * 1.35, 2], [rT * 1.1, 5], [rT * 0.8, 9], [rT * 0.62, crossBase - Hs]], x, Hs, z, 12);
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
      b.box('stoneOld', 43, 8, 3.2, 0, 0, APSE.z + 1.5);
      for (let i = 0; i < 7; i++) {
        const [x, z] = onApse(chapelAngle(i), 21.6);
        b.box('dark', 2.4, 3, 0.5, x, 3.4, z, chapelAngle(i));
      }
    });

    def('workshop', (b) => {
      b.box('brick', 14, 5, 8, -42, 0, -40);
      b.prism('roofTile', 14.8, 3, 8.6, -42, 5, -40, Math.PI / 2);
    });

    /* 1889–1894: apse wall with seven radiating chapels and pinnacles */
    def('apse', (b) => {
      b.add(new THREE.CylinderGeometry(19.5, 19.5, 26, 28, 1, true, Math.PI / 2, Math.PI), 'stoneOld', TRS(APSE.x, 8 + 13, APSE.z));
      for (const s of [-1, 1]) b.box('stoneOld', 2, 26, 3.4, s * 19.5, 8, APSE.z + 1.6);
      const glass = ['glassCool', 'glassGreen', 'glassGold'];
      for (let i = 0; i < 7; i++) {
        const ang = chapelAngle(i);
        const [x, z] = onApse(ang, 19);
        b.cyl('stoneOld', 5.4, 5.4, 24, x, 8, z, 8);
        b.cone('stoneOld', 5.6, 8, x, 32, z, 8);
        b.cone('stoneOld', 0.7, 5, x, 39, z, 6);
        const [gx, gz] = onApse(ang, 24.3);
        b.box(glass[i % 3], 2.2, 12, 0.5, gx, 13, gz, ang);
      }
      for (let i = 0; i <= 7; i++) {
        const ang = Math.PI / 2 + (i * Math.PI) / 7;
        const [x, z] = onApse(ang, 22.6);
        b.box('stoneOld', 1.8, 30, 1.8, x, 8, z, ang);
        b.cone('stoneOld', 1.3, 10, x, 38, z, 6);
      }
    });

    /* 1894–1930: Nativity façade and its four bell towers */
    def('natFacade', (b) => {
      b.setBase(NAT);
      b.box('stoneOld', 46, 36, 3, 0, 0, 1.5);
      b.box('stoneOld', 34, 12, 2.4, 0, 36, 1.5);
      // Charity portal, crowned by the cypress
      b.box('stoneOld', 13, 28, 6, 0, 0, 6);
      b.prism('stoneOld', 13.6, 17, 6, 0, 28, 6);
      b.box('dark', 5, 13, 0.5, 0, 0, 9.1);
      b.box('glassCool', 3, 4, 0.4, 0, 17, 9.05);
      b.cone('cypress', 2.3, 10, 0, 43, 6, 8);
      b.sphere('mosaicWhite', 0.4, 1.3, 47, 7.4);
      b.sphere('mosaicWhite', 0.4, -1.2, 48.5, 7.0);
      b.sphere('mosaicWhite', 0.4, 0.3, 50.5, 6.9);
      // Hope and Faith portals
      for (const s of [-1, 1]) {
        b.box('stoneOld', 10, 20, 5, s * 14.5, 0, 5.5);
        b.prism('stoneOld', 10.6, 12, 5, s * 14.5, 20, 5.5);
        b.box('dark', 3.6, 9, 0.5, s * 14.5, 0, 8.1);
        b.cone('stoneOld', 0.8, 5, s * 14.5, 31.5, 5.5, 6);
        b.box('stoneOld', 1.5, 30, 1.5, s * 7.6, 0, 7);
        b.cone('stoneOld', 1.1, 6, s * 7.6, 30, 7, 6);
      }
    });

    const facadeTower = (id, base, lx, H, R, stone) =>
      def(id, (b) => {
        b.setBase(base);
        const r = bellTower(b, lx, 1.5, H, R, stone);
        const p = new V3(lx, 0, 1.5).applyMatrix4(base);
        return { tower: { x: p.x, z: p.z, r } };
      });

    facadeTower('natT1', NAT, -16.5, 98.4, 4.8, 'stoneOld');
    facadeTower('natT2', NAT, -5.5, 107, 4.8, 'stoneOld');
    facadeTower('natT3', NAT, 5.5, 107, 4.8, 'stoneOld');
    facadeTower('natT4', NAT, 16.5, 98.4, 4.8, 'stoneOld');

    def('schools', (b) => {
      b.box('brick', 22, 4.5, 9, -43, 0, 46);
      b.box('roofTile', 23, 0.5, 10, -43, 4.5, 46);
      for (let i = 0; i < 5; i++) b.prism('roofTile', 4.6, 1.1, 10, -43 - 9.2 + i * 4.6, 5, 46);
    });

    /* 1954–1976: Passion façade and towers; porch 1986–2005; pediment 2018 */
    def('passFacade', (b) => {
      b.setBase(PAS);
      b.box('stoneMid', 46, 36, 3, 0, 0, 1.5);
      b.box('stoneMid', 34, 12, 2.4, 0, 36, 1.5);
      b.box('dark', 6, 12, 0.5, 0, 0, 3.1);
      for (const s of [-1, 1]) b.box('dark', 4, 9, 0.5, s * 13, 0, 3.1);
      for (const x of [-20, -7, 7, 20]) b.box('stoneMid', 2, 34, 2.4, x, 0, 3.6);
    });

    facadeTower('passT1', PAS, -16.5, 107.5, 4.8, 'stoneMid');
    facadeTower('passT2', PAS, -5.5, 112, 4.8, 'stoneMid');
    facadeTower('passT3', PAS, 5.5, 112, 4.8, 'stoneMid');
    facadeTower('passT4', PAS, 16.5, 107.5, 4.8, 'stoneMid');

    def('passPorch', (b) => {
      b.setBase(PAS);
      b.add(new THREE.BoxGeometry(42, 1.6, 14), 'stoneMid', TRS(0, 26.2, 9.5, 0, 0.2, 0));
      // six leaning columns, like bones or sequoia trunks
      for (const x of [-17.5, -10.5, -3.5, 3.5, 10.5, 17.5]) {
        b.add(new THREE.CylinderGeometry(0.65, 1.15, 26.03, 8), 'stonePale', TRS(x, 12.3, 12.75, 0, -0.3326, 0));
      }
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
    });

    /* 1978–2000: the nave */
    const BAYS = 6, BAY = 7.5, NAVE_Z0 = 15.2;
    const bayZ = (k) => NAVE_Z0 + BAY * (k + 0.5);

    def('naveAisles', (b) => {
      b.box('stoneNew', 45, 30, 44.8, 0, 0, NAVE_Z0 + 22.4);
      for (const x of [-15, -7.5, 7.5, 15]) for (let k = 0; k < BAYS; k++) b.cyl('stoneNew', 0.8, 1, 30, x, 0, bayZ(k), 8);
      const fruit = ['mosaicRed', 'mosaicGold', 'cypress'];
      for (const s of [-1, 1]) {
        const glass = s > 0 ? ['glassCool', 'glassGreen'] : ['glassWarm', 'glassRed'];
        for (let k = 0; k < BAYS; k++) {
          const z = bayZ(k);
          b.box(glass[k % 2], 0.5, 15, 3.2, s * 22.6, 8, z);
          b.box('glassGold', 0.5, 3.4, 3.4, s * 22.6, 24.5, z);
          b.prism('stoneNew', 6.6, 8, 1.2, s * 22.2, 30, z, Math.PI / 2);
          b.sphere(fruit[k % 3], 0.95, s * 22.2, 38.6, z);
        }
        for (let k = 0; k <= BAYS; k++) {
          const z = NAVE_Z0 + BAY * k;
          b.box('stoneNew', 1.6, 34, 1.6, s * 23, 0, z);
          b.cone('stoneNew', 1.1, 6, s * 23, 34, z, 6);
        }
      }
    });

    def('naveVault', (b) => {
      b.box('stoneNew', 17, 18.2, 44.8, 0, 29.8, NAVE_Z0 + 22.4);
      b.prism('roof', 18, 8, 44.8, 0, 48, NAVE_Z0 + 22.4);
      for (let k = 0; k < BAYS; k++) {
        const z = bayZ(k);
        for (const s of [-1, 1]) b.box(s > 0 ? 'glassCool' : 'glassWarm', 0.5, 10, 3, s * 8.6, 34, z);
        b.cone('stonePale', 3.6, 11, 0, 53, z, 4, Math.PI / 4);
        b.sphere('mosaicGold', 0.7, 0, 64.3, z);
      }
    });

    /* 1995–2010: transepts, crossing, apse vault */
    def('transept', (b) => {
      b.box('stoneNew', 60, 30, 30.4, 0, 0, 0);
      b.box('stoneNew', 60, 18.2, 18, 0, 29.8, 0);
      b.prism('roof', 19, 8, 60, 0, 48, 0, Math.PI / 2);
      b.box('stoneNew', 31, 60, 31, 0, 0, 0); // crossing block that carries the central towers
      b.add(new THREE.CylinderGeometry(13, 21.9, 6, 4), 'roof', TRS(0, 63, 0, Math.PI / 4));
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          b.box(sx > 0 ? 'glassCool' : 'glassWarm', 3.2, 15, 0.5, sx * 26, 8, sz * 15.3);
          b.box('stoneNew', 1.6, 34, 1.6, sx * 30, 0, sz * 15.2);
          b.cone('stoneNew', 1.1, 6, sx * 30, 34, sz * 15.2, 6);
          b.box('glassGold', 0.5, 12, 4, sx * 15.6, 38, sz * 12.3);
        }
    });

    def('apseUpper', (b) => {
      b.add(new THREE.CylinderGeometry(13.5, 13.5, 30, 20, 1, true, Math.PI / 2, Math.PI), 'stoneNew', TRS(APSE.x, 34 + 15, APSE.z));
      for (const s of [-1, 1]) b.box('stoneNew', 1.6, 30, 3.4, s * 13.5, 34, APSE.z + 1.6);
      b.add(new THREE.CylinderGeometry(6, 14.5, 10, 14, 1, false, Math.PI / 2, Math.PI), 'roof', TRS(APSE.x, 64 + 5, APSE.z));
      const glass = ['glassGold', 'glassCool', 'glassGreen'];
      for (let i = 0; i < 7; i++) {
        const ang = chapelAngle(i);
        const [x, z] = onApse(ang, 13.6);
        b.box(glass[i % 3], 2.4, 18, 0.5, x, 40, z, ang);
        const [px, pz] = onApse(ang + Math.PI / 14, 13.8);
        b.cone('stoneNew', 1, 8, px, 64, pz, 6);
      }
    });

    /* 2002–today: Glory façade, lower levels */
    def('gloryBase', (b) => {
      b.setBase(GLO);
      b.box('stoneNew', 52, 30, 4, 0, 0, 2);
      [-18, -12, -6, 0, 6, 12, 18].forEach((x) => b.box('dark', 3.4, x === 0 ? 11 : 8, 0.5, x, 0, 4.1));
      for (const s of [-1, 1]) {
        b.cyl('stoneNew', 7, 7, 24, s * 30, 0, -3, 10);
        b.cone('roof', 7.4, 8, s * 30, 24, -3, 10);
      }
    });

    def('sacristy', (b) => {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const y = (42 * i) / 20;
        pts.push([9.5 * (1 - Math.pow(y / 42, 2.3)) + (i === 20 ? 0 : 0.01), y]);
      }
      b.lathe('stoneNew', pts, -44, 0, -44, 12);
      b.sphere('mosaicGold', 1.1, -44, 43, -44);
      return { tower: { x: -44, z: -44, r: (y) => 9.5 * (1 - Math.pow(Math.min(1, y / 42), 2.3)) } };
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
      b.cone('maryBlue', 6.4, 11, 0, 15, -47.5, 8);
      b.sphere('mosaicGold', 0.8, 0, 26.6, -47.5);
    });

    /* Forecast: the rest of the Glory façade */
    def('gloryPorch', (b) => {
      b.setBase(GLO);
      b.box('stoneNew', 44, 14, 3, 0, 30, 1.5);
      for (let x = -21; x <= 21; x += 7) b.cyl('stoneNew', 1.1, 1.4, 34, x, 0, 13, 8);
      b.box('stoneNew', 50, 2, 12, 0, 34, 8.5);
      // the hyperboloid lanterns Gaudí drew above the porch
      for (let x = -24.5; x <= 24.5; x += 3.5) {
        const h = 13 + 17 * (1 - Math.abs(x) / 26);
        b.cone('mosaicWhite', 1.6, h, x, 36, 8.5, 6);
      }
      b.box('stoneNew', 48, 1.2, 12, 0, 0, 20);
      b.box('stoneNew', 44, 2.4, 5, 0, 0, 17);
    });

    facadeTower('gloryT1', GLO, -21, 111, 5.3, 'stoneNew');
    facadeTower('gloryT2', GLO, -7.5, 120, 5.3, 'stoneNew');
    facadeTower('gloryT3', GLO, 7.5, 120, 5.3, 'stoneNew');
    facadeTower('gloryT4', GLO, 21, 111, 5.3, 'stoneNew');

    return parts;
  };
})();
