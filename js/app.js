/* Sagrada Família — scene, playback and interface. */
(function () {
  const SF = window.SF;
  const V3 = THREE.Vector3;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  function mulberry32(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- renderer and scene ---------- */

  const canvas = $('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (e) {
    $('fatal').hidden = false;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdde6ea, 700, 2400);
  {
    // sky dome: fog-coloured at the horizon so the ground fades into it
    const R = 5200;
    const geo = new THREE.SphereGeometry(R, 32, 16);
    const horizon = new THREE.Color(0xdde6ea), zenith = new THREE.Color(0x4f93d8), c = new THREE.Color();
    const cols = [];
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / R));
      c.copy(horizon).lerp(zenith, Math.pow(t, 0.42));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
    scene.background = horizon;
  }
  // the sky as glazed surfaces see it: mosaic, glass and gilding reflect this
  let skyEnv;
  {
    const geo = new THREE.SphereGeometry(40, 32, 16);
    const c = new THREE.Color(), cols = [];
    const horizon = new THREE.Color(0xe8eef0), zenith = new THREE.Color(0x4f93d8), ground = new THREE.Color(0x8f897c);
    const sunDir = new V3(260, 330, 190).normalize(), v = new V3();
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      if (v.y < 0) c.copy(ground);
      else c.copy(horizon).lerp(zenith, Math.pow(v.y, 0.42));
      const glow = Math.pow(Math.max(0, v.dot(sunDir)), 24); // a soft sun
      cols.push(c.r + glow * 2.2, c.g + glow * 2.0, c.b + glow * 1.6);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const sky = new THREE.Scene();
    sky.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pmrem = new THREE.PMREMGenerator(renderer);
    skyEnv = pmrem.fromScene(sky, 0.02).texture;
    pmrem.dispose();
    geo.dispose();
  }

  const camera = new THREE.PerspectiveCamera(38, 1, 2, 12000);

  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a7f6a, 1.35));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.set(260, 330, 190);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 50, far: 900 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.6;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);

  /* ---------- ground and city ---------- */

  const FIELD = new THREE.Color(0xa5a871);
  const STREET = new THREE.Color(0x8b8a86);
  const PAVING = new THREE.Color(0xc4bcae);
  const PARK = new THREE.Color(0x86a364);

  const groundMat = new THREE.MeshStandardMaterial({ color: FIELD.clone(), roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const PITCH = 140, BLOCK = 118, CHAMFER = 16;
  function chamferShape(size, ch) {
    const h = size / 2;
    const s = new THREE.Shape();
    s.moveTo(-h + ch, -h);
    s.lineTo(h - ch, -h);
    s.lineTo(h, -h + ch);
    s.lineTo(h, h - ch);
    s.lineTo(h - ch, h);
    s.lineTo(-h + ch, h);
    s.lineTo(-h, h - ch);
    s.lineTo(-h, -h + ch);
    s.closePath();
    return s;
  }
  const plotGeo = new THREE.ShapeGeometry(chamferShape(BLOCK, CHAMFER));
  plotGeo.rotateX(-Math.PI / 2);
  const rng = mulberry32(1882);
  const _m4 = new THREE.Matrix4();

  // geometry helpers for things coloured per vertex
  function tinted(geo, hex) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new THREE.Color(hex);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  function mergeTinted(list) {
    const pos = [], nor = [], col = [];
    for (const g of list) {
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      col.push(...g.attributes.color.array);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }

  // An Eixample block: a ring of separate buildings around a courtyard.
  const WALLS = [0xd8d0c2, 0xcdc4b4, 0xe2dacb, 0xc9bfae, 0xd9c9b0, 0xcfc8be, 0xe0cdb6, 0xc7b8a2];
  const ROOFS = [0xb98a72, 0xae8068, 0xc0957c, 0xa39d94, 0xb8b0a4, 0x9c7a66];
  function makeBlockGeometry(r) {
    const pos = [], nor = [], col = [];
    const wall = new THREE.Color(), roof = new THREE.Color();
    const pick = (list) => list[Math.floor(r() * list.length)];
    const addBox = (w, h, d, x, z, ry) => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, h / 2, z));
      wall.set(pick(WALLS)).offsetHSL(0, 0, (r() - 0.5) * 0.05);
      roof.set(pick(ROOFS));
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i += 3) {
        pos.push(P[i], P[i + 1], P[i + 2]);
        nor.push(N[i], N[i + 1], N[i + 2]);
        const c = N[i + 1] > 0.5 ? roof : wall;
        col.push(c.r, c.g, c.b);
      }
      g.dispose();
    };
    const SIDEWALK = 4.5;
    const half = BLOCK / 2 - SIDEWALK, D = 20, edge = BLOCK - 2 * CHAMFER - 4;
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
      const place = (w, h, d, lx, lz) => addBox(w, h, d, lx * ca + lz * sa, -lx * sa + lz * ca, a);
      let u = -edge / 2;
      while (u < edge / 2 - 0.5) {
        let w = 9 + r() * 9;
        if (u + w > edge / 2 - 7) w = edge / 2 - u;
        const h = 13 + r() * 10 + (r() < 0.12 ? 7 : 0);
        place(w, h, D, u + w / 2, half - D / 2);
        if (r() < 0.6) place(3, h + 2.6, 3.6, u + w / 2 + (r() - 0.5) * (w - 4), half - D / 2 - 2 - r() * 4); // stair hut
        u += w;
      }
      const ac = a + Math.PI / 4;
      const dist = (BLOCK / 2 - CHAMFER / 2) * Math.SQRT2 - SIDEWALK - D / 2;
      addBox(CHAMFER * Math.SQRT2 + 2, 15 + r() * 9, D, Math.sin(ac) * dist, Math.cos(ac) * dist, ac);
    }
    if (r() < 0.7) {
      const w = BLOCK - 2 * D - 8 - r() * 14;
      addBox(w, 3.5 + r() * 3, w, 0, 0, 0); // low workshops filling the courtyard
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  const blockGeos = Array.from({ length: 10 }, () => makeBlockGeometry(rng));
  const blockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

  const cityBlocks = [];
  const parks = [];
  const lots = []; // every plot near the church, for the street trees
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      const plotMat = new THREE.MeshStandardMaterial({ color: FIELD.clone(), roughness: 1 });
      const plot = new THREE.Mesh(plotGeo, plotMat);
      plot.position.set(i * PITCH, 0.06, j * PITCH);
      plot.receiveShadow = true;
      scene.add(plot);
      const ring = Math.max(Math.abs(i), Math.abs(j));
      if (ring === 0) {
        plotMat.color.set(0xbfb196); // the building site itself
        lots.push({ x: 0, z: 0, year: 1922 });
        continue;
      }
      if (j === 0 && ring === 1) {
        // Plaça de Gaudí (east) and Plaça de la Sagrada Família (west)
        const park = { x: i * PITCH, z: 0, plotMat, year: i > 0 ? 1981 : 1928, pond: i > 0 };
        parks.push(park);
        lots.push({ x: park.x, z: 0, year: park.year - 6 });
        continue;
      }
      const year = 1898 + rng() * 52 + (ring === 1 ? 14 : 0);
      const mesh = new THREE.Mesh(blockGeos[Math.floor(rng() * blockGeos.length)], blockMat);
      mesh.position.set(i * PITCH, 0, j * PITCH);
      mesh.rotation.y = (Math.floor(rng() * 4) * Math.PI) / 2;
      mesh.castShadow = ring <= 2;
      mesh.receiveShadow = true;
      scene.add(mesh);
      cityBlocks.push({ mesh, plotMat, year });
      if (ring <= 2) lots.push({ x: i * PITCH, z: j * PITCH, year: year + 6 });
    }
  }

  // Trees: instanced, each growing in from its own planting year.
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  function makeForest(geo, spots) {
    const mesh = new THREE.InstancedMesh(geo, treeMat, spots.length);
    mesh.castShadow = true;
    scene.add(mesh);
    let last = -99;
    return (year) => {
      if (Math.abs(year - last) < 0.2) return;
      last = year;
      spots.forEach((t, i) => {
        const s = t.s * smooth(clamp((year - t.year) / 10, 0, 1));
        _m4.makeScale(s, s, s).setPosition(t.x, 0, t.z);
        mesh.setMatrixAt(i, _m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
  }
  const trunk = (h) => tinted(new THREE.CylinderGeometry(0.35, 0.5, h, 5).translate(0, h / 2, 0), 0x6d5a45);
  const pineGeo = mergeTinted([trunk(3), tinted(new THREE.ConeGeometry(3.4, 10, 6).translate(0, 7.5, 0), 0x4f7f45)]);
  const planeTreeGeo = mergeTinted([trunk(4.5), tinted(new THREE.IcosahedronGeometry(3.1, 0).translate(0, 6.6, 0), 0x6f9a52)]);

  const parkSpots = [];
  parks.forEach((p) => {
    if (p.pond) {
      const pond = new THREE.Mesh(
        new THREE.CircleGeometry(21, 28),
        new THREE.MeshStandardMaterial({ color: 0x5e93b0, roughness: 0.25 })
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(p.x - 8, 0.12, p.z);
      pond.scale.set(1, 1.5, 1);
      scene.add(pond);
      p.pondMesh = pond;
    }
    let placed = 0;
    while (placed < 46) {
      const x = (rng() - 0.5) * (BLOCK - 22);
      const z = (rng() - 0.5) * (BLOCK - 22);
      if (p.pond && Math.hypot((x + 8) / 25, z / 36) < 1) continue;
      parkSpots.push({ x: p.x + x, z: p.z + z, s: 0.7 + rng() * 0.6, year: p.year + rng() * 6 });
      placed++;
    }
  });
  const streetSpots = [];
  for (const lot of lots) {
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let k = -2; k <= 2; k++) {
        const lx = k * 17, lz = BLOCK / 2 - 2;
        streetSpots.push({
          x: lot.x + lx * ca + lz * sa, z: lot.z - lx * sa + lz * ca,
          s: 0.75 + rng() * 0.4, year: lot.year + rng() * 8,
        });
      }
    }
  }
  const updateParkTrees = makeForest(pineGeo, parkSpots);
  const updateStreetTrees = makeForest(planeTreeGeo, streetSpots);

  function updateCity(year) {
    groundMat.color.copy(FIELD).lerp(STREET, smooth(clamp((year - 1895) / 70, 0, 1)));
    for (const b of cityBlocks) {
      const t = smooth(clamp((year - b.year) / 7, 0, 1));
      b.mesh.visible = t > 0;
      b.mesh.scale.y = Math.max(0.001, t);
      b.plotMat.color.copy(FIELD).lerp(PAVING, clamp((year - b.year + 3) / 4, 0, 1));
    }
    for (const p of parks) {
      const t = clamp((year - p.year + 2) / 4, 0, 1);
      p.plotMat.color.copy(FIELD).lerp(PARK, t);
      if (p.pondMesh) p.pondMesh.visible = year >= p.year;
    }
    updateParkTrees(year);
    updateStreetTrees(year);
  }

  /* ---------- the basilica ---------- */

  const building = new THREE.Group();
  building.position.z = -6;
  scene.add(building);
  const BZ = building.position.z;

  const PLANNED_TINT = new THREE.Color(0xa9c8ea);

  // Adds world-space surface detail to a standard material without textures or UVs.
  function addSurfaceDetail(material, fragmentBody) {
    material.onBeforeCompile = (shader) => {
      const varyings = '\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\n';
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>' + varyings)
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * normal);'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>' + varyings + 'float sfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
            'float sfNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);' +
            ' return mix(mix(sfHash(i), sfHash(i + vec2(1.0, 0.0)), f.x), mix(sfHash(i + vec2(0.0, 1.0)), sfHash(i + vec2(1.0, 1.0)), f.x), f.y); }\n'
        )
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + fragmentBody);
    };
    material.customProgramCacheKey = () => fragmentBody;
  }
  // Ashlar: staggered courses with mortar joints up close, stone-to-stone colour variation further out.
  const MASONRY = `{
    float dist = length(vWPos - cameraPosition);
    float isWall = 1.0 - smoothstep(0.55, 0.8, abs(vWNrm.y));
    float row = floor(vWPos.y / 0.9);
    float u = (vWPos.x + vWPos.z * 0.97) / 1.8 + 0.5 * mod(row, 2.0);
    vec2 f = vec2(fract(u), fract(vWPos.y / 0.9));
    float joint = max(1.0 - smoothstep(0.0, 0.05, f.x), 1.0 - smoothstep(0.0, 0.09, f.y));
    float tone = sfHash(vec2(floor(u), row)) - 0.5;
    float nearFade = 1.0 - smoothstep(70.0, 260.0, dist);
    float farFade = 1.0 - smoothstep(250.0, 800.0, dist);
    diffuseColor.rgb *= 1.0 + isWall * (tone * 0.17 * farFade - joint * 0.2 * nearFade);
    // weathering: rain streaks down the walls, uneven patches, and soot near the street
    float along = vWPos.x + vWPos.z * 0.97;
    float streak = sfNoise(vec2(along * 0.45, vWPos.y * 0.035)) * 0.6 + sfNoise(vec2(along * 1.7, vWPos.y * 0.09)) * 0.4;
    float patchy = sfNoise(vWPos.xz * 0.07 + vWPos.y * 0.05);
    float weather = smoothstep(0.45, 0.85, streak) * 0.15 + (patchy - 0.5) * 0.12 + 0.1 * (1.0 - smoothstep(0.0, 9.0, vWPos.y));
    diffuseColor.rgb *= 1.0 - isWall * weather * (1.0 - smoothstep(500.0, 1200.0, dist));
  }`;
  // Rows of windows and ground-floor shopfronts on the city's buildings.
  const WINDOWS = `{
    float dist = length(vWPos - cameraPosition);
    float isWall = step(abs(vWNrm.y), 0.5);
    float u = dot(vWPos.xz, normalize(vec2(-vWNrm.z, vWNrm.x) + 1e-5));
    vec2 g = vec2(u / 2.9, vWPos.y / 3.3);
    vec2 f = fract(g);
    vec2 w = fwidth(g) * 0.75;
    float win = smoothstep(0.27 - w.x, 0.27 + w.x, f.x) * (1.0 - smoothstep(0.73 - w.x, 0.73 + w.x, f.x))
              * smoothstep(0.28 - w.y, 0.28 + w.y, f.y) * (1.0 - smoothstep(0.84 - w.y, 0.84 + w.y, f.y));
    float upper = step(3.3, vWPos.y);
    float shop = (1.0 - upper) * smoothstep(0.1 - w.x, 0.1 + w.x, f.x) * (1.0 - smoothstep(0.9 - w.x, 0.9 + w.x, f.x))
               * step(0.25, f.y) * step(f.y, 0.88);
    float lit = step(0.9, sfHash(floor(g) + 3.0));
    float fade = 1.0 - smoothstep(300.0, 900.0, dist);
    vec3 glass = mix(vec3(0.14, 0.17, 0.21), vec3(0.42, 0.40, 0.33), lit);
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, isWall * fade * 0.85 * max(win * upper, shop));
  }`;
  function makeMaterial(key, plane, planned) {
    const def = SF.palette[key];
    const m = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: def.rough === undefined ? 0.92 : def.rough,
      emissive: def.emissive || 0x000000,
      emissiveIntensity: def.emissiveIntensity === undefined ? 0.45 : def.emissiveIntensity,
      side: THREE.DoubleSide,
      clippingPlanes: [plane],
      clipShadows: true,
    });
    if (def.rough !== undefined && def.rough <= 0.45) {
      // glazed mosaic, glass and gilding catch the sky
      m.envMap = skyEnv;
      m.envMapIntensity = /^glass/.test(key) ? 0.7 : 0.45;
      if (/^mosaic|^cross$/.test(key)) m.metalness = 0.2;
    }
    if (planned) m.color.lerp(PLANNED_TINT, 0.55);
    if (/^stone|^brick/.test(key)) addSurfaceDetail(m, MASONRY);
    return m;
  }

  addSurfaceDetail(blockMat, WINDOWS);

  // Scaffolding: a lattice that hugs the growing edge of each part.
  function cylLattice(seg, levels) {
    const p = [];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const x0 = Math.cos(a0), z0 = Math.sin(a0), x1 = Math.cos(a1), z1 = Math.sin(a1);
      p.push(x0, 0, z0, x0, 1, z0);
      for (let l = 0; l <= levels; l++) p.push(x0, l / levels, z0, x1, l / levels, z1);
      for (let l = 0; l < levels; l++) p.push(x0, l / levels, z0, x1, (l + 1) / levels, z1);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }
  function boxLattice(w, d, levels) {
    const hw = w / 2, hd = d / 2;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const ring = [];
    for (let c = 0; c < 4; c++) {
      const [ax, az] = corners[c], [bx, bz] = corners[(c + 1) % 4];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 4.5));
      for (let i = 0; i < n; i++) ring.push([lerp(ax, bx, i / n), lerp(az, bz, i / n)]);
    }
    const p = [];
    ring.forEach(([x0, z0], i) => {
      const [x1, z1] = ring[(i + 1) % ring.length];
      p.push(x0, 0, z0, x0, 1, z0);
      for (let l = 0; l <= levels; l++) p.push(x0, l / levels, z0, x1, l / levels, z1);
      for (let l = 0; l < levels; l++) p.push(x0, l / levels, z0, x1, (l + 1) / levels, z1);
    });
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }
  const timberMat = new THREE.LineBasicMaterial({ color: 0x5e4226 });
  const steelMat = new THREE.LineBasicMaterial({ color: 0x59636b });
  const nettingMat = new THREE.MeshBasicMaterial({
    color: 0x9fc4b8, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false,
  });
  const unitCylLattice = cylLattice(12, 3);
  const unitCylNet = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  unitCylNet.translate(0, 0.5, 0);

  const defs = SF.buildParts();
  const parts = SF.schedule.map((s) => {
    const d = defs[s.id];
    const plane = new THREE.Plane(new V3(0, -1, 0), 0);
    const group = new THREE.Group();
    const mats = {};
    const bbox = new THREE.Box3();
    for (const [key, geo] of d.geometries) {
      mats[key] = makeMaterial(key, plane, s.planned);
      const mesh = new THREE.Mesh(geo, mats[key]);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      geo.computeBoundingBox();
      bbox.union(geo.boundingBox);
    }
    building.add(group);

    const modern = s.keys[0][0] >= 1950;
    const scaffold = new THREE.Group();
    const size = bbox.getSize(new V3());
    const centre = bbox.getCenter(new V3());
    if (d.tower) {
      scaffold.add(new THREE.LineSegments(unitCylLattice, modern ? steelMat : timberMat));
      if (modern) scaffold.add(new THREE.Mesh(unitCylNet, nettingMat));
      scaffold.position.set(d.tower.x, 0, d.tower.z);
    } else {
      const w = size.x + 3, dd = size.z + 3;
      scaffold.add(new THREE.LineSegments(boxLattice(w, dd, 3), modern ? steelMat : timberMat));
      if (modern) {
        const net = new THREE.BoxGeometry(w, 1, dd);
        net.setIndex(Array.from(net.index.array).filter((_, i) => i < 12 || i >= 24)); // drop top and bottom
        net.translate(0, 0.5, 0);
        scaffold.add(new THREE.Mesh(net, nettingMat));
      }
      scaffold.position.set(centre.x, 0, centre.z);
    }
    scaffold.visible = false;
    building.add(scaffold);

    return {
      ...s, plane, group, mats, scaffold, tower: d.tower,
      yMin: bbox.min.y, yMax: bbox.max.y,
      scaffoldH: Math.min(10, (bbox.max.y - bbox.min.y) * 0.6),
      progress: -1, top: 0,
    };
  });
  const partById = Object.fromEntries(parts.map((p) => [p.id, p]));

  const BRICK = new THREE.Color(SF.palette.brick.color);
  const TILE = new THREE.Color(SF.palette.roofTile.color);
  const CHARRED = new THREE.Color(0x2b2622);

  function updateParts(year) {
    let highest = 0;
    for (const p of parts) {
      const prog = SF.progressAt(p.keys, year);
      p.progress = prog;
      p.group.visible = prog > 0;
      const building_ = prog > 0 && prog < 1;
      p.top = prog > 0 ? p.yMin + prog * (p.yMax - p.yMin) : 0;
      p.plane.constant = prog >= 1 ? 1e6 : p.top;
      if (prog > 0 && !p.minor) highest = Math.max(highest, p.top);

      p.scaffold.visible = building_;
      if (building_) {
        const h = p.scaffoldH;
        const y = Math.max(p.yMin, p.top - h * 0.75);
        p.scaffold.position.y = y;
        if (p.tower) {
          const r = p.tower.r(Math.max(p.yMin, p.top - 3)) + 1.5;
          p.scaffold.scale.set(r, h, r);
        } else {
          p.scaffold.scale.set(1, h, 1);
        }
      }
    }
    // Gaudí's workshop burns in July 1936 and its ruin is cleared after the war
    const ws = partById.workshop;
    const burnt = year >= 1936.56;
    ws.mats.brick.color.copy(burnt ? CHARRED : BRICK);
    ws.mats.roofTile.color.copy(burnt ? CHARRED : TILE);
    if (burnt) {
      const gone = clamp((year - 1939.4) / 1.5, 0, 1);
      ws.group.visible = gone < 1;
      ws.plane.constant = lerp(ws.yMax * 0.7, 0, gone);
    }
    return highest;
  }

  /* ---------- cranes ---------- */

  // lattice steelwork: a see-through texture rather than modelled struts
  const latticeTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#e8b21e';
    g.lineWidth = 9;
    g.strokeRect(4.5, 4.5, 55, 55);
    g.beginPath();
    g.moveTo(4, 4);
    g.lineTo(60, 60);
    g.moveTo(60, 4);
    g.lineTo(4, 60);
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  function latticeMat(rx, ry) {
    const t = latticeTex.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6 });
  }
  const craneYellow = new THREE.MeshStandardMaterial({ color: 0xe8b21e, roughness: 0.6 });
  const craneGrey = new THREE.MeshStandardMaterial({ color: 0x6b6f73, roughness: 0.8 });
  const craneWhite = new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 0.6 });
  const loadMat = new THREE.MeshStandardMaterial({ color: 0xe9e1cf, roughness: 0.9 });
  const mastGeo = new THREE.BoxGeometry(2.4, 1, 2.4);
  mastGeo.translate(0, 0.5, 0);
  const cranes = SF.cranes.map((c, i) => {
    const g = new THREE.Group();
    g.position.set(c.x, 0, c.z);
    const mast = new THREE.Mesh(mastGeo, latticeMat(1, c.h / 2.4));
    mast.castShadow = true;
    g.add(mast);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 6), craneGrey);
    foot.position.y = 0.5;
    g.add(foot);
    const head = new THREE.Group();
    const add = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      head.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(c.jib, 1.5, 1.5), latticeMat(c.jib / 1.5, 1), c.jib / 2, 0, 0);
    add(new THREE.BoxGeometry(14, 1.5, 1.5), latticeMat(14 / 1.5, 1), -7, 0, 0);
    add(new THREE.BoxGeometry(4.5, 3.2, 2.6), craneGrey, -11.5, -1.6, 0);
    add(new THREE.CylinderGeometry(0, 1.7, 8, 4), craneYellow, 0, 4.7, 0);
    add(new THREE.BoxGeometry(2.6, 2.6, 2.6), craneWhite, 2, -2, 1.7);
    // tie bars from the apex to the jib and counter-jib
    for (const [x1, len] of [[c.jib * 0.7, Math.hypot(c.jib * 0.7, 8)], [-12, Math.hypot(12, 8)]]) {
      const tie = add(new THREE.BoxGeometry(len, 0.22, 0.22), craneGrey, x1 / 2, 4.7, 0);
      tie.rotation.z = -Math.atan2(8, x1);
      tie.castShadow = false;
    }
    const hx = c.jib * 0.62;
    const cableGeo = new THREE.BoxGeometry(0.18, 1, 0.18);
    cableGeo.translate(0, -0.5, 0);
    const cable = add(cableGeo, craneGrey, hx, -0.7, 0);
    const hook = add(new THREE.BoxGeometry(1.4, 1.1, 1.4), craneGrey, hx, 0, 0);
    const load = add(new THREE.BoxGeometry(4.2, 2.6, 1.1), loadMat, hx, 0, 0);
    g.add(head);
    building.add(g);
    return { ...c, g, mast, head, cable, hook, load, phase: i * 1.7 };
  });

  function updateCranes(year, t, animate) {
    for (const c of cranes) {
      const f = smooth(clamp((year - c.from) / 0.8, 0, 1)) * smooth(clamp((c.to - year) / 0.6, 0, 1));
      c.g.visible = f > 0.001;
      if (!c.g.visible) continue;
      const h = c.h * f;
      c.mast.scale.y = Math.max(0.01, h);
      c.head.position.y = h;
      if (animate) {
        c.head.rotation.y = c.phase + Math.sin(t * 0.22 + c.phase) * 1.3;
        c.cycle = (t * 0.09 + c.phase * 0.37) % 1;
      }
      // the hook goes down empty and comes back up carrying a stone panel
      const cyc = c.cycle || 0;
      const up = cyc < 0.5;
      const k = smooth(up ? 1 - cyc * 2 : (cyc - 0.5) * 2);
      const len = lerp(8, Math.max(9, h * 0.6), k);
      c.cable.scale.y = len;
      c.hook.position.y = -0.7 - len - 0.5;
      c.load.position.y = c.hook.position.y - 1.9;
      c.load.visible = up && f > 0.9;
    }
  }

  /* ---------- the building site ---------- */

  const yard = new THREE.Group();
  const cabins = new THREE.Group();
  building.add(yard, cabins);
  {
    const r = mulberry32(7);
    const stoneMats = [0xd6c8ab, 0xb5a184, 0xe9e1cf].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
    const blockGeo = new THREE.BoxGeometry(2.8, 1.1, 1.4);
    for (let i = 0; i < 20; i++) {
      const x = 40 + r() * 14, z = -52 + r() * 21, ry = r() * Math.PI;
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(blockGeo, stoneMats[Math.floor(r() * 3)]);
        m.position.set(x, 0.55 + k * 1.1, z);
        m.rotation.y = ry + (r() - 0.5) * 0.3;
        m.castShadow = m.receiveShadow = true;
        yard.add(m);
      }
    }
    const cabinGeo = new THREE.BoxGeometry(2.6, 2.6, 6.2);
    for (const [x, y, z] of [[-53, 0, -22], [-53, 2.6, -22], [-53, 0, -14.5], [-53, 2.6, -14.5], [-53, 0, -7]]) {
      const m = new THREE.Mesh(cabinGeo, craneWhite);
      m.position.set(x, y + 1.3, z);
      m.castShadow = true;
      cabins.add(m);
    }
  }
  function updateSite(year) {
    yard.visible = (year >= 1883 && year < 1936.56) || (year >= 1940 && year < 2034.3);
    cabins.visible = year >= 1990 && year < 2034.3;
  }

  /* ---------- street life ---------- */

  const STREETS = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((k) => k * PITCH);
  const CITY_LEN = 9 * PITCH;

  // dashed centre lines, painted once cars are common
  const laneMat = (() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 32;
    const g = c.getContext('2d');
    g.fillStyle = '#f2efe6';
    g.fillRect(0, 0, 4, 14);
    const t = new THREE.CanvasTexture(c);
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, CITY_LEN / 9);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false });
  })();
  for (const k of STREETS) {
    for (const turned of [false, true]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.45, CITY_LEN), laneMat);
      line.rotation.x = -Math.PI / 2;
      if (turned) line.rotation.z = Math.PI / 2;
      line.position.set(turned ? 0 : k, 0.04, turned ? k : 0);
      scene.add(line);
    }
  }

  // traffic
  const carGeo = mergeTinted([
    tinted(new THREE.BoxGeometry(1.8, 0.8, 4.3).translate(0, 0.7, 0), 0xffffff),
    tinted(new THREE.BoxGeometry(1.6, 0.65, 2.3).translate(0, 1.4, -0.2), 0x9fb4c4),
  ]);
  const CAR_COLOURS = [0x2a2a2c, 0x2a2a2c, 0xe8e6e0, 0xb9bcc0, 0x8d2f2a, 0x2f4f7a, 0xd8b23a, 0x55606a, 0x1f1f20];
  const carData = [];
  for (let i = 0; i < 150; i++) {
    const dir = rng() < 0.5 ? 1 : -1;
    carData.push({
      alongZ: rng() < 0.5, line: STREETS[Math.floor(rng() * STREETS.length)] + dir * 3.4, dir,
      speed: 7 + rng() * 6, phase: rng() * CITY_LEN, since: 1912 + Math.pow(rng(), 0.8) * 78,
    });
  }
  const carMesh = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), carData.length);
  carData.forEach((c, i) => carMesh.setColorAt(i, new THREE.Color(CAR_COLOURS[Math.floor(rng() * CAR_COLOURS.length)])));
  carMesh.castShadow = true;
  carMesh.frustumCulled = false;
  scene.add(carMesh);

  // people: pedestrians on the pavements, visitors in front of the façades, workers in the yard
  const personGeo = mergeTinted([
    tinted(new THREE.BoxGeometry(0.5, 1.25, 0.34).translate(0, 0.63, 0), 0xffffff),
    tinted(new THREE.SphereGeometry(0.2, 6, 5).translate(0, 1.48, 0), 0xe0b99a),
  ]);
  const CLOTHES = [0x394b66, 0x7a2f2f, 0xd9d4c7, 0x2f2f33, 0x5c7a52, 0xc98f3d, 0x8a8f99, 0xb65a7a, 0x3d6d8a];
  const people = [];
  const walker = (ax, az, bx, bz, since) =>
    people.push({ ax, az, bx, bz, since, speed: 0.9 + rng() * 0.7, phase: rng() * 2, len: Math.hypot(bx - ax, bz - az) });
  for (const lot of lots) {
    if (Math.max(Math.abs(lot.x), Math.abs(lot.z)) > PITCH) continue; // only the blocks around the church
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let n = 0; n < 5; n++) {
        const lz = BLOCK / 2 - 0.8 - rng() * 2.4;
        const l0 = -42 + rng() * 50, l1 = l0 + 14 + rng() * 22;
        walker(
          lot.x + l0 * ca + lz * sa, lot.z - l0 * sa + lz * ca,
          lot.x + l1 * ca + lz * sa, lot.z - l1 * sa + lz * ca,
          lot.year + rng() * 70
        );
      }
    }
  }
  const standing = (x0, x1, z0, z1, n, from, to) => {
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, rng()), z = lerp(z0, z1, rng());
      const dx = (rng() - 0.5) * 5, dz = (rng() - 0.5) * 5;
      walker(x, z, x + dx, z + dz, lerp(from, to, rng()));
      people[people.length - 1].speed = 0.25 + rng() * 0.3;
    }
  };
  standing(41, 56, -34, 28, 95, 1955, 2012); // visitors in front of the Nativity façade
  standing(-56, -47, -6, 30, 40, 1978, 2015); // and the Passion façade
  standing(38, 55, -58, -38, 10, 1884, 1960); // masons in the stone yard
  const peopleMesh = new THREE.InstancedMesh(
    personGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), people.length
  );
  people.forEach((p, i) => peopleMesh.setColorAt(i, new THREE.Color(CLOTHES[Math.floor(rng() * CLOTHES.length)])));
  peopleMesh.castShadow = true;
  peopleMesh.frustumCulled = false;
  scene.add(peopleMesh);

  // a few drifting clouds
  const clouds = [];
  {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    const puff = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const n = 4 + Math.floor(rng() * 4);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(puff, cloudMat);
        const r = 32 + rng() * 34;
        m.scale.set(r * 1.5, r * 0.6, r);
        m.position.set((k - n / 2) * 44 + rng() * 20, rng() * 12, (rng() - 0.5) * 50);
        g.add(m);
      }
      g.position.set((rng() - 0.5) * 3400, 430 + rng() * 240, (rng() - 0.5) * 3400);
      scene.add(g);
      clouds.push({ g, speed: 5 + rng() * 5 });
    }
  }

  const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const wrap = (v, len) => ((((v + len / 2) % len) + len) % len) - len / 2;
  function updateLife(year, t, dt) {
    laneMat.opacity = 0.75 * smooth(clamp((year - 1950) / 15, 0, 1));
    carData.forEach((c, i) => {
      if (year < c.since) return carMesh.setMatrixAt(i, _zero);
      const along = wrap(c.phase + c.dir * c.speed * t, CITY_LEN);
      if (c.alongZ) _m4.makeRotationY(c.dir > 0 ? 0 : Math.PI).setPosition(-c.line, 0, along);
      else _m4.makeRotationY(c.dir > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(along, 0, c.line);
      carMesh.setMatrixAt(i, _m4);
    });
    carMesh.instanceMatrix.needsUpdate = true;

    const siteQuiet = year >= 1936.56 && year < 1939.3;
    people.forEach((p, i) => {
      if (year < p.since || (siteQuiet && Math.abs(p.ax) < 60 && Math.abs(p.az) < 60)) return peopleMesh.setMatrixAt(i, _zero);
      const cyc = ((t * p.speed) / Math.max(1, p.len) + p.phase) % 2;
      const k = cyc < 1 ? cyc : 2 - cyc; // there and back
      _m4.makeRotationY(Math.atan2(p.bx - p.ax, p.bz - p.az) + (cyc < 1 ? 0 : Math.PI))
        .setPosition(lerp(p.ax, p.bx, k), 0.06, lerp(p.az, p.bz, k));
      peopleMesh.setMatrixAt(i, _m4);
    });
    peopleMesh.instanceMatrix.needsUpdate = true;

    for (const c of clouds) c.g.position.x = wrap(c.g.position.x + c.speed * dt, 3600);
  }

  /* ---------- the fire of 1936 ---------- */

  const puffTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const fireSources = [
    { x: -42, y: 4, z: -40 + BZ },
    { x: -6, y: 7, z: -30 + BZ },
    { x: 8, y: 7, z: -26 + BZ },
  ];
  const puffs = [];
  for (let i = 0; i < 54; i++) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0, fog: false })
    );
    sprite.visible = false;
    scene.add(sprite);
    puffs.push({ sprite, life: 1, age: 1 + i / 54, src: fireSources[i % 3], flame: i % 4 === 0, dx: 0, dz: 0 });
  }
  function updateFire(year, dt) {
    const burning = year >= 1936.56 && year < 1939.3;
    const fierce = year < 1937.3;
    for (const p of puffs) {
      p.age += dt / p.life;
      if (p.age >= 1) {
        if (!burning) {
          p.sprite.visible = false;
          continue;
        }
        p.age = 0;
        p.life = 2.2 + Math.random() * 2.2;
        p.dx = (Math.random() - 0.5) * 6 + 5;
        p.dz = (Math.random() - 0.5) * 6;
        p.ox = (Math.random() - 0.5) * 8;
        p.oz = (Math.random() - 0.5) * 6;
        p.isFlame = p.flame && fierce;
        p.sprite.visible = true;
      }
      if (!p.sprite.visible) continue;
      const a = p.age;
      const m = p.sprite.material;
      if (p.isFlame) {
        p.sprite.position.set(p.src.x + p.ox, p.src.y + a * 9, p.src.z + p.oz);
        p.sprite.scale.setScalar(5 + a * 5);
        m.color.setRGB(1, 0.55 - a * 0.3, 0.12);
        m.opacity = (1 - a) * 0.9;
      } else {
        p.sprite.position.set(p.src.x + p.ox + p.dx * a * 3, p.src.y + 4 + a * 55, p.src.z + p.oz + p.dz * a * 3);
        p.sprite.scale.setScalar(9 + a * 30);
        m.color.setScalar(fierce ? 0.16 : 0.42);
        m.opacity = Math.sin(a * Math.PI) * (fierce ? 0.6 : 0.22);
      }
    }
  }

  /* ---------- camera: a small orbit control ---------- */

  const cam = {
    target: new V3(0, 12, BZ),
    theta: 0.95, // azimuth, measured from +Z towards +X
    phi: 1.36, // polar angle from straight up
    radius: 150,
    auto: true,
  };
  function applyCamera() {
    const sp = Math.sin(cam.phi);
    camera.position.set(
      cam.target.x + cam.radius * sp * Math.sin(cam.theta),
      cam.target.y + cam.radius * Math.cos(cam.phi),
      cam.target.z + cam.radius * sp * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
  }
  function setAuto(on) {
    cam.auto = on;
    $('auto').setAttribute('aria-pressed', String(on));
  }
  {
    const pointers = new Map();
    let pinch = 0;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (walking) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey });
      setAuto(false);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) cam.radius = clamp((cam.radius * pinch) / d, 30, 900);
        pinch = d;
      } else if (p.button === 2 || p.shift) {
        const k = cam.radius / 900;
        const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0);
        cam.target.addScaledVector(right, -dx * k);
        cam.target.y = clamp(cam.target.y + dy * k, 0, 170);
      } else {
        cam.theta -= dx * 0.005;
        cam.phi = clamp(cam.phi - dy * 0.004, 0.25, 1.53);
      }
    });
    const release = (e) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (walking) return;
        e.preventDefault();
        setAuto(false);
        cam.radius = clamp(cam.radius * Math.exp(e.deltaY * 0.001), 30, 900);
      },
      { passive: false }
    );
  }
  const autoRadius = (highest) => clamp(135 + highest * 1.4, 150, 400);
  function updateAutoCamera(highest, dt) {
    if (!cam.auto) return;
    const k = 1 - Math.exp(-dt * 1.2);
    cam.theta += dt * 0.06;
    cam.target.x = lerp(cam.target.x, 0, k);
    cam.target.z = lerp(cam.target.z, BZ, k);
    cam.target.y = lerp(cam.target.y, clamp(highest * 0.42, 10, 74), k);
    cam.radius = lerp(cam.radius, autoRadius(highest), k);
    cam.phi = lerp(cam.phi, 1.36, k);
  }

  /* ---------- hover labels ---------- */

  const tipEl = $('tip');
  const pickables = [];
  for (const p of parts) for (const m of p.group.children) { m.userData.part = p; pickables.push(m); }
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const hover = { x: 0, y: 0, dirty: false, last: 0, part: null, inside: false };
  function hideTip() {
    hover.dirty = hover.inside = false;
    hover.part = null;
    tipEl.hidden = true;
  }
  canvas.addEventListener('pointermove', (e) => {
    if (walking || e.pointerType !== 'mouse' || e.buttons) return hideTip();
    hover.x = e.clientX;
    hover.y = e.clientY;
    hover.dirty = hover.inside = true;
  });
  canvas.addEventListener('pointerleave', hideTip);
  canvas.addEventListener('pointerdown', hideTip);
  function describe(p) {
    const bits = [];
    if (!p.approx) {
      const a = Math.floor(p.keys[0][0]), b = Math.floor(p.keys[p.keys.length - 1][0]);
      bits.push((p.planned ? 'forecast ' : '') + (a === b ? a : a + '–' + b));
    }
    if (!p.minor) bits.push('top at ' + (p.tower ? p.yMax.toFixed(1) : Math.round(p.yMax)) + ' m');
    if (p.progress < 1) bits.push(Math.round(p.progress * 100) + '% built');
    return bits.join(' · ');
  }
  function updateTip(now) {
    // re-check under a resting cursor too: the scene keeps changing beneath it
    if (hover.inside && now - hover.last > 350) hover.dirty = true;
    if (hover.dirty && now - hover.last > 70) {
      hover.dirty = false;
      hover.last = now;
      const rect = canvas.getBoundingClientRect();
      pointerNDC.set(((hover.x - rect.left) / rect.width) * 2 - 1, -((hover.y - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointerNDC, camera);
      const hit = raycaster.intersectObjects(pickables, false).find((h) => {
        const p = h.object.userData.part;
        return p.group.visible && h.point.y <= p.plane.constant + 0.05;
      });
      hover.part = hit ? hit.object.userData.part : null;
      if (hover.part) {
        tipEl.style.left = Math.min(hover.x + 16, window.innerWidth - 280) + 'px';
        tipEl.style.top = hover.y + 18 + 'px';
      }
    }
    const p = hover.part;
    tipEl.hidden = !p;
    if (p) {
      tipEl.children[0].textContent = p.label;
      tipEl.children[1].textContent = describe(p);
      tipEl.children[2].textContent = SF.partInfo[p.id] || '';
    }
  }

  /* ---------- playback state and interface ---------- */

  const state = { year: SF.START, playing: false, speed: 2, holdUntil: 0 };
  const ui = {
    year: $('year'), era: $('era'), eraNote: $('era-note'), height: $('stat-height'), elapsed: $('stat-elapsed'),
    towers: $('stat-towers'), work: $('work-list'), workTitle: $('work-title'), card: $('card'),
    cardDate: $('card-date'), cardTitle: $('card-title'), cardText: $('card-text'),
    slider: $('slider'), ticks: $('ticks'), play: $('play'), projection: $('projection'), forecast: $('forecast-zone'),
  };
  const SPAN = SF.END - SF.START;
  const pct = (year) => ((year - SF.START) / SPAN) * 100;

  ui.slider.min = SF.START;
  ui.slider.max = SF.END;
  ui.slider.step = 0.05;
  ui.forecast.style.left = pct(SF.TODAY) + '%';
  SF.milestones.forEach((m) => {
    const b = document.createElement('button');
    b.className = 'tick' + (m.hold ? ' major' : '') + (m.year > SF.TODAY ? ' future' : '');
    b.style.left = pct(m.year) + '%';
    b.title = `${m.date} — ${m.title}`;
    b.setAttribute('aria-label', b.title);
    b.addEventListener('click', () => {
      state.playing = false;
      setYear(m.year);
    });
    ui.ticks.appendChild(b);
  });

  [1882, 1900, 1926, 1950, 1975, 2000].forEach((y) => {
    const s = document.createElement('span');
    s.style.left = pct(y) + '%';
    s.textContent = y;
    $('scale').appendChild(s);
  });
  {
    const s = document.createElement('span');
    s.className = 'today';
    s.style.left = pct(SF.TODAY) + '%';
    s.textContent = 'Today';
    $('scale').appendChild(s);
  }

  const TOWER_IDS = parts.filter((p) => /T\d$|^ev|^mary$|^jesus$/.test(p.id)).map((p) => p.id);
  let shownMilestone = null;
  let shownWork = '';

  function setYear(y) {
    state.year = clamp(y, SF.START, SF.END);
    state.holdUntil = 0;
  }

  function refreshUI(highest) {
    const y = state.year;
    ui.year.textContent = Math.floor(y);
    ui.slider.value = y;
    ui.slider.style.setProperty('--fill', pct(y) + '%');

    const era = SF.eras.find((e) => y >= e.from && y < e.to) || SF.eras[0];
    if (ui.era.textContent !== era.name) {
      ui.era.textContent = era.name;
      ui.eraNote.textContent = era.note;
    }
    ui.height.textContent = highest > 0 ? highest.toFixed(1) + ' m' : '—';
    ui.elapsed.textContent = Math.max(0, Math.floor(y - SF.START)) + ' yrs';
    const done = TOWER_IDS.filter((id) => partById[id].progress >= 1).length;
    ui.towers.textContent = done + ' / 18';

    const future = y > SF.TODAY + 0.01;
    ui.projection.hidden = !future;
    document.body.classList.toggle('is-forecast', future);

    // milestone card: the latest event at or before the current date
    let m = null;
    for (const c of SF.milestones) if (c.year <= y + 1e-6) m = c;
    if (m !== shownMilestone) {
      shownMilestone = m;
      ui.card.classList.remove('show');
      if (m) {
        void ui.card.offsetWidth; // restart the transition
        ui.cardDate.textContent = m.date;
        ui.cardTitle.textContent = m.title;
        ui.cardText.textContent = m.text;
        ui.card.classList.add('show');
      }
      ui.ticks.querySelectorAll('.tick').forEach((t, i) => t.classList.toggle('current', SF.milestones[i] === m));
    }

    // what is being built right now
    const active = parts.filter((p) => !p.minor && p.progress > 0 && p.progress < 1);
    const key = active.map((p) => p.id).join(',');
    if (key !== shownWork) {
      shownWork = key;
      ui.work.textContent = '';
      for (const p of active) {
        const li = document.createElement('li');
        if (p.planned) li.className = 'planned';
        const name = document.createElement('span');
        name.textContent = p.label;
        const bar = document.createElement('i');
        bar.appendChild(document.createElement('b'));
        li.append(name, bar);
        li.dataset.id = p.id;
        ui.work.appendChild(li);
      }
      if (!active.length) {
        const li = document.createElement('li');
        li.className = 'idle';
        li.textContent =
          y < 1882.21 ? 'Open fields.'
          : y >= 1936.56 && y < 1939.3 ? 'Work has stopped.'
          : y >= 1930 && y < 1954 ? 'Repairs and sculpture only.'
          : y >= SF.END - 0.2 ? 'Nothing. The church is finished.'
          : 'Between phases.';
        ui.work.appendChild(li);
      }
    }
    for (const li of ui.work.children) {
      const p = partById[li.dataset.id];
      if (p) li.querySelector('b').style.width = (p.progress * 100).toFixed(1) + '%';
    }

    const atEnd = y >= SF.END - 0.01;
    const label = state.playing ? 'Pause' : atEnd ? 'Replay' : Math.abs(y - SF.TODAY) < 0.02 ? 'Play forecast' : 'Play';
    if (ui.play.dataset.label !== label) {
      ui.play.dataset.label = label;
      ui.play.textContent = label;
      ui.play.classList.toggle('playing', state.playing);
    }
  }

  function togglePlay() {
    if (state.playing) {
      state.playing = false;
      return;
    }
    if (state.year >= SF.END - 0.01) setYear(SF.START);
    state.playing = true;
    state.holdUntil = 0;
  }
  ui.play.addEventListener('click', togglePlay);
  ui.slider.addEventListener('input', () => {
    state.playing = false;
    setYear(parseFloat(ui.slider.value));
  });
  document.querySelectorAll('#speed button').forEach((b) =>
    b.addEventListener('click', () => {
      state.speed = parseFloat(b.dataset.speed);
      document.querySelectorAll('#speed button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    })
  );
  $('auto').addEventListener('click', () => setAuto(!cam.auto));
  window.addEventListener('keydown', (e) => {
    if (walking) {
      if (e.code === 'Escape') exitWalk();
      else if (e.code === 'Digit1') setSun('morning');
      else if (e.code === 'Digit2') setSun('afternoon');
      else if (e.code === 'KeyL') setShafts(!interior.light.shafts);
      return;
    }
    if (e.target.closest && e.target.closest('button, input')) {
      if (e.code === 'Space' && e.target === ui.slider) e.preventDefault();
      else return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.code === 'ArrowRight') {
      state.playing = false;
      setYear(Math.floor(state.year) + 1);
    } else if (e.code === 'ArrowLeft') {
      state.playing = false;
      setYear(Math.ceil(state.year) - 1);
    }
  });

  function advance(dt, now) {
    if (!state.playing || now < state.holdUntil) return;
    const from = state.year;
    let to = from + state.speed * dt;
    // linger on the major events, unless the user asked for top speed
    if (state.speed <= 5) {
      const m = SF.milestones.find((c) => c.hold && c.year > from + 1e-6 && c.year <= to);
      if (m) {
        to = m.year;
        state.holdUntil = now + (state.speed <= 2 ? 3400 : 2200);
      }
    }
    if (from < SF.TODAY - 1e-6 && to >= SF.TODAY) {
      to = SF.TODAY; // stop at the present; the rest is a forecast
      state.playing = false;
    }
    if (to >= SF.END) {
      to = SF.END;
      state.playing = false;
    }
    state.year = to;
  }

  /* ---------- walking inside, as the church stands today ---------- */

  let interior = null; // built the first time it is needed
  let walking = false;
  const walkUI = { zone: $('walk-zone'), info: $('walk-info'), prompt: $('walk-prompt'), loading: $('loading'), last: 0 };
  function sizeInterior() {
    if (!interior) return;
    interior.camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    interior.camera.updateProjectionMatrix();
  }
  function enterWalk() {
    if (walking || walkUI.loading.classList.contains('show')) return;
    state.playing = false;
    setYear(SF.TODAY);
    hideTip();
    const open = () => {
      if (!interior) interior = SF.createInterior(renderer, canvas);
      walkUI.loading.classList.remove('show');
      interior.enter();
      renderer.toneMappingExposure = interior.exposure;
      sizeInterior();
      walking = true;
      walkUI.last = 0;
      document.body.classList.add('is-walking');
      $('walk-exit').blur();
    };
    if (interior) return open();
    // drawing the glass and stone takes a moment: show a note first
    walkUI.loading.classList.add('show');
    setTimeout(open, 60);
  }
  function exitWalk() {
    if (!walking) return;
    walking = false;
    interior.exit();
    renderer.toneMappingExposure = 1.05;
    document.body.classList.remove('is-walking');
  }
  function setSun(mode) {
    if (!interior) return;
    interior.setSun(mode);
    document.querySelectorAll('#walk-light [data-sun]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sun === mode)));
  }
  function setShafts(on) {
    if (!interior) return;
    interior.light.shafts = on;
    $('walk-shafts').setAttribute('aria-pressed', String(on));
  }
  document.querySelectorAll('#walk-light [data-sun]').forEach((b) => b.addEventListener('click', () => setSun(b.dataset.sun)));
  $('walk-shafts').addEventListener('click', () => setShafts(!interior.light.shafts));
  $('walk').addEventListener('click', enterWalk);
  $('walk-exit').addEventListener('click', exitWalk);
  {
    // thumb stick for touch screens
    const el = $('stick'), knob = el.firstElementChild;
    let id = null;
    const set = (e) => {
      const r = el.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      if (interior) { interior.stick.x = x; interior.stick.y = y; }
      knob.style.transform = `translate(${x * 33}px, ${y * 33}px)`;
    };
    const release = () => {
      id = null;
      if (interior) interior.stick.x = interior.stick.y = 0;
      knob.style.transform = '';
    };
    el.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      el.setPointerCapture(id);
      set(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }
  function walkFrame(dt, now) {
    interior.update(dt);
    if (now - walkUI.last > 140) {
      walkUI.last = now;
      const zone = interior.zone();
      if (walkUI.zone.textContent !== zone) walkUI.zone.textContent = zone;
      const info = interior.lookingAt();
      walkUI.info.hidden = !info;
      if (info && walkUI.info.firstElementChild.textContent !== info.title) {
        walkUI.info.firstElementChild.textContent = info.title;
        walkUI.info.lastElementChild.textContent = info.text;
      }
      walkUI.prompt.hidden = interior.locked;
    }
    interior.render(now);
  }

  /* ---------- main loop ---------- */

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 52 : 38;
      camera.updateProjectionMatrix();
      sizeInterior();
    }
  }

  let last = performance.now();
  let clock = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    resize();
    if (walking) {
      walkFrame(dt, now);
      requestAnimationFrame(frame);
      return;
    }
    advance(dt, now);
    const highest = updateParts(state.year);
    updateCity(state.year);
    updateCranes(state.year, clock, state.playing);
    updateSite(state.year);
    updateLife(state.year, clock, dt);
    updateFire(state.year, dt);
    updateAutoCamera(highest, dt);
    applyCamera();
    refreshUI(highest);
    updateTip(now);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // Deep link: index.html#1926 opens paused on that year, index.html#inside opens the walk.
  function openAtHash() {
    if (location.hash === '#inside') {
      enterWalk();
      return true;
    }
    const y = parseFloat(location.hash.slice(1));
    if (!(y >= SF.START && y <= SF.END)) return false;
    state.playing = false;
    setYear(y);
    const h = updateParts(state.year);
    cam.target.y = clamp(h * 0.42, 10, 74);
    cam.radius = autoRadius(h);
    return true;
  }
  window.addEventListener('hashchange', openAtHash);
  if (!openAtHash()) {
    state.playing = true;
    state.holdUntil = performance.now() + 900;
  }
  SF.debug = { state, cam, parts, setYear, renderer, enterWalk, exitWalk, setSun, setShafts, get interior() { return interior; } };
  requestAnimationFrame(frame);
})();
