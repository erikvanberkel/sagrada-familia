/* Sagrada Família — the interior as it stands in 2026, for walking through.
 *
 * A separate scene from the timeline model. Dimensions follow Gaudí's 7.5 m
 * module: a central nave 15 m wide and 45 m high, four side aisles at 30 m,
 * a transept 60 m long, the crossing at 60 m and the apse at 75 m. The four
 * kinds of column (sandstone, granite, basalt, porphyry) have their real
 * diameters, star counts and knot heights. Everything else is stylised:
 * textures are drawn in code, and the glass is in the spirit of Joan
 * Vila-Grau's windows rather than a copy of them.
 *
 * Coordinates as in model.js: main door at +Z, apse at -Z, Nativity side +X.
 */
(function () {
  const SF = window.SF;
  const V3 = THREE.Vector3;
  const M = 7.5;
  const APSE = { x: 0, z: -15 };
  const AISLE_H = 30, NAVE_H = 45, CROSS_H = 60, APSE_H = 75;
  const EYE = 1.65;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- textures, all drawn in code ---------- */

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }
  const rgb = (c, k = 1) => `rgb(${Math.round(clamp(c[0] * k, 0, 255))},${Math.round(clamp(c[1] * k, 0, 255))},${Math.round(clamp(c[2] * k, 0, 255))})`;
  function speckle(g, w, h, r, n, dark, light) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = r() < 0.5 ? dark : light;
      const s = r() < 0.85 ? 1 : 2;
      g.fillRect(r() * w, r() * h, s, s);
    }
  }
  // dressed stone in staggered courses; one tile is 4.8 m square
  function ashlarTexture(base, seed) {
    return canvasTexture(512, 512, (g, w, h) => {
      const r = mulberry32(seed);
      g.fillStyle = rgb(base, 0.8);
      g.fillRect(0, 0, w, h);
      const rows = 8, rh = h / rows, bw = w / 3;
      for (let row = 0; row < rows; row++) {
        for (let col = -1; col < 4; col++) {
          const x = col * bw + (row % 2 ? bw / 2 : 0);
          g.fillStyle = rgb(base, 0.95 + r() * 0.1);
          g.fillRect(x + 1, row * rh + 1, bw - 2, rh - 2);
        }
      }
      speckle(g, w, h, r, 9000, 'rgba(60,45,30,0.07)', 'rgba(255,250,240,0.08)');
    });
  }
  // polished or honed stone for the columns: soft mottling, then a fine grain
  function stoneTexture(base, specks, seed, amount) {
    return canvasTexture(256, 256, (g, w, h) => {
      const r = mulberry32(seed);
      g.fillStyle = rgb(base);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = r() * w, y = r() * h, rad = 18 + r() * 46;
        const c = specks[Math.floor(r() * specks.length)];
        for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
          const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          grad.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.1)`);
          grad.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
          g.fillStyle = grad;
          g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        }
      }
      for (let i = 0; i < amount; i++) {
        g.fillStyle = rgb(specks[Math.floor(r() * specks.length)], 0.92 + r() * 0.16);
        g.globalAlpha = 0.07 + r() * 0.2;
        const s = 1 + r() * 2.2;
        g.fillRect(r() * w, r() * h, s, s * (0.6 + r()));
      }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(0,0,0,0.1)'; // a drum joint
      g.fillRect(0, h - 1.5, w, 1.5);
    });
  }
  // Oak, sawn along the grain: one tile is 1.6 m long and 0.4 m across, and it
  // repeats without a seam in both directions.
  function woodTexture() {
    return canvasTexture(1024, 256, (g, w, h) => {
      const r = mulberry32(88);
      const TAU = Math.PI * 2;
      g.fillStyle = 'rgb(187,151,106)';
      g.fillRect(0, 0, w, h);
      // broad bands of early and late wood
      for (let i = 0; i < 30; i++) {
        const y = r() * h, t = 5 + r() * 24, a = 0.05 + r() * 0.11;
        g.fillStyle = r() < 0.55 ? `rgba(146,104,60,${a})` : `rgba(230,202,158,${a})`;
        for (const o of [-h, 0, h]) g.fillRect(0, y + o, w, t);
      }
      // the grain: long lines that wander a little and close up on themselves
      for (let i = 0; i < 340; i++) {
        const y0 = r() * h, amp = 0.8 + r() * 4.5, k = 1 + Math.floor(r() * 3), ph = r() * TAU;
        g.strokeStyle = r() < 0.78 ? `rgba(104,70,36,${0.07 + r() * 0.26})` : `rgba(236,210,168,${0.08 + r() * 0.16})`;
        g.lineWidth = 0.5 + r() * 1.5;
        for (const o of [-h, 0, h]) {
          g.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const u = (x / w) * TAU;
            const y = y0 + o + amp * Math.sin(u * k + ph) + amp * 0.4 * Math.sin(u * (k * 3 + 1) + ph * 1.7);
            if (x) g.lineTo(x, y);
            else g.moveTo(x, y);
          }
          g.stroke();
        }
      }
      // flat-sawn boards show the growth rings as long pointed arches
      for (let n = 0; n < 3; n++) {
        const cx = r() * w, cy = r() * h, rings = [];
        for (let i = 1; i <= 9; i++) rings.push([i * 36 * (0.9 + r() * 0.2), i * 3.1, 0.1 + r() * 0.16, 0.8 + r() * 1.3]);
        for (const ox of [-w, 0, w])
          for (const oy of [-h, 0, h])
            for (const [rx, ry, a, lw] of rings) {
              g.strokeStyle = `rgba(108,72,38,${a})`;
              g.lineWidth = lw;
              g.beginPath();
              g.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, TAU);
              g.stroke();
            }
      }
      // open pores, the short dark flecks that make oak look like oak
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = `rgba(78,50,24,${0.1 + r() * 0.22})`;
        g.fillRect(r() * w, r() * h, 2 + r() * 9, 1);
      }
    });
  }
  // A board with the grain running along its length. Texture coordinates are in
  // metres, so every board shows wood at the same scale, each from a different
  // part of the plank.
  function board(w, h, d, x, y, z, rng, rx = 0) {
    const geo = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const size = [w, h, d];
    const L = size.indexOf(Math.max(w, h, d));
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const ou = rng(), ov = rng();
    for (let i = 0; i < pos.count; i++) {
      const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], n = [nor.getX(i), nor.getY(i), nor.getZ(i)];
      const face = n.findIndex((c) => Math.abs(c) > 0.5);
      const axes = [0, 1, 2].filter((a) => a !== face);
      // along the grain where the face runs with it; end grain otherwise
      const along = axes.includes(L) ? L : axes[0];
      const across = axes.find((a) => a !== along);
      uv.setXY(i, p[along] / 1.6 + ou, p[across] / 0.4 + ov);
    }
    if (rx) geo.rotateX(rx);
    return geo.translate(x, y, z);
  }
  function floorTexture() {
    return canvasTexture(512, 512, (g, w, h) => {
      const r = mulberry32(11);
      g.fillStyle = '#7d7468';
      g.fillRect(0, 0, w, h);
      const n = 4, s = w / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          g.fillStyle = rgb([196, 188, 172], 0.94 + r() * 0.1);
          g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
        }
      speckle(g, w, h, r, 14000, 'rgba(70,60,50,0.08)', 'rgba(255,255,255,0.07)');
    });
  }
  // One 7.5 m vault module seen from below: pleats radiating from a round
  // opening (cut out with alpha), and part of a star at each corner.
  function vaultTexture() {
    return canvasTexture(512, 512, (g, w, h) => {
      g.fillStyle = '#e6dece';
      g.fillRect(0, 0, w, h);
      const fan = (cx, cy, radius, n, a, b) => {
        for (let i = 0; i < n; i++) {
          g.beginPath();
          g.moveTo(cx, cy);
          g.arc(cx, cy, radius, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
          g.closePath();
          g.fillStyle = i % 2 ? a : b;
          g.fill();
        }
      };
      fan(w / 2, h / 2, w * 0.74, 24, 'rgba(110,96,76,0.26)', 'rgba(255,255,255,0.28)');
      for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) fan(cx, cy, w * 0.27, 16, 'rgba(120,100,70,0.34)', 'rgba(255,248,230,0.4)');
      const shade = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.5);
      shade.addColorStop(0, 'rgba(90,75,55,0.32)');
      shade.addColorStop(1, 'rgba(90,75,55,0)');
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
      g.lineWidth = 9;
      g.strokeStyle = '#b8923c';
      g.beginPath();
      g.arc(w / 2, h / 2, w * 0.222, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        g.fillStyle = i % 2 ? '#7f9a55' : '#d9b54a';
        g.beginPath();
        g.arc(w / 2 + Math.cos(a) * w * 0.275, h / 2 + Math.sin(a) * w * 0.275, 7, 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(w / 2, h / 2, w * 0.2, 0, Math.PI * 2);
      g.fill();
    });
  }
  function goldMosaicTexture() {
    return canvasTexture(512, 512, (g, w, h) => {
      const r = mulberry32(75);
      g.fillStyle = '#8a6a1e';
      g.fillRect(0, 0, w, h);
      const s = 16;
      for (let y = 0; y < h; y += s)
        for (let x = 0; x < w; x += s) {
          const d = Math.hypot(x - w / 2, y - h / 2) / (w / 2);
          g.fillStyle = rgb([236, 196, 84], 1.15 - d * 0.45 + (r() - 0.5) * 0.25);
          g.fillRect(x + 1, y + 1, s - 2, s - 2);
        }
      g.strokeStyle = 'rgba(255,244,200,0.85)';
      g.lineWidth = 3;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        g.beginPath();
        g.moveTo(w / 2 + Math.cos(a) * 60, h / 2 + Math.sin(a) * 60);
        g.lineTo(w / 2 + Math.cos(a) * 250, h / 2 + Math.sin(a) * 250);
        g.stroke();
      }
      g.fillStyle = '#fff3c4';
      g.beginPath(); // the triangle of the Trinity
      g.moveTo(w / 2, h / 2 - 48);
      g.lineTo(w / 2 + 44, h / 2 + 30);
      g.lineTo(w / 2 - 44, h / 2 + 30);
      g.closePath();
      g.fill();
    });
  }
  function rosetteTexture() {
    return canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#fff6d6';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.fillStyle = i % 2 ? '#e8c65a' : '#bcd58a';
        g.beginPath();
        g.ellipse(w / 2 + Math.cos(a) * 34, h / 2 + Math.sin(a) * 34, 20, 9, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(w / 2, h / 2, 18, 0, Math.PI * 2);
      g.fill();
    });
  }
  function balustradeTexture() {
    return canvasTexture(256, 96, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#d8ceb8';
      g.fillRect(0, 0, w, 12);
      g.fillRect(0, h - 10, w, 10);
      for (let x = 6; x < w; x += 32) {
        g.fillRect(x, 0, 9, h);
        g.beginPath();
        g.ellipse(x + 20.5, h / 2, 7, 26, 0, 0, Math.PI * 2);
        g.fill();
      }
    });
  }

  /* stained glass */

  const lancet = (cx, w, bottom, spring, top) => (g) => {
    g.moveTo(cx - w / 2, bottom);
    g.lineTo(cx - w / 2, spring);
    g.quadraticCurveTo(cx - w / 2, top + (spring - top) * 0.3, cx, top);
    g.quadraticCurveTo(cx + w / 2, top + (spring - top) * 0.3, cx + w / 2, spring);
    g.lineTo(cx + w / 2, bottom);
    g.closePath();
  };
  const round = (cx, cy, r) => (g) => {
    g.moveTo(cx + r, cy);
    g.arc(cx, cy, r, 0, Math.PI * 2);
  };
  // Gaudí's roses are the throats of hyperboloids, so their rims are scalloped
  const scalloped = (cx, cy, r, lobes = 12) => (g) => {
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const rr = r * (1 + 0.065 * Math.cos(lobes * a));
      if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else g.moveTo(cx + rr, cy);
    }
    g.closePath();
  };
  const LAYOUT = {
    // lower tier of an aisle bay: three lancets under three small roses
    lower: (w, h) => [
      lancet(w * 0.19, w * 0.25, h * 0.985, h * 0.42, h * 0.31),
      lancet(w * 0.5, w * 0.27, h * 0.985, h * 0.38, h * 0.26),
      lancet(w * 0.81, w * 0.25, h * 0.985, h * 0.42, h * 0.31),
      scalloped(w * 0.335, h * 0.17, w * 0.115, 8),
      scalloped(w * 0.665, h * 0.17, w * 0.115, 8),
      scalloped(w * 0.5, h * 0.07, w * 0.075, 8),
    ],
    // upper tier: one great rose with satellites over two short lancets
    upper: (w, h) => [
      scalloped(w * 0.5, h * 0.37, w * 0.37, 16),
      scalloped(w * 0.15, h * 0.1, w * 0.105, 8),
      scalloped(w * 0.85, h * 0.1, w * 0.105, 8),
      scalloped(w * 0.5, h * 0.065, w * 0.08, 8),
      scalloped(w * 0.13, h * 0.64, w * 0.085, 8),
      scalloped(w * 0.87, h * 0.64, w * 0.085, 8),
      lancet(w * 0.33, w * 0.26, h * 0.985, h * 0.8, h * 0.7),
      lancet(w * 0.67, w * 0.26, h * 0.985, h * 0.8, h * 0.7),
    ],
    pair: (w, h) => [
      lancet(w * 0.27, w * 0.36, h * 0.985, h * 0.42, h * 0.33),
      lancet(w * 0.73, w * 0.36, h * 0.985, h * 0.42, h * 0.33),
      scalloped(w * 0.5, h * 0.17, w * 0.3, 12),
    ],
    tall: (w, h) => [
      lancet(w * 0.27, w * 0.38, h * 0.99, h * 0.3, h * 0.24),
      lancet(w * 0.73, w * 0.38, h * 0.99, h * 0.3, h * 0.24),
      scalloped(w * 0.5, h * 0.12, w * 0.33, 12),
    ],
    rose: (w, h) => {
      const out = [scalloped(w / 2, h / 2, w * 0.15, 12)];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        out.push(round(w / 2 + Math.cos(a) * w * 0.3, h / 2 + Math.sin(a) * w * 0.3, w * 0.072));
        out.push(round(w / 2 + Math.cos(a + Math.PI / 12) * w * 0.43, h / 2 + Math.sin(a + Math.PI / 12) * w * 0.43, w * 0.045));
      }
      return out;
    },
  };
  // Colour ramps from sill to head. East is the cold side, west the warm one.
  const RAMP = {
    blue: [[8, 22, 120], [14, 78, 206], [22, 150, 214], [40, 190, 160], [150, 220, 120]],
    green: [[10, 60, 110], [16, 132, 140], [48, 176, 84], [150, 208, 60], [232, 228, 110]],
    amber: [[140, 14, 24], [214, 48, 20], [244, 118, 16], [250, 178, 34], [255, 226, 120]],
    red: [[96, 10, 58], [186, 18, 40], [232, 70, 18], [246, 138, 26], [252, 200, 90]],
    gold: [[160, 104, 22], [228, 164, 44], [250, 212, 96], [255, 238, 176], [252, 250, 232]],
    dawn: [[36, 70, 160], [90, 150, 224], [236, 204, 124], [252, 234, 176], [255, 250, 232]],
    // the high windows are almost clear, so that the vaults stay bright
    clearCool: [[150, 196, 226], [206, 230, 238], [236, 244, 238], [250, 251, 244], [255, 255, 250]],
    clearWarm: [[240, 196, 130], [250, 224, 176], [252, 240, 214], [254, 250, 238], [255, 255, 250]],
  };
  function rampColour(ramp, t, k, white = 0) {
    const x = clamp(t, 0, 0.9999) * (ramp.length - 1);
    const i = Math.floor(x), f = x - i;
    return rgb([0, 1, 2].map((c) => lerp(lerp(ramp[i][c], ramp[i + 1][c], f) * k, 255, white)));
  }
  // smooth value noise, so colour drifts across a window instead of flickering piece by piece
  function makeNoise(seed) {
    const r = mulberry32(seed);
    const G = 32, v = Array.from({ length: G * G }, () => r());
    const at = (i, j) => v[(((j % G) + G) % G) * G + (((i % G) + G) % G)];
    return (x, y) => {
      const i = Math.floor(x), j = Math.floor(y);
      let fx = x - i, fy = y - j;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy);
    };
  }
  /* In the spirit of Joan Vila-Grau's windows: no figures, only colour, in
     irregular leaded pieces whose hue drifts from sill to head. opts.white
     washes the colours out; opts.label writes a name into the largest rose,
     as the real windows carry the names of saints and shrines. */
  function glassTexture(w, h, layout, ramp, seed, opts = {}) {
    return canvasTexture(w, h, (g) => {
      const r = mulberry32(seed);
      const drift = makeNoise(seed + 100), shade = makeNoise(seed + 200);
      // only glass is drawn: between the openings the wall itself shows through
      g.clearRect(0, 0, w, h);
      const cell = w / (opts.cells || 24);
      const cols = Math.ceil(w / cell) + 2, rows = Math.ceil(h / cell) + 2;
      const pts = [];
      for (let j = 0; j <= rows; j++) {
        pts.push([]);
        for (let i = 0; i <= cols; i++) pts[j].push([(i - 1 + (r() - 0.5) * 0.75) * cell, (j - 1 + (r() - 0.5) * 0.75) * cell]);
      }
      const paths = layout(w, h);
      for (const path of paths) {
        // a dark reveal around each opening gives the tracery its depth
        g.beginPath();
        path(g);
        g.lineWidth = w * 0.026;
        g.strokeStyle = '#6f6454';
        g.stroke();
        g.save();
        g.beginPath();
        path(g);
        g.clip();
        g.lineWidth = Math.max(1, w / 420);
        g.strokeStyle = 'rgba(16,12,9,0.9)';
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const q = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
            const split = r() < 0.5 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
            for (const piece of r() < 0.3 ? [[0, 1, 2, 3]] : split) {
              const cx = piece.reduce((a, k) => a + q[k][0], 0) / piece.length;
              const cy = piece.reduce((a, k) => a + q[k][1], 0) / piece.length;
              const t = 1 - cy / h + (drift(cx / (w * 0.22), cy / (w * 0.3)) - 0.5) * 0.75 + (r() - 0.5) * 0.12;
              const k = 0.72 + shade(cx / (w * 0.12), cy / (w * 0.12)) * 0.5 + (r() - 0.5) * 0.14;
              g.fillStyle = r() < 0.035 ? 'rgb(252,248,236)' : rampColour(ramp, t, k, opts.white || 0);
              g.beginPath();
              piece.forEach((p, n) => (n ? g.lineTo(q[p][0], q[p][1]) : g.moveTo(q[p][0], q[p][1])));
              g.closePath();
              g.fill();
              g.stroke();
            }
          }
        g.restore();
      }
      if (opts.label) {
        // the name sits in the largest opening, which layouts list first
        g.save();
        g.beginPath();
        paths[0](g);
        g.clip();
        const y = h * opts.labelY;
        g.font = `bold ${Math.round(w * 0.085)}px Georgia, serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = 'rgba(255,253,244,0.82)';
        g.fillRect(0, y - w * 0.062, w, w * 0.124);
        g.fillStyle = '#2a2018';
        g.fillText(opts.label, w / 2, y + 1);
        g.restore();
      }
    });
  }

  function doorTexture(kind) {
    return canvasTexture(512, 768, (g, w, h) => {
      const r = mulberry32(kind.length * 31);
      if (kind === 'glory') {
        // the Lord's Prayer in Catalan, cast in bronze
        g.fillStyle = '#6b4a22';
        g.fillRect(0, 0, w, h);
        speckle(g, w, h, r, 20000, 'rgba(30,18,6,0.25)', 'rgba(230,180,100,0.2)');
        const lines = [
          'PARE NOSTRE', 'QUE ESTEU EN EL CEL', 'SIGUI SANTIFICAT', 'EL VOSTRE NOM', 'VINGUI A NOSALTRES',
          'EL VOSTRE REGNE', 'FACI’S LA VOSTRA', 'VOLUNTAT', 'AIXÍ A LA TERRA', 'COM ES FA EN EL CEL',
          'EL NOSTRE PA', 'DE CADA DIA', 'DONEU-NOS', 'SENYOR', 'EL DIA D’AVUI',
        ];
        g.textAlign = 'center';
        g.font = 'bold 38px Georgia, serif';
        lines.forEach((t, i) => {
          const y = 62 + i * 47;
          g.fillStyle = 'rgba(30,18,6,0.7)';
          g.fillText(t, w / 2 + 2, y + 2);
          g.fillStyle = i >= 10 && i <= 12 ? '#f0cf7a' : '#b98a44';
          g.fillText(t, w / 2, y);
        });
      } else if (kind === 'nativity') {
        // green bronze, overgrown with ivy
        g.fillStyle = '#2f4a34';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = rgb([70, 120, 74], 0.6 + r() * 0.8);
          g.beginPath();
          g.ellipse(r() * w, r() * h, 6 + r() * 12, 4 + r() * 6, r() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
        for (let i = 0; i < 24; i++) {
          g.fillStyle = r() < 0.5 ? '#c8553a' : '#e3c14e';
          g.beginPath();
          g.arc(r() * w, r() * h, 4, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // dark bronze, covered edge to edge in raised lettering
        g.fillStyle = '#3a2c1e';
        g.fillRect(0, 0, w, h);
        const text = 'QUE ES LA VERITAT ';
        g.font = 'bold 22px Georgia, serif';
        let n = 0;
        for (let y = 24; y < h; y += 25)
          for (let x = 8; x < w - 8; x += 19) {
            g.fillStyle = r() < 0.03 ? '#e6c36a' : rgb([150, 112, 66], 0.7 + r() * 0.5);
            g.fillText(text[n++ % text.length], x, y);
          }
      }
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.lineWidth = 5;
      g.strokeRect(2.5, 2.5, w - 5, h - 5);
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, h);
      g.stroke();
    });
  }

  /* ---------- geometry helpers ---------- */

  function mergeGeometries(list) {
    const pos = [], nor = [], uv = [];
    for (const src of list) {
      const g = src.index ? src.toNonIndexed() : src;
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...g.attributes.uv.array);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  }
  const UP = new V3(0, 1, 0);
  function strutGeometry(from, to, r0, r1, seg = 8) {
    const d = new V3().subVectors(to, from);
    const len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, seg);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new V3().addVectors(from, to).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
        new V3(1, 1, 1)
      )
    );
    return g;
  }
  /* Gaudí's double-twist column. Its section is a star with sharp arrises and
     concave flutes. Two such stars turn in opposite directions as they rise,
     so the points double (N, 2N, 4N), each stage half as tall as the last,
     until the shaft is all but round where it meets the knot. */
  function shaftGeometry(R, height, N) {
    const seg = N * 16, rings = 30;
    const pos = [], uv = [], idx = [];
    const star = (th, n) => 1 - Math.abs(Math.sin((n * th) / 2)); // peaks every 2π/n
    const STAGES = [[0, 0.5], [0.5, 0.78], [0.78, 0.94]];
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      let n = N * 4, u = 1, depth = 0;
      STAGES.forEach(([a, b], k) => {
        if (t >= a && (t < b || (k === 2 && t <= 1))) {
          n = N * Math.pow(2, k);
          u = Math.min(1, (t - a) / (b - a));
          depth = 0.17 / Math.pow(1.9, k);
        }
      });
      if (t > 0.94) depth = 0.17 / Math.pow(1.9, 2) * (1 - (t - 0.94) / 0.06);
      const turn = (Math.PI / (2 * n)) * u;
      // a moulded base, then a gentle taper
      const flare = t < 0.045 ? 1.16 : t < 0.07 ? 1.08 : 1;
      const base = R * (1 - 0.1 * t) * flare * (1 - depth * 0.55);
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * Math.PI * 2;
        const r = base + R * depth * Math.max(star(th + turn, n), star(th - turn, n));
        pos.push(Math.cos(th) * r, height * t, Math.sin(th) * r);
        uv.push((i / seg) * 3, (height * t) / 2.4);
      }
    }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const radial = (n, radius, y, phase = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = phase + (i / n) * Math.PI * 2;
      return [Math.cos(a) * radius, y, Math.sin(a) * radius];
    });

  // Real diameters (1.05, 1.4, 1.75, 2.1 m), star points and knot heights.
  // Branch targets are local: -X is the taller side for the granite columns.
  const PALE = [222, 212, 194]; // the artificial stone of the upper limbs and vaults
  const COLUMN_TYPES = {
    sandstone: {
      R: 0.525, knot: 11.1, N: 6, top: AISLE_H, base: [214, 199, 172], specks: [[190, 172, 140], [232, 220, 196]],
      branches: [[3.75, 30, 0], [-3.75, 30, 0], [0, 30, 3.75], [0, 30, -3.75]],
      title: 'Montjuïc sandstone column',
      text: 'The slenderest of the four types: a six-pointed star, 1.05 m across, carrying the side aisles. The softest stone takes the lightest load.',
    },
    granite: {
      R: 0.7, knot: 14, N: 8, top: NAVE_H, base: [176, 174, 168], specks: [[112, 112, 114], [226, 226, 222], [150, 142, 134]],
      branches: [[3.75, 30, 0], [0, 30, 3.75], [0, 30, -3.75], [-3.75, 45, 3.75], [-3.75, 45, -3.75], [-3.75, 45, 0]],
      title: 'Granite column',
      text: 'An eight-pointed star, 1.4 m across, lining the central nave. Above the knot it divides like a tree to hold the vault 45 m up.',
    },
    basalt: {
      R: 0.875, knot: 18.7, N: 10, top: NAVE_H, base: [74, 77, 82], specks: [[40, 42, 46], [112, 116, 122]],
      branches: radial(6, 4.2, 45, 0.3),
      title: 'Basalt column',
      text: 'Dark basalt, a ten-pointed star 1.75 m across. Eight of these ring the crossing and the head of the apse.',
    },
    porphyry: {
      R: 1.05, knot: 22.2, N: 12, top: CROSS_H, base: [112, 54, 50], specks: [[150, 92, 84], [72, 30, 30], [176, 132, 122]],
      branches: radial(8, 5, 60, 0.2),
      title: 'Porphyry column',
      text: 'One of the four at the crossing: red porphyry from Iran, a twelve-pointed star 2.1 m across. Together they carry the tower of Jesus Christ. Each bears the lamp of an Evangelist.',
    },
    slim: {
      R: 0.42, knot: 12, N: 6, top: AISLE_H, base: [214, 199, 172], specks: [[190, 172, 140], [232, 220, 196]],
      branches: radial(4, 2.6, 30, 0.6),
      title: 'Columns of the presbytery',
      text: 'A ring of slim columns separates the sanctuary from the ambulatory that runs behind it, past the seven chapels of the apse.',
    },
  };
  // Returns the trunk (shaft and knot) and the crown (the limbs above it).
  function columnGeometry(type) {
    const { R, knot, top, branches } = type;
    const trunk = [shaftGeometry(R, knot, type.N)];
    const parts = [];
    const ellipsoid = (rx, ry, y, x = 0, z = 0) => {
      const k = new THREE.SphereGeometry(1, 20, 12);
      k.scale(rx, ry, rx);
      k.translate(x, y, z);
      return k;
    };
    // the knot: an ellipsoid capital where the trunk divides
    trunk.push(ellipsoid(R * 1.7, R * 1.35, knot + R * 0.95));
    trunk.push(new THREE.CylinderGeometry(R * 1.02, R * 0.94, R * 0.5, 24).translate(0, knot - R * 0.1, 0));
    const origin = new V3(0, knot + R * 1.9, 0);
    parts.push(strutGeometry(origin, new V3(0, top, 0), R * 0.72, R * 0.5, 10));
    for (const [x, y, z] of branches) {
      const tip = new V3(x, y, z);
      if (y - origin.y < 14) {
        parts.push(strutGeometry(origin, tip, R * 0.5, R * 0.26));
        continue;
      }
      // a long limb divides again at a second, smaller knot
      const fork = origin.clone().lerp(tip, 0.6);
      parts.push(strutGeometry(origin, fork, R * 0.52, R * 0.36));
      parts.push(ellipsoid(R * 0.62, R * 0.5, fork.y, fork.x, fork.z));
      const out = new V3(x, 0, z).normalize();
      const side = new V3(-out.z, 0, out.x);
      for (const k of [-1, 0, 1]) {
        const twig = tip.clone().addScaledVector(side, k * 1.9).addScaledVector(out, k === 0 ? 0.9 : -0.3);
        parts.push(strutGeometry(fork, twig, R * 0.3, R * 0.16, 6));
      }
    }
    // the limbs start in the colour of the trunk and pale towards the vault
    const crown = mergeGeometries(parts);
    const pos = crown.attributes.position, col = [];
    const dark = type.base.map((c, i) => Math.min(1, c / PALE[i]));
    for (let i = 0; i < pos.count; i++) {
      let t = clamp((pos.getY(i) - origin.y) / ((top - origin.y) * 0.55), 0, 1);
      t = t * t * (3 - 2 * t);
      col.push(lerp(dark[0], 1, t), lerp(dark[1], 1, t), lerp(dark[2], 1, t));
    }
    crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return { trunk: mergeGeometries(trunk), crown };
  }
  function lampGeometry(type) {
    const { R, knot } = type;
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.CircleGeometry(R * 0.62, 16);
      g.scale(1, 1.25, 1);
      g.translate(0, 0, R * 1.72);
      g.rotateY((i * Math.PI) / 2 + Math.PI / 4);
      g.translate(0, knot + R * 0.95, 0);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }

  /* ---------- the interior ---------- */

  SF.createInterior = function (renderer, canvas) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x15120f);
    const camera = new THREE.PerspectiveCamera(72, 1, 0.2, 400);
    const features = []; // meshes that answer "what am I looking at?"
    const tag = (mesh, title, text) => {
      mesh.userData.info = { title, text };
      features.push(mesh);
      return mesh;
    };

    const ashlar = ashlarTexture([226, 216, 196], 5);
    const stoneMat = (w, h) => {
      const t = ashlar.clone();
      t.repeat.set(w / 4.8, h / 4.8);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.5, roughness: 0.9, side: THREE.DoubleSide });
    };
    const quad = (w, h, mat, x, y, z, ry = 0, rx = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0, 'YXZ');
      scene.add(m);
      return m;
    };
    // a wall between heights y0 and y1; ry turns its face inward
    const wall = (w, y0, y1, x, z, ry) => quad(w, y1 - y0, stoneMat(w, y1 - y0), x, (y0 + y1) / 2, z, ry);
    const E = -Math.PI / 2, W = Math.PI / 2, N = 0, S = Math.PI; // which way a wall faces: E = towards -X, N = towards +Z

    /* floor */
    {
      const t = floorTexture();
      t.repeat.set(60 / 6, 96 / 6);
      const floor = quad(60, 96, new THREE.MeshStandardMaterial({ map: t, color: 0xd9d3c8, roughness: 0.5 }), 0, 0, 12, 0, -Math.PI / 2);
      floor.receiveShadow = false;
    }

    /* walls */
    wall(45, 0, AISLE_H, 22.5, 37.5, E);
    wall(45, 0, AISLE_H, -22.5, 37.5, W);
    wall(45, 0, NAVE_H, 0, 60, S); // the Glory end
    wall(30, 0, NAVE_H, 30, 0, E); // transept ends
    wall(30, 0, NAVE_H, -30, 0, W);
    for (const s of [-1, 1]) {
      wall(7.5, 0, AISLE_H, s * 26.25, 15, S);
      wall(11.5, 0, AISLE_H, s * 24.25, -15, N);
      // clerestory of the nave and of the transept
      wall(52.5, AISLE_H, NAVE_H, s * 7.5, 33.75, s > 0 ? E : W);
      wall(22.5, AISLE_H, NAVE_H, s * 18.75, 7.5, S);
      wall(22.5, AISLE_H, NAVE_H, s * 18.75, -7.5, N);
      // the crossing rises above both
      wall(15, NAVE_H, CROSS_H, s * 7.5, 0, s > 0 ? E : W);
      // the sides of the presbytery
      wall(7.5, AISLE_H, APSE_H, s * 7.5, -11.25, s > 0 ? E : W);
    }
    wall(15, NAVE_H, CROSS_H, 0, 7.5, S);
    wall(15, CROSS_H, APSE_H, 0, -7.5, S);
    {
      // engaged piers between the windows give the walls their depth
      const spots = [];
      for (const s of [-1, 1]) {
        for (let z = 15; z <= 60; z += M) spots.push([s * 22.5, z]);
        for (const z of [-14.2, -5, 5, 14.2]) spots.push([s * 30, z]);
        spots.push([s * 15, 60]);
      }
      const t = ashlar.clone();
      t.repeat.set(0.7, AISLE_H / 4.8);
      t.needsUpdate = true;
      const piers = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.5, 0.62, AISLE_H, 16),
        new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }),
        spots.length
      );
      const m4 = new THREE.Matrix4();
      spots.forEach(([x, z], k) => piers.setMatrixAt(k, m4.makeTranslation(x, AISLE_H / 2, z)));
      piers.frustumCulled = false;
      scene.add(piers);
    }
    const curved = (r, y0, y1) => {
      const h = y1 - y0;
      const t = ashlar.clone();
      t.repeat.set((Math.PI * r) / 4.8, h / 4.8);
      t.needsUpdate = true;
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, h, 56, 1, true, Math.PI / 2, Math.PI),
        new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.5, roughness: 0.9, side: THREE.DoubleSide })
      );
      m.position.set(APSE.x, (y0 + y1) / 2, APSE.z);
      scene.add(m);
    };
    curved(18.5, 0, AISLE_H); // ambulatory wall
    curved(7.5, AISLE_H, APSE_H); // the drum of the apse, standing on its ring of columns

    /* vaults */
    const vaultMap = vaultTexture();
    const funnelSpots = [];
    const vault = (x0, x1, z0, z1, y, modules = true) => {
      const w = x1 - x0, d = z1 - z0;
      const t = vaultMap.clone();
      const nx = modules ? w / M : 1, nz = modules ? d / M : 1;
      t.repeat.set(nx, nz);
      t.needsUpdate = true;
      const m = quad(w, d, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide }),
        (x0 + x1) / 2, y, (z0 + z1) / 2, 0, Math.PI / 2);
      const size = modules ? 1 : w / M;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) funnelSpots.push({ x: x0 + (i + 0.5) * (w / nx), y, z: z0 + (j + 0.5) * (d / nz), s: size });
      return m;
    };
    const VAULT_INFO = [
      'The vaults',
      'Gaudí built the ceiling from hyperboloids: each round opening is the throat of one, letting daylight and lamplight fall through. He wanted the nave to feel like a forest canopy.',
    ];
    for (const s of [-1, 1]) {
      tag(vault(s > 0 ? 7.5 : -22.5, s > 0 ? 22.5 : -7.5, 15, 60, AISLE_H), ...VAULT_INFO);
      vault(s > 0 ? 7.5 : -30, s > 0 ? 30 : -7.5, 7.5, 15, AISLE_H);
      vault(s > 0 ? 7.5 : -30, s > 0 ? 30 : -7.5, -15, -7.5, AISLE_H);
      tag(vault(s > 0 ? 7.5 : -30, s > 0 ? 30 : -7.5, -7.5, 7.5, NAVE_H), ...VAULT_INFO);
    }
    tag(vault(-7.5, 7.5, 7.5, 60, NAVE_H), ...VAULT_INFO);
    tag(
      vault(-7.5, 7.5, -7.5, 7.5, CROSS_H, false),
      'The crossing vault',
      'Sixty metres up, where nave and transept meet. Directly above it stands the tower of Jesus Christ, completed in 2026.'
    );
    {
      // hyperboloid throats above every opening, each with a lamp at the top
      const pts = [];
      for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector2(0.5 + Math.pow(1 - i / 10, 2), (3.2 * i) / 10));
      const throats = new THREE.InstancedMesh(
        new THREE.LatheGeometry(pts, 24),
        new THREE.MeshStandardMaterial({ color: 0xf0e6cf, emissive: 0x5a4a2c, roughness: 1, side: THREE.DoubleSide }),
        funnelSpots.length
      );
      const lamps = new THREE.InstancedMesh(
        new THREE.CircleGeometry(0.52, 20).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: rosetteTexture(), toneMapped: false }),
        funnelSpots.length
      );
      const m4 = new THREE.Matrix4();
      funnelSpots.forEach((f, i) => {
        m4.makeScale(f.s, f.s, f.s).setPosition(f.x, f.y - 0.02, f.z);
        throats.setMatrixAt(i, m4);
        m4.makeScale(f.s, f.s, f.s).setPosition(f.x, f.y + 3.15 * f.s, f.z);
        lamps.setMatrixAt(i, m4);
      });
      throats.frustumCulled = lamps.frustumCulled = false;
      scene.add(throats, lamps);
    }
    {
      // ambulatory ceiling, and the golden vault of the apse 75 m up
      const t = ashlar.clone();
      t.repeat.set(8, 8);
      t.needsUpdate = true;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(7.5, 18.5, 56, 1, Math.PI, Math.PI),
        new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(APSE.x, AISLE_H, APSE.z);
      scene.add(ring);
      const gold = new THREE.MeshStandardMaterial({
        map: goldMosaicTexture(), emissive: 0x6a4c10, roughness: 0.35, metalness: 0.5, side: THREE.DoubleSide,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(7.5, 40), gold);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(APSE.x, APSE_H, APSE.z);
      scene.add(disc);
      const t2 = ashlar.clone();
      t2.repeat.set(3, 1.5);
      t2.needsUpdate = true;
      quad(15, 7.5, new THREE.MeshStandardMaterial({ map: t2, emissive: 0x2a2010, roughness: 0.9, side: THREE.DoubleSide }), 0, APSE_H, -11.25, 0, Math.PI / 2);
      tag(
        disc, 'The apse vault',
        'The highest ceiling in the church, 75 m above the altar, lined with gold mosaic. At its centre is a triangle, the symbol of the Trinity. The tower of the Virgin Mary stands above it.'
      );
    }

    /* stained glass */
    const glassMat = (tex) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, alphaTest: 0.5 });
    const mk = (w, h, layout, ramp, seed, opts) => glassMat(glassTexture(w, h, LAYOUT[layout], RAMP[ramp], seed, opts));
    // shrines and saints: the upper windows of the aisles each carry a name
    const SHRINES = ['MONTSERRAT', 'NÚRIA', 'LOURDES', 'FÀTIMA', 'GUADALUPE', 'EL PILAR'];
    const upper = (ramp, seed, k) => mk(512, 938, 'upper', ramp, seed, { white: 0.22, label: SHRINES[k], labelY: 0.37, cells: 26 });
    const GLASS = {
      eastLow: [0, 1, 2, 3, 4, 5].map((k) => mk(512, 810, 'lower', k % 2 ? 'green' : 'blue', 10 + k, { cells: 26 })),
      westLow: [0, 1, 2, 3, 4, 5].map((k) => mk(512, 810, 'lower', k % 2 ? 'red' : 'amber', 20 + k, { cells: 26 })),
      eastUp: [0, 1, 2, 3, 4, 5].map((k) => upper(k % 2 ? 'blue' : 'green', 30 + k, k)),
      westUp: [0, 1, 2, 3, 4, 5].map((k) => upper(k % 2 ? 'amber' : 'red', 40 + k, 5 - k)),
      eastHigh: [mk(384, 768, 'pair', 'clearCool', 7, { cells: 20 }), mk(384, 768, 'pair', 'clearCool', 8, { cells: 20 })],
      westHigh: [mk(384, 768, 'pair', 'clearWarm', 9, { cells: 20 }), mk(384, 768, 'pair', 'clearWarm', 10, { cells: 20 })],
      apse: [mk(256, 1366, 'tall', 'gold', 51, { cells: 15 }), mk(256, 1366, 'tall', 'dawn', 52, { cells: 15 })],
      roseEast: mk(768, 768, 'rose', 'blue', 53, { cells: 44 }),
      roseWest: mk(768, 768, 'rose', 'amber', 54, { cells: 44 }),
      glory: mk(512, 810, 'lower', 'gold', 55, { white: 0.3, cells: 26 }),
      gloryHigh: mk(512, 938, 'upper', 'dawn', 56, { white: 0.35, cells: 30 }),
    };
    const EAST_INFO = [
      'Windows of the Nativity side',
      'The east windows are blues and greens: cool morning light for the side that tells of the birth of Christ. The glass is by the painter Joan Vila-Grau, begun in 1999: no figures, only colour, with the names of saints and shrines.',
    ];
    const WEST_INFO = [
      'Windows of the Passion side',
      'The west windows burn orange and red in the afternoon sun, on the side of the Passion. Gaudí asked for the strongest colour low down and almost clear glass high up, so that the vaults stay bright.',
    ];
    const HIGH_INFO = [
      'The high windows',
      'Gaudí wanted the upper windows nearly colourless. Light from them falls on the vaults and the tops of the columns, so the ceiling glows while the colour stays down among the people.',
    ];
    for (const s of [-1, 1]) {
      const low = s > 0 ? GLASS.eastLow : GLASS.westLow, up = s > 0 ? GLASS.eastUp : GLASS.westUp;
      const high = s > 0 ? GLASS.eastHigh : GLASS.westHigh;
      const info = s > 0 ? EAST_INFO : WEST_INFO;
      const face = s > 0 ? E : W;
      for (let k = 0; k < 6; k++) {
        const z = 15 + M * (k + 0.5);
        tag(quad(6, 9.5, low[k], s * 22.42, 8.75, z, face), ...info); // below the choir gallery
        tag(quad(6, 11, up[k], s * 22.42, 22.5, z, face), ...info); // above it
        tag(quad(4.6, 10.5, high[k % 2], s * 7.42, 37.6, z, face), ...HIGH_INFO);
      }
      // transept: lancets and a rose over the door, and a clerestory
      const rose = quad(11, 11, s > 0 ? GLASS.roseEast : GLASS.roseWest, s * 29.92, 31, 0, face);
      tag(
        rose, s > 0 ? 'Rose of the Nativity transept' : 'Rose of the Passion transept',
        s > 0
          ? 'Above the door to the Nativity façade. Visitors usually enter the church through this side.'
          : 'Above the door to the Passion façade, facing the setting sun.'
      );
      for (const z of [-9.5, 9.5]) {
        tag(quad(5.4, 8.6, low[z > 0 ? 1 : 2], s * 29.92, 8.3, z, face), ...info);
        tag(quad(5.4, 9.9, up[z > 0 ? 2 : 3], s * 29.92, 19.6, z, face), ...info);
      }
      for (const x of [11.25, 18.75, 26.25]) {
        tag(quad(4.6, 10.5, high[0], s * x, 37.6, 7.42, S), ...HIGH_INFO);
        tag(quad(4.6, 10.5, high[1], s * x, 37.6, -7.42, N), ...HIGH_INFO);
      }
      quad(3.6, 30, GLASS.apse[1], s * 7.42, 50, -11.25, face);
      for (const x of [11.25, 18.75]) {
        quad(5.4, 8.6, GLASS.glory, s * x, 8.3, 59.92, S);
        quad(5.4, 9.9, GLASS.gloryHigh, s * x, 22, 59.92, S);
      }
    }
    tag(
      quad(9, 16.5, GLASS.gloryHigh, 0, 30, 59.92, S),
      'The Glory end',
      'The main entrance will be here, through the Glory façade, which is still being built in 2026. Its windows are the palest in the church.'
    );
    for (let k = 0; k < 7; k++) {
      const th = Math.PI / 2 + ((k + 0.5) * Math.PI) / 7;
      const sx = Math.sin(th), cz = Math.cos(th);
      tag(
        quad(3.5, 31, GLASS.apse[k % 2], APSE.x + sx * 7.42, 50.5, APSE.z + cz * 7.42, th + Math.PI),
        'Windows of the apse',
        'Seven tall windows ring the sanctuary, in golds and pale blues, lighting the altar from above.'
      );
      const lowTex = k < 3 ? GLASS.eastLow[k] : k > 3 ? GLASS.westLow[k - 1] : GLASS.glory;
      tag(
        quad(4.6, 7.3, lowTex, APSE.x + sx * 18.42, 9, APSE.z + cz * 18.42, th + Math.PI),
        'Chapels of the apse',
        'Seven chapels open off the ambulatory. This is the oldest part of the church above ground: Gaudí finished these walls in 1894. The crypt, where he is buried, lies beneath your feet.'
      );
    }

    /* columns */
    const colliders = [];
    {
      const place = { sandstone: [], granite: [], basalt: [], porphyry: [], slim: [] };
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          place.porphyry.push([sx * 7.5, sz * 7.5, 0]);
          place.basalt.push([sx * 15, sz * 7.5, 0]);
          place.granite.push([sx * 22.5, sz * 7.5, (-sz * Math.PI) / 2]);
        }
        place.basalt.push([sx * 7.5, 15, 0], [sx * 7.5, -15, 0]);
        place.sandstone.push([sx * 15, -15, 0]);
        for (let z = 15; z < 59; z += M) place.sandstone.push([sx * 15, z, 0]);
        for (let z = 22.5; z < 59; z += M) place.granite.push([sx * 7.5, z, sx > 0 ? 0 : Math.PI]);
      }
      for (let k = 1; k <= 6; k++) {
        const th = Math.PI / 2 + (k * Math.PI) / 7;
        place.slim.push([APSE.x + Math.sin(th) * 7.5, APSE.z + Math.cos(th) * 7.5, 0]);
      }
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false });
      const crownMat = new THREE.MeshStandardMaterial({
        map: stoneTexture(PALE, [[196, 184, 160], [238, 230, 214]], 39, 1500), vertexColors: true, roughness: 0.75,
      });
      const m4 = new THREE.Matrix4();
      let n = 0;
      for (const [name, spots] of Object.entries(place)) {
        const type = COLUMN_TYPES[name];
        const tex = stoneTexture(type.base, type.specks, 40 + n++, name === 'sandstone' || name === 'slim' ? 1800 : 5200);
        const polished = name === 'porphyry' || name === 'basalt';
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: polished ? 0.34 : 0.62 });
        const geo = columnGeometry(type);
        const mesh = new THREE.InstancedMesh(geo.trunk, mat, spots.length);
        const crown = new THREE.InstancedMesh(geo.crown, crownMat, spots.length);
        const lamps = new THREE.InstancedMesh(lampGeometry(type), lampMat, spots.length);
        spots.forEach(([x, z, ry], i) => {
          // the steps of the sanctuary rise under the columns nearest the altar
          m4.makeRotationY(ry).setPosition(x, 0, z);
          mesh.setMatrixAt(i, m4);
          crown.setMatrixAt(i, m4);
          lamps.setMatrixAt(i, m4);
          colliders.push({ x, z, r: type.R * 1.15 + 0.38 });
        });
        mesh.frustumCulled = crown.frustumCulled = lamps.frustumCulled = false;
        scene.add(mesh, crown, lamps);
        tag(mesh, type.title, type.text);
        tag(crown, type.title, type.text);
      }
    }

    /* galleries for the choirs */
    {
      const slabMat = stoneMat(4, 4);
      const rail = balustradeTexture();
      const railMat = (len) => {
        const t = rail.clone();
        t.repeat.set(len / 3.2, 1);
        t.needsUpdate = true;
        return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
      };
      const info = [
        'Choir galleries',
        'Galleries run along both aisles and across the entrance, 15 m up, with room for about a thousand singers. Gaudí designed the whole nave as an instrument for voices.',
      ];
      for (const s of [-1, 1]) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 45), slabMat);
        slab.position.set(s * 20.4, 14.6, 37.5);
        scene.add(slab);
        tag(slab, ...info);
        quad(45, 1.25, railMat(45), s * 18.35, 15.45, 37.5, s > 0 ? E : W);
      }
      const end = new THREE.Mesh(new THREE.BoxGeometry(36.6, 0.5, 4.2), slabMat);
      end.position.set(0, 14.6, 57.9);
      scene.add(end);
      tag(end, ...info);
      quad(36.6, 1.25, railMat(36.6), 0, 15.45, 55.85, S);
    }

    /* doors */
    {
      const door = (kind, w, h, x, z, ry, title, text) => {
        const mat = new THREE.MeshStandardMaterial({ map: doorTexture(kind), roughness: 0.42, metalness: 0.75 });
        const m = quad(w, h, mat, x, h / 2, z, ry);
        const frame = quad(w + 1.2, h + 0.8, new THREE.MeshStandardMaterial({ color: 0xb9ad95, roughness: 0.9 }), x, (h + 0.8) / 2, z, ry);
        frame.translateZ(-0.03);
        m.translateZ(0.03);
        tag(m, title, text);
      };
      door('glory', 5.4, 7.4, 0, 59.9, S, 'Doors of the Glory façade',
        'Bronze doors by Josep Maria Subirachs, cast with the Lord’s Prayer in Catalan. The words “give us this day our daily bread” are repeated on them in fifty languages.');
      for (const s of [-1, 1]) door('glory', 3, 5, s * 11.25, 59.9, S, 'Doors of the Glory façade', 'Seven doors are planned for the main façade, one for each sacrament.');
      door('nativity', 4.4, 6, 29.9, 0, E, 'Doors of the Nativity façade',
        'Green bronze doors by the Japanese sculptor Etsuro Sotoo, covered in ivy, flowers and small insects.');
      door('passion', 4.4, 6, -29.9, 0, W, 'Doors of the Passion façade',
        'Bronze doors by Subirachs, covered edge to edge with the text of the Passion from the Gospels. A few words are picked out in gold.');
    }

    /* the sanctuary */
    const obstacles = []; // rectangles you cannot walk through: {x0, x1, z0, z1}
    {
      const stepMat = new THREE.MeshStandardMaterial({ color: 0xd9d0bd, roughness: 0.5 });
      for (let k = 0; k < 5; k++) {
        const step = new THREE.Mesh(new THREE.CylinderGeometry(11.5 - k * 0.4, 11.5 - k * 0.4, 0.3, 64), stepMat);
        step.position.set(APSE.x, 0.15 + k * 0.3, APSE.z);
        scene.add(step);
      }
      const P = 1.5; // height of the sanctuary floor
      const porphyry = COLUMN_TYPES.porphyry;
      const altar = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.05, 1.4),
        new THREE.MeshStandardMaterial({ map: stoneTexture(porphyry.base, porphyry.specks, 91, 9000), roughness: 0.28 })
      );
      altar.position.set(0, P + 0.525, -12);
      scene.add(altar);
      obstacles.push({ x0: -1.9, x1: 1.9, z0: -12.95, z1: -11.05 });
      tag(altar, 'The altar', 'A single block of porphyry, three metres long, consecrated by Pope Benedict XVI on 7 November 2010.');

      // the baldachin: a seven-sided canopy hung over the altar
      const canopyInfo = [
        'The baldachin',
        'A seven-sided canopy hangs over the altar, after the one Gaudí made for Mallorca cathedral. Its fifty lamps, with vines and ears of wheat, stand for the Eucharist; the crucifix hangs beneath.',
      ];
      const cloth = new THREE.MeshStandardMaterial({ color: 0xdcb65c, emissive: 0x4a3410, roughness: 0.8, side: THREE.DoubleSide });
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.75, 7, 1, true), cloth);
      rim.position.set(0, P + 7.2, -12);
      const top = new THREE.Mesh(new THREE.CircleGeometry(3.1, 7), new THREE.MeshStandardMaterial({ color: 0xf2e6c4, emissive: 0x7a6436, side: THREE.DoubleSide }));
      top.rotation.x = Math.PI / 2;
      top.rotation.z = Math.PI / 2;
      top.position.set(0, P + 7.57, -12);
      scene.add(rim, top);
      tag(rim, ...canopyInfo);
      tag(top, ...canopyInfo);
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9b0, toneMapped: false }), 50);
      const grapes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshStandardMaterial({ color: 0x5a2d6a, roughness: 0.5 }), 84);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 50; i++) {
        const a = (i / 50) * Math.PI * 2;
        m4.makeTranslation(Math.cos(a) * 3.0, P + 6.7 - 0.12 * Math.abs(Math.sin(a * 3.5)), -12 + Math.sin(a) * 3.0);
        bulbs.setMatrixAt(i, m4);
      }
      const r = mulberry32(50);
      for (let i = 0; i < 84; i++) {
        const a = (Math.floor(i / 12) / 7) * Math.PI * 2 + Math.PI / 7;
        const k = i % 12;
        m4.makeTranslation(
          Math.cos(a) * 3.1 + (r() - 0.5) * 0.2, P + 6.6 - Math.floor(k / 3) * 0.12 - r() * 0.05, -12 + Math.sin(a) * 3.1 + (r() - 0.5) * 0.2
        );
        grapes.setMatrixAt(i, m4);
      }
      scene.add(bulbs, grapes);
      const wood = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.7 });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.1), wood);
      post.position.set(0, P + 4.5, -12);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.1), wood);
      beam.position.set(0, P + 5.2, -12);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, 0.16), new THREE.MeshStandardMaterial({ color: 0xd9c8ac, roughness: 0.7 }));
      body.position.set(0, P + 4.5, -11.9);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.13, 0.13), body.material);
      arms.position.set(0, P + 5.12, -11.9);
      scene.add(post, beam, body, arms);
      tag(post, ...canopyInfo);
      const cable = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.5 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.PI / 7;
        const g = strutGeometry(new V3(Math.cos(a) * 3.1, P + 7.6, -12 + Math.sin(a) * 3.1), new V3(Math.cos(a) * 1.2, 48, -12 + Math.sin(a) * 1.2), 0.02, 0.02, 4);
        scene.add(new THREE.Mesh(g, cable));
      }

      // the organ: two banks of pipes behind the altar
      const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.22, metalness: 0.95 });
      const pipes = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), metal, 60);
      const cases = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wood, 60);
      let i = 0;
      for (const s of [-1, 1]) {
        for (let k = 0; k < 30; k++) {
          const th = Math.PI - s * (0.22 + k * 0.03);
          const x = APSE.x + Math.sin(th) * 6.3, z = APSE.z + Math.cos(th) * 6.3;
          const h = 2.2 + 4.6 * Math.abs(Math.sin((k / 29) * Math.PI * 2.5)) + (k % 2) * 0.5;
          const rad = 0.06 + h * 0.014;
          m4.makeScale(rad, h, rad).setPosition(x, P + 2.2 + h / 2, z);
          pipes.setMatrixAt(i, m4);
          m4.makeRotationY(th).scale(new V3(0.36, 2.2, 0.9)).setPosition(x, P + 1.1, z);
          cases.setMatrixAt(i, m4);
          i++;
        }
        const mid = Math.PI - s * 0.65;
        colliders.push({ x: APSE.x + Math.sin(mid) * 6.3, z: APSE.z + Math.cos(mid) * 6.3, r: 2.4 });
      }
      scene.add(pipes, cases);
      tag(pipes, 'The organ', 'Installed in 2010 for the consecration, with 1,492 pipes. Because of the size of the nave, more organs are planned around the church, playable together from one console.');
    }

    /* seating in the nave: oak benches facing the altar */
    {
      const grain = woodTexture();
      const wood = new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.4, roughness: 0.52 });
      const rng = mulberry32(31);
      const b = (w, h, d, x, y, z, rx) => board(w, h, d, x, y, z, rng, rx);
      const LEAN = 0.2; // the back leans away from the sitter
      // No two faces may lie in the same plane, or they flicker against each
      // other: every long board runs a centimetre into the end panels, and
      // parts that meet overlap instead of ending flush.
      const LONG = 5.22;
      const parts = [
        b(LONG, 0.04, 0.21, 0, 0.45, -0.115), b(LONG, 0.04, 0.21, 0, 0.45, 0.105), // seat, two boards
        b(LONG, 0.07, 0.03, 0, 0.36, -0.2), // apron under the front edge
        b(LONG, 0.04, 0.07, 0, 0.955, 0.335), // top rail, under the caps of the end panels
        b(LONG, 0.02, 0.11, 0, 0.66, 0.37), // ledge for the row behind
        b(LONG, 0.045, 0.13, 0, 0.13, 0.5), // foot rail for the row behind
        b(LONG, 0.09, 0.03, 0, 0.2, 0.2), // stretcher
      ];
      for (const y of [0.6, 0.73, 0.86]) parts.push(b(LONG, 0.105, 0.028, 0, y, 0.225 + (y - 0.47) * LEAN, LEAN)); // back slats
      for (const x of [-2.625, 2.625]) {
        parts.push(b(0.05, 0.98, 0.68, x, 0.49, 0.1)); // end panels, as deep as the bench
        parts.push(b(0.09, 0.03, 0.72, x, 0.995, 0.1)); // and their caps
        parts.push(b(0.036, 0.125, 0.15, x, 0.0625, 0.512)); // they carry the foot rail
      }
      for (const x of [-0.88, 0.88]) parts.push(b(0.045, 0.445, 0.38, x, 0.2225, 0)); // supports, let into the seat
      const bench = mergeGeometries(parts);
      const rows = 28;
      const benches = new THREE.InstancedMesh(bench, wood, rows * 2);
      const m4 = new THREE.Matrix4();
      const tone = new THREE.Color();
      for (let k = 0; k < rows; k++)
        for (const s of [-1, 1]) {
          const i = k * 2 + (s > 0 ? 1 : 0);
          m4.makeTranslation(s * 3.55, 0, 19.5 + k * 1.1);
          benches.setMatrixAt(i, m4);
          // no two benches have aged quite alike
          benches.setColorAt(i, tone.setRGB(0.9 + rng() * 0.1, 0.87 + rng() * 0.1, 0.83 + rng() * 0.1));
        }
      scene.add(benches);
      for (const s of [-1, 1]) obstacles.push({ x0: s > 0 ? 0.85 : -6.25, x1: s > 0 ? 6.25 : -0.85, z0: 19.1, z1: 19.5 + rows * 1.1 });
    }

    /* light: soft daylight everywhere, a little colour near the glass. The sun itself comes further down. */
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 0.15));
    const lamp = (hex, intensity, x, y, z, reach = 0) => {
      const l = new THREE.PointLight(hex, intensity, reach, 1.5);
      l.position.set(x, y, z);
      scene.add(l);
    };
    for (const z of [22, 37.5, 53]) {
      lamp(0x3f8cff, 35, 19, 11, z, 34);
      lamp(0xff8a2a, 40, -19, 11, z, 34);
    }
    lamp(0x35c9a0, 30, 26, 20, 0, 36);
    lamp(0xff6a2a, 35, -26, 20, 0, 36);
    lamp(0xffe2a8, 100, 0, 40, -15); // the gold of the apse
    lamp(0xfff6e6, 90, 0, 46, 0);
    lamp(0xfff6e6, 80, 0, 36, 30);
    lamp(0xfff6e6, 65, 0, 30, 52);
    // reflections of the glass in polished stone and metal
    {
      // fromScene looks out from the origin, so lower the church around it for a moment
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.position.set(0, -16, -18);
      scene.updateMatrixWorld(true);
      scene.environment = pmrem.fromScene(scene, 0.03, 0.5, 300).texture;
      scene.position.set(0, 0, 0);
      scene.updateMatrixWorld(true);
      pmrem.dispose();
    }

    /* ---------- sunlight, shadow and light shafts ----------
     *
     * One sun, low in the east or the west. It is a spotlight set far away, so
     * its rays are nearly parallel. What it carries is a picture of the glass as
     * the sun sees it (black everywhere else), so light enters only through the
     * windows and takes their colour. Columns, galleries and benches cast
     * shadows into it. The same picture and the same shadow map are then
     * sampled along every line of sight to draw the shafts in the air.
     */
    const SUN_REACH = 260;
    const sun = new THREE.SpotLight(0xffffff, 26, 0, 0.31, 0, 0);
    const shadowSize = renderer.capabilities.maxTextureSize >= 8192 ? 4096 : 2048;
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.near = SUN_REACH - 90;
    sun.shadow.camera.far = SUN_REACH + 90;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.autoUpdate = false; // nothing in here moves: one shadow map per sun position
    sun.target.position.set(0, 22, 10);
    scene.add(sun, sun.target);

    // Daylight falling from the vaults: it gives everything a soft shadow of its
    // own, under the benches, the galleries and the canopy, even out of the sun.
    const sky = new THREE.DirectionalLight(0xfff3e0, 1.25);
    sky.position.set(0, 100, 26);
    sky.target.position.set(0, 0, 12);
    sky.castShadow = true;
    sky.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(sky.shadow.camera, { left: -36, right: 36, top: 54, bottom: -54, near: 10, far: 130 });
    sky.shadow.camera.updateProjectionMatrix();
    sky.shadow.bias = -0.0005;
    sky.shadow.normalBias = 0.04;
    sky.shadow.autoUpdate = false;
    sky.shadow.needsUpdate = true;
    scene.add(sky, sky.target);

    // Who casts and who receives. The room itself (walls, vaults) casts only with
    // the faces that look inward, so the sun passes the wall it enters through
    // and stops at the one it lands on.
    const glass = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const mat = o.material, type = o.geometry.type, par = o.geometry.parameters || {};
      if (mat.isMeshBasicMaterial) {
        if (mat.alphaTest > 0 && type === 'PlaneGeometry') glass.push(o);
        return;
      }
      o.receiveShadow = true;
      mat.envMapIntensity = 0.35; // reflections stay, but they must not fill in the shadows
      if (type === 'PlaneGeometry' || type === 'RingGeometry' || type === 'CircleGeometry') {
        if (mat.side === THREE.DoubleSide) {
          o.castShadow = true;
          mat.shadowSide = THREE.FrontSide;
        }
      } else if (type === 'CylinderGeometry' && par.openEnded && par.radiusTop > 7) {
        o.castShadow = true; // the curved walls of the apse
        mat.shadowSide = THREE.BackSide;
      } else if (type !== 'LatheGeometry') {
        o.castShadow = true;
      }
    });

    // full-screen passes
    const fsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const fsScene = new THREE.Scene();
    const fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    fsMesh.frustumCulled = false;
    fsScene.add(fsMesh);
    const FS_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const fsMaterial = (fragmentShader, uniforms, extra) =>
      new THREE.ShaderMaterial(Object.assign({ vertexShader: FS_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false }, extra));
    const pass = (material, target) => {
      fsMesh.material = material;
      renderer.setRenderTarget(target);
      renderer.render(fsScene, fsCamera);
    };

    // the glass as the sun sees it, softened as sunlight is after thirty metres of air
    const floatTarget = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    const cookieRaw = floatTarget(2048, 2048);
    const cookie = floatTarget(1024, 1024);
    const cookieScene = new THREE.Scene();
    cookieScene.background = new THREE.Color(0x000000);
    const cookieMats = new Map();
    const cookieMat = (m) => {
      if (!cookieMats.has(m)) {
        const c = m.clone();
        c.side = THREE.DoubleSide;
        cookieMats.set(m, c);
      }
      return cookieMats.get(m);
    };
    const softenMat = fsMaterial(
      `uniform sampler2D tMap; uniform vec2 texel; uniform float uLift, uSaturation; varying vec2 vUv;
      void main() {
        vec3 sum = vec3(0.0); float total = 0.0;
        for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) {
          float w = exp(-float(i * i + j * j) / 5.0);
          sum += texture2D(tMap, vUv + vec2(float(i), float(j)) * texel * 1.25).rgb * w;
          total += w;
        }
        // glass eats most of the light; lift what is left, and keep its colour strong
        vec3 c = pow(sum / total, vec3(uLift));
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(max(mix(vec3(luma), c, uSaturation), 0.0), 1.0);
      }`,
      {
        tMap: { value: cookieRaw.texture }, texel: { value: new THREE.Vector2(1 / 2048, 1 / 2048) },
        uLift: { value: 0.9 }, uSaturation: { value: 1.9 },
      }
    );
    sun.map = cookie.texture;

    const sunDir = new V3(), travel = new V3(), facing = new V3();
    let sunMode = '';
    function setSun(mode) {
      if (mode === sunMode) return;
      sunMode = mode;
      const morning = mode === 'morning';
      sunDir.set(morning ? 1 : -1, 0.6, 0.3).normalize();
      travel.copy(sunDir).negate();
      sun.color.set(morning ? 0xfff6ea : 0xffe8cc);
      sun.position.copy(sun.target.position).addScaledVector(sunDir, SUN_REACH);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      // only the windows that face this sun let it in
      cookieScene.clear();
      for (const g of glass) {
        facing.set(0, 0, 1).transformDirection(g.matrixWorld);
        if (facing.dot(travel) < 0.12) continue;
        const m = new THREE.Mesh(g.geometry, cookieMat(g.material));
        m.matrixAutoUpdate = false;
        m.matrix.copy(g.matrixWorld);
        m.matrixWorld.copy(g.matrixWorld);
        cookieScene.add(m);
      }
      renderer.setRenderTarget(cookieRaw);
      renderer.render(cookieScene, sun.shadow.camera);
      pass(softenMat, cookie);
      renderer.setRenderTarget(null);
      sun.shadow.needsUpdate = true;
    }

    // light shafts: march each line of sight through the sun's beam
    const depthTarget = new THREE.WebGLRenderTarget(2, 2, { depthTexture: new THREE.DepthTexture(2, 2) });
    depthTarget.texture.minFilter = depthTarget.texture.magFilter = THREE.NearestFilter;
    const shaftTarget = floatTarget(2, 2);
    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    const marchMat = fsMaterial(
      `#include <packing>
      uniform sampler2D tDepth, tCookie, tShadow;
      uniform mat4 uProjInv, uCamWorld, uSunMatrix;
      uniform vec3 uCamPos, uTravel, uColor;
      uniform float uDensity, uTime;
      varying vec2 vUv;
      const int STEPS = 36;
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        float depth = texture2D(tDepth, vUv).x;
        vec4 view = uProjInv * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec3 world = (uCamWorld * vec4(view.xyz / view.w, 1.0)).xyz;
        vec3 ray = world - uCamPos;
        float len = length(ray);
        vec3 dir = ray / len;
        len = min(len, 120.0);
        float stepLen = len / float(STEPS);
        float t = stepLen * ign(gl_FragCoord.xy + uTime);
        vec3 sum = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          vec4 sc = uSunMatrix * vec4(uCamPos + dir * t, 1.0);
          vec3 s = sc.xyz / sc.w;
          if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z > 0.0 && s.z < 1.0) {
            vec3 c = textureLod(tCookie, s.xy, 0.0).rgb;
            if (c.r + c.g + c.b > 0.003) sum += c * step(s.z - 0.0006, unpackRGBAToDepth(textureLod(tShadow, s.xy, 0.0)));
          }
          t += stepLen;
        }
        // dust scatters forward: shafts are brightest when you look towards the sun
        float g = 0.5, cosT = dot(uTravel, -dir);
        float phase = pow(1.0 + g * g, 1.5) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
        gl_FragColor = vec4(sum * stepLen * uDensity * min(phase, 3.0) * uColor, 1.0);
      }`,
      {
        tDepth: { value: depthTarget.depthTexture }, tCookie: { value: cookie.texture }, tShadow: { value: null },
        uProjInv: { value: camera.projectionMatrixInverse }, uCamWorld: { value: camera.matrixWorld },
        uSunMatrix: { value: sun.shadow.matrix }, uCamPos: { value: camera.position }, uTravel: { value: travel },
        uColor: { value: sun.color }, uDensity: { value: 0.022 }, uTime: { value: 0 },
      }
    );
    // laid over the finished picture as light: it can brighten, never darken
    const overlayMat = fsMaterial(
      `uniform sampler2D tShafts; uniform vec2 texel; varying vec2 vUv;
      void main() {
        vec3 sum = vec3(0.0);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
          sum += texture2D(tShafts, vUv + vec2(float(i), float(j)) * texel * 1.2).rgb * (i == 0 && j == 0 ? 4.0 : (i == 0 || j == 0 ? 2.0 : 1.0));
        vec3 c = 1.0 - exp(-sum / 16.0);
        gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
      }`,
      { tShafts: { value: shaftTarget.texture }, texel: { value: new THREE.Vector2(0.5, 0.5) } },
      { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }
    );

    const light = { shafts: true, sun, march: marchMat.uniforms, soften: softenMat.uniforms };
    const bufferSize = new THREE.Vector2();
    function render(time) {
      if (!sunMode) setSun('afternoon');
      if (!light.shafts || !sun.shadow.map) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera); // this also draws the shadow map the first time round
        return;
      }
      renderer.getDrawingBufferSize(bufferSize);
      const w = Math.max(2, Math.floor(bufferSize.x / 2)), h = Math.max(2, Math.floor(bufferSize.y / 2));
      if (depthTarget.width !== w || depthTarget.height !== h) {
        depthTarget.setSize(w, h);
        shaftTarget.setSize(w, h);
        overlayMat.uniforms.texel.value.set(1 / w, 1 / h);
      }
      // 1. how far each line of sight runs before it meets stone
      scene.overrideMaterial = depthOnly;
      renderer.setRenderTarget(depthTarget);
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      // 2. the light gathered along it
      marchMat.uniforms.tShadow.value = sun.shadow.map.texture;
      pass(marchMat, shaftTarget);
      // 3. the church itself, then the shafts over it
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      renderer.autoClear = false;
      pass(overlayMat, null);
      renderer.autoClear = true;
    }

    /* ---------- walking ---------- */

    const me = { x: 0, z: 55.5, y: EYE, yaw: 0, pitch: 0.12, fov: 72 };
    const keys = new Set();
    const stick = { x: 0, y: 0 };
    let active = false;

    const MARGIN = 0.45;
    function inside(x, z) {
      for (const o of obstacles) if (x > o.x0 - MARGIN && x < o.x1 + MARGIN && z > o.z0 - MARGIN && z < o.z1 + MARGIN) return false;
      if (z >= 15) return Math.abs(x) <= 22.5 - MARGIN && z <= 60 - MARGIN;
      if (z >= -15) return Math.abs(x) <= 30 - MARGIN;
      return Math.hypot(x - APSE.x, z - APSE.z) <= 18.5 - MARGIN;
    }
    // the sanctuary is raised 1.5 m on five steps
    const floorAt = (x, z) => 1.5 * clamp((11.7 - Math.hypot(x - APSE.x, z - APSE.z)) / 2, 0, 1);

    function move(dx, dz) {
      let nx = me.x + dx, nz = me.z + dz;
      if (!inside(nx, nz)) {
        if (inside(nx, me.z)) nz = me.z;
        else if (inside(me.x, nz)) nx = me.x;
        else return;
      }
      for (const c of colliders) {
        const ox = nx - c.x, oz = nz - c.z;
        const d = Math.hypot(ox, oz);
        if (d < c.r && d > 1e-4) {
          const px = c.x + (ox / d) * c.r, pz = c.z + (oz / d) * c.r;
          if (inside(px, pz)) {
            nx = px;
            nz = pz;
          } else return;
        }
      }
      me.x = nx;
      me.z = nz;
    }

    function update(dt) {
      const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
      me.yaw += turn * dt * 1.7;
      let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y;
      let s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stick.x;
      const len = Math.hypot(f, s);
      if (len > 0.01) {
        const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 11 : 4.6) * Math.min(1, len);
        f /= len;
        s /= len;
        const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
        // forward is (-sin, -cos); right is (cos, -sin)
        const dx = (-sin * f + cos * s) * speed * dt, dz = (-cos * f - sin * s) * speed * dt;
        const steps = Math.ceil(Math.hypot(dx, dz) / 0.3);
        for (let i = 0; i < steps; i++) move(dx / steps, dz / steps);
      }
      me.y = lerp(me.y, floorAt(me.x, me.z) + EYE, 1 - Math.exp(-dt * 12));
      camera.position.set(me.x, me.y, me.z);
      camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
      if (Math.abs(camera.fov - me.fov) > 0.01) {
        camera.fov = lerp(camera.fov, me.fov, 1 - Math.exp(-dt * 10));
        camera.updateProjectionMatrix();
      }
    }

    function zone() {
      const ax = Math.abs(me.x);
      const d = Math.hypot(me.x - APSE.x, me.z - APSE.z);
      if (d < 10.5) return 'The sanctuary';
      if (me.z < -15 || (me.z < -7.5 && ax < 18.5 && d > 10.5 && me.z < -12)) return 'Ambulatory';
      if (ax < 7.5 && Math.abs(me.z) < 7.5) return 'The crossing';
      if (me.z < 15) return ax < 7.5 ? 'The crossing' : me.x > 0 ? 'Nativity transept' : 'Passion transept';
      if (ax < 7.5) return 'Central nave';
      return me.x > 0 ? 'East aisles' : 'West aisles';
    }

    const raycaster = new THREE.Raycaster();
    raycaster.far = 90;
    const centre = new THREE.Vector2(0, 0);
    function lookingAt() {
      raycaster.setFromCamera(centre, camera);
      const hit = raycaster.intersectObjects(features, false)[0];
      return hit ? hit.object.userData.info : null;
    }

    /* input */
    const look = (dx, dy) => {
      me.yaw -= dx * 0.0023;
      me.pitch = clamp(me.pitch - dy * 0.0023, -1.45, 1.5);
    };
    document.addEventListener('mousemove', (e) => {
      if (active && document.pointerLockElement === canvas) look(e.movementX, e.movementY);
    });
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!active) return;
      if (e.pointerType === 'mouse' && canvas.requestPointerLock && document.pointerLockElement !== canvas) {
        const p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!active || !drag || drag.id !== e.pointerId || document.pointerLockElement === canvas) return;
      look((e.clientX - drag.x) * 1.6, (e.clientY - drag.y) * 1.6);
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    const drop = () => (drag = null);
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', drop);
    canvas.addEventListener('wheel', (e) => {
      if (!active) return;
      e.preventDefault();
      me.fov = clamp(me.fov + e.deltaY * 0.03, 22, 85);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!active) return;
      keys.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => keys.clear());

    return {
      scene, camera, me, stick, update, zone, lookingAt, render, setSun, light, exposure: 0.85,
      get sun() {
        return sunMode;
      },
      get locked() {
        return document.pointerLockElement === canvas;
      },
      enter() {
        active = true;
        Object.assign(me, { x: 0, z: 55.5, y: EYE, yaw: 0, pitch: 0.12, fov: 72 });
        camera.fov = 72;
        camera.updateProjectionMatrix();
        keys.clear();
      },
      exit() {
        active = false;
        keys.clear();
        stick.x = stick.y = 0;
        if (document.pointerLockElement === canvas) document.exitPointerLock();
      },
    };
  };
})();
