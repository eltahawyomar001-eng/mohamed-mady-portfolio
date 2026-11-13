// Live model: St. Bartholomäi rebuilds itself from rubble while you scroll,
// then a section plane cuts through it. ~15k instanced parts, five draw calls.
import * as THREE from 'three';
import { buildChurch, planLines } from '../church/model.js';

// When each layer is built, as a share of the hero scroll (0..1).
const WIN = {
  fundament: [0, 0], mauer: [0.07, 0.46], turm: [0.1, 0.5], pfeiler: [0.3, 0.52], gewoelbe: [0.4, 0.62],
  dachstuhl: [0.55, 0.75], dach: [0.68, 0.93], turmhelm: [0.66, 0.86], glas: [0.88, 0.995],
};
const FLY = { stone: 0.11, drum: 0.1, timber: 0.07, tile: 0.05, glass: 0.04 };

const HERO_CAM = [
  { p: 0.0, pos: [-50, 9, 58], tgt: [-20, 5, 0] },
  { p: 0.28, pos: [-34, 17, 64], tgt: [0, 7, 0] },
  { p: 0.55, pos: [8, 32, 72], tgt: [2, 11, 0] },
  { p: 0.8, pos: [46, 30, 64], tgt: [2, 15, 0] },
  { p: 1.0, pos: [64, 21, 60], tgt: [0, 15, 0] },
];
const CUT_CAM = [
  { p: 0.0, pos: [64, 21, 60], tgt: [0, 15, 0] },
  { p: 0.3, pos: [74, 17, 34], tgt: [2, 13, 0] },
  { p: 1.0, pos: [66, 15, 24], tgt: [-2, 13, 0] },
];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function camPath(keys) {
  const pos = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
  const tgt = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.tgt)), false, 'centripetal');
  const ps = keys.map((k) => k.p);
  return (p, outPos, outTgt) => {
    p = clamp01(p);
    let i = 0;
    while (i < ps.length - 2 && p > ps[i + 1]) i++;
    const local = (p - ps[i]) / (ps[i + 1] - ps[i] || 1);
    const u = (i + easeInOut(clamp01(local))) / (ps.length - 1);
    pos.getPoint(u, outPos); tgt.getPoint(u, outTgt);
  };
}

function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

export function createScene(canvas, { mobile }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const BG = new THREE.Color('#0e1013');
  const scene = new THREE.Scene();
  scene.background = BG;
  scene.fog = new THREE.Fog(BG, 120, 260);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 600);

  // light: low warm evening sun from the south-west, cool sky
  scene.add(new THREE.HemisphereLight('#9fb1cc', '#2b2620', 1.15));
  const sun = new THREE.DirectionalLight('#ffd7ab', 2.6);
  sun.position.set(-48, 58, 40);
  sun.castShadow = !mobile;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 10, far: 200 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#6f8fd6', 0.5);
  rim.position.set(60, 30, -50);
  scene.add(rim);

  // ground: blueprint grid on a dark site, plus a shadow catcher
  const groundMat = new THREE.ShaderMaterial({
    uniforms: { uBg: { value: BG }, uMinor: { value: new THREE.Color('#1f242b') }, uMajor: { value: new THREE.Color('#323a45') } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 uBg, uMinor, uMajor; varying vec3 vW;
      float grid(vec2 p, float s){ vec2 c = p / s; vec2 g = abs(fract(c - .5) - .5) / fwidth(c); return 1. - min(min(g.x, g.y), 1.); }
      void main(){
        float d = length(vW.xz - vec2(2., 0.));
        vec3 col = uBg;
        col = mix(col, uMinor, grid(vW.xz, 1.2) * .9);
        col = mix(col, uMajor, grid(vW.xz + vec2(0., 0.), 6.0));
        col = mix(uBg, col, smoothstep(170., 30., d));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.ShadowMaterial({ opacity: 0.5 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.01; catcher.receiveShadow = true;
  scene.add(catcher);

  // plan drawing on the ground, drawn in during the intro
  const plan = planLines();
  const planPos = new Float32Array(plan.length * 6);
  plan.forEach(([x0, z0, x1, z1], i) => planPos.set([x0, 0.03, z0, x1, 0.03, z1], i * 6));
  const planGeo = new THREE.BufferGeometry();
  planGeo.setAttribute('position', new THREE.BufferAttribute(planPos, 3));
  const planLinesObj = new THREE.LineSegments(planGeo, new THREE.LineBasicMaterial({ color: '#d0613f', transparent: true, opacity: 0.9 }));
  planGeo.setDrawRange(0, 0);
  scene.add(planLinesObj);

  // ---- the parts ------------------------------------------------------------
  const model = buildChurch();
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e4);
  const rand = rng(7);
  const R = (a, b) => a + (b - a) * rand();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 18);
  const capMat = new THREE.MeshBasicMaterial({ color: '#a8452a', side: THREE.BackSide, clippingPlanes: [clipPlane] });

  const STONE = new THREE.Color('#cbbda3'), RUIN = new THREE.Color('#6f675c');
  const TILE = new THREE.Color('#8e3a21'), TIMBER = new THREE.Color('#a77a4c');
  const GLASS = ['#1f3fd1', '#b0141b', '#e59a1d', '#1f7a3a', '#2a55e0', '#8e1a8a'].map((c) => new THREE.Color(c));
  const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.3, 0.3), clippingPlanes: [clipPlane] });

  const kinds = [];
  const e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), c = new THREE.Color();
  for (const kind of ['stone', 'drum', 'timber', 'tile', 'glass']) {
    const list = model[kind];
    const n = list.length;
    const mat = kind === 'glass' ? glassMat : new THREE.MeshStandardMaterial({
      color: '#ffffff', roughness: kind === 'tile' ? 0.75 : 0.9, metalness: 0, clippingPlanes: [clipPlane],
    });
    const mesh = new THREE.InstancedMesh(kind === 'drum' ? cyl : box, mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = kind !== 'glass' && !mobile;
    mesh.receiveShadow = kind !== 'glass' && !mobile;
    mesh.frustumCulled = false;

    const d = {
      kind, mesh, n,
      tp: new Float32Array(n * 3), tq: new Float32Array(n * 4), ts: new Float32Array(n * 3),
      sp: new Float32Array(n * 3), sq: new Float32Array(n * 4),
      t0: new Float32Array(n), t1: new Float32Array(n), sky: new Uint8Array(n), lastK: new Float32Array(n).fill(-1),
    };
    // order range per layer, so each layer fills its own window
    const range = {};
    for (const o of list) {
      const r = (range[o.layer] ||= [Infinity, -Infinity]);
      r[0] = Math.min(r[0], o.order); r[1] = Math.max(r[1], o.order);
    }
    list.forEach((o, i) => {
      e.set(o.r[0], o.r[1], o.r[2], 'YXZ'); q.setFromEuler(e);
      d.tp.set(o.p, i * 3); d.ts.set(o.s, i * 3); q.toArray(d.tq, i * 4);
      if (o.ruin || o.layer === 'fundament') {
        d.t0[i] = -2; d.t1[i] = -1;
      } else {
        const [a, b] = WIN[o.layer]; const f = FLY[kind]; const [lo, hi] = range[o.layer];
        const on = hi > lo ? (o.order - lo) / (hi - lo) : 0;
        d.t0[i] = a + on * Math.max(0.0001, b - a - f); d.t1[i] = d.t0[i] + f;
      }
      const [x, y, z] = o.p;
      if (kind === 'stone' || kind === 'drum') {
        // rubble: thrown outward from the long axis, lying in heaps
        const inside = (o.layer === 'pfeiler' || o.layer === 'gewoelbe');
        let sx, sz;
        if (inside) { sx = x + R(-2.5, 2.5); sz = z * 0.5 + R(-2, 2); }
        else {
          const ax = Math.max(-24, Math.min(26, x));
          let dx = x - ax, dz = z; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
          const dist = R(2, 9) + (y / 30) * 6;
          sx = x + dx * dist + R(-1.5, 1.5); sz = z + dz * dist + R(-1.5, 1.5);
        }
        d.sp.set([sx, R(0.25, 1.4) + (inside ? 0 : Math.max(0, 1.6 - Math.abs(dist0(sx, sz)) * 0.12)), sz], i * 3);
        e.set(R(-1.2, 1.2), R(0, 6.28), R(-1.2, 1.2), 'YXZ'); q.setFromEuler(e); q.toArray(d.sq, i * 4);
      } else {
        d.sky[i] = 1;
        d.sp.set([x + R(-5, 5), y + R(16, 30), z + R(-5, 5)], i * 3);
        e.set(o.r[0] + R(-0.6, 0.6), o.r[1] + R(-0.8, 0.8), R(-0.4, 0.4), 'YXZ'); q.setFromEuler(e); q.toArray(d.sq, i * 4);
      }
      // colour
      if (kind === 'glass') c.copy(GLASS[Math.floor(o.shade * GLASS.length) % GLASS.length]);
      else if (kind === 'tile') c.copy(TILE).multiplyScalar(0.8 + o.shade * 0.4);
      else if (kind === 'timber') c.copy(TIMBER).multiplyScalar(0.85 + o.shade * 0.3);
      else if (o.ruin) c.copy(RUIN).multiplyScalar(0.82 + o.shade * 0.36);
      else c.copy(STONE).multiplyScalar(0.9 + o.shade * 0.18);
      mesh.setColorAt(i, c);
    });
    mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);

    // poché caps for the section: back faces seen through the cut
    let cap = null;
    if (kind !== 'glass') {
      cap = new THREE.InstancedMesh(mesh.geometry, capMat, n);
      cap.instanceMatrix = mesh.instanceMatrix;
      cap.frustumCulled = false;
      cap.visible = false;
      scene.add(cap);
    }
    d.cap = cap;
    kinds.push(d);
  }
  function dist0(x, z) { return Math.hypot(Math.max(0, Math.abs(x - 2) - 28), Math.max(0, Math.abs(z) - 11)); }

  // ---- per-frame placement --------------------------------------------------
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4();
  const qa = new Float32Array(4);
  function place(progress) {
    for (const d of kinds) {
      const arr = d.mesh.instanceMatrix.array;
      let dirty = false;
      for (let i = 0; i < d.n; i++) {
        let k = (progress - d.t0[i]) / (d.t1[i] - d.t0[i]);
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        if (k === d.lastK[i]) continue;
        d.lastK[i] = k; dirty = true;
        const i3 = i * 3, i4 = i * 4;
        const sky = d.sky[i];
        const t = sky ? easeOut(k) : easeInOut(k);
        P.set(
          d.sp[i3] + (d.tp[i3] - d.sp[i3]) * t,
          d.sp[i3 + 1] + (d.tp[i3 + 1] - d.sp[i3 + 1]) * t + (sky ? 0 : Math.sin(Math.PI * k) * (3 + d.tp[i3 + 1] * 0.22)),
          d.sp[i3 + 2] + (d.tp[i3 + 2] - d.sp[i3 + 2]) * t,
        );
        THREE.Quaternion.slerpFlat(qa, 0, d.sq, i4, d.tq, i4, t);
        Q.fromArray(qa);
        const s = sky ? (k <= 0 ? 0 : Math.min(1, k * 2.5)) : 1;
        S.set(d.ts[i3] * s, d.ts[i3 + 1] * s, d.ts[i3 + 2] * s);
        M.compose(P, Q, S);
        M.toArray(arr, i * 16);
      }
      if (dirty) d.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- labels for the section -------------------------------------------------
  const anchors = {
    dach: new THREE.Vector3(0, 22.5, 0), rippe: new THREE.Vector3(0, 13.2, -6.4), pfeiler: new THREE.Vector3(0, 6, 3.4),
    strebe: new THREE.Vector3(0, 6.5, 11.6), fenster: new THREE.Vector3(0, 8, -10.2),
  };

  // ---- state -----------------------------------------------------------------
  const heroCam = camPath(HERO_CAM), cutCam = camPath(CUT_CAM);
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), tmp = new THREE.Vector3();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const spherical = new THREE.Spherical();
  let hero = 0, cut = 0, intro = 0, width = 1, height = 1;
  let lastHero = -1;

  function resize() {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width); height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // keep the whole church in frame on tall phone screens
    camera.fov = camera.aspect < 0.8 ? 52 : camera.aspect < 1.2 ? 42 : 34;
    camera.updateProjectionMatrix();
  }

  function frame(labelEls) {
    if (hero !== lastHero) { place(hero); lastHero = hero; }
    // intro: plan draws itself
    const segs = Math.floor(plan.length * clamp01(intro));
    planGeo.setDrawRange(0, segs * 2);

    // camera
    if (cut > 0) cutCam(cut, camPos, camTgt); else heroCam(hero, camPos, camTgt);
    pointer.sx += (pointer.x - pointer.sx) * 0.06; pointer.sy += (pointer.y - pointer.sy) * 0.06;
    tmp.copy(camPos).sub(camTgt);
    const sph = spherical.setFromVector3(tmp);
    sph.theta += pointer.sx * 0.08; sph.phi = Math.min(1.5, Math.max(0.35, sph.phi + pointer.sy * 0.05));
    tmp.setFromSpherical(sph).add(camTgt);
    camera.position.copy(tmp); camera.lookAt(camTgt);

    // section plane sweeps east -> west
    const cx = 34 - 38 * easeInOut(clamp01((cut - 0.12) / 0.78));
    clipPlane.constant = cut > 0 ? cx : 1e4;
    for (const d of kinds) if (d.cap) d.cap.visible = cut > 0.05;

    // stained glass lights up at the end
    const glow = 0.28 + 1.25 * clamp01((hero - 0.9) / 0.1);
    glassMat.color.setScalar(glow);

    renderer.render(scene, camera);

    // project labels
    if (labelEls) {
      const show = cut > 0.45;
      const ax = Math.min(12, Math.max(-12, Math.floor((cx - 0.8) / 6) * 6));
      for (const el of labelEls) {
        const a = anchors[el.dataset.a];
        tmp.copy(a);
        tmp.x = el.dataset.a === 'dach' ? cx - 0.6 : el.dataset.a === 'pfeiler' ? ax : el.dataset.a === 'strebe' ? ax : cx - 0.8;
        if (el.dataset.a === 'fenster') tmp.x = ax - 3;
        tmp.project(camera);
        const visible = show && tmp.z < 1 && Math.abs(tmp.x) < 0.95 && Math.abs(tmp.y) < 0.95;
        el.classList.toggle('on', visible);
        if (visible) el.style.transform = `translate(${((tmp.x + 1) / 2) * width + 18}px, ${((1 - tmp.y) / 2) * height - 12}px)`;
      }
    }
  }

  resize();
  place(0);
  return {
    resize, frame,
    set hero(v) { hero = clamp01(v); }, get hero() { return hero; },
    set cut(v) { cut = clamp01(v); }, get cut() { return cut; },
    set intro(v) { intro = v; },
    pointer,
    dispose() { renderer.dispose(); },
  };
}
