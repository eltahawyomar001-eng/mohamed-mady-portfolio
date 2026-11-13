// Procedural model of a Gothic hall church, freely after Mohamed Mady's
// reconstruction study of St. Bartholomäi in Zerbst (simplified, not survey-exact).
//
// Pure data, no three.js: the browser scene and the Blender render script
// (via scripts/export-model.mjs) both read this, so the live model and the
// rendered images always match.
//
// Units are metres. x runs west -> east along the nave, y is up, z across.
// Every piece is a box (or a cylinder drum) whose long axis is local +Z.
// Rotation is Euler order YXZ: r = [rx, ry, rz].

export const LAYERS = ['fundament', 'mauer', 'turm', 'pfeiler', 'gewoelbe', 'dachstuhl', 'dach', 'turmhelm', 'glas'];

const COURSE = 0.6;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 1D value noise for ragged ruin silhouettes.
function noise1(rand, n) {
  const pts = Array.from({ length: n + 2 }, () => rand());
  return (u) => {
    const x = Math.max(0, Math.min(0.9999, u)) * n;
    const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
    return pts[i] * (1 - s) + pts[i + 1] * s;
  };
}

// Height of an equilateral pointed arch opening at position u (0..w).
function pointedTop(u, w, spring) {
  const d = u <= w / 2 ? w - u : u;
  return spring + Math.sqrt(Math.max(0, w * w - d * d));
}

export function buildChurch() {
  const rand = mulberry32(1945);
  const R = (a, b) => a + (b - a) * rand();
  const out = { stone: [], drum: [], timber: [], tile: [], glass: [] };
  const push = (kind, o) => out[kind].push(o);

  // ---- dimensions -------------------------------------------------------
  const N = { x0: -18, x1: 18, z: 10, eave: 14, rise: 14, t: 1.2 };       // nave
  const C = { x0: 18, x1: 30, z: 7, eave: 12, t: 1.1 };                     // choir
  C.rise = C.z * (N.rise / N.z);
  const T = { x0: -27.3, x1: -19.3, z: 4, top: 37.6, t: 1.4, spire: 17 };          // west tower
  const bays = 6, bay = (N.x1 - N.x0) / bays;

  // ---- wall builder -----------------------------------------------------
  // A, B: [x, z] on the wall centre line. Openings in wall coordinates u (m from A).
  // ruinH(u) gives the surviving height of the war ruin at u.
  function wall({ A, B, y0 = 0, top, t, openings = [], layer = 'mauer', ruinH = () => 0,
                  gable = null, extend = 0, parity = 0, rowBias = 0, noExtA = false }) {
    const dx = B[0] - A[0], dz = B[1] - A[1];
    const L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const ry = Math.atan2(ux, uz);
    const courses = Math.round((top - y0) / COURSE);
    for (let k = 0; k < courses; k++) {
      const yb = y0 + k * COURSE, yc = yb + COURSE / 2;
      // Quoins interlock: alternate courses run past the corner.
      const ext = ((k + parity) % 2 === 0) ? extend : -extend;
      let lo = noExtA ? 0 : -ext, hi = L + ext;
      if (gable) {
        // Triangular gable above the eave: [gable.mid - hw, gable.mid + hw].
        if (yc > gable.eave) {
          const hw = gable.half * (1 - (yc - gable.eave) / gable.rise);
          if (hw < 0.3) break;
          lo = Math.max(lo, gable.mid - hw); hi = Math.min(hi, gable.mid + hw);
        }
      }
      // Cut the course into solid intervals around the openings.
      let solid = [[lo, hi]];
      for (const o of openings) {
        if (yc < o.sill || yc > o.spring + o.w * 0.866) continue;
        let a = o.u - o.w / 2, b = o.u + o.w / 2;
        if (yc > o.spring) {
          // inside the pointed head: find the half-width at this height
          const h = yc - o.spring, half = o.w / 2 - (o.w - Math.sqrt(Math.max(0, o.w * o.w - h * h)));
          a = o.u - Math.max(0, half); b = o.u + Math.max(0, half);
          if (b - a < 0.15) continue;
        }
        const next = [];
        for (const [s, e] of solid) {
          if (b <= s || a >= e) { next.push([s, e]); continue; }
          if (a > s) next.push([s, a]);
          if (b < e) next.push([b, e]);
        }
        solid = next;
      }
      for (const [s, e] of solid) {
        let u = s - ((k % 2) * 0.55);
        if (u < s) u = s;
        while (u < e - 0.05) {
          const len = Math.min(e - u, R(0.9, 1.5));
          const uc = u + len / 2;
          const x = A[0] + ux * uc, z = A[1] + uz * uc;
          const ruin = yb + COURSE <= ruinH(uc / L);
          push('stone', {
            layer, p: [x, yc, z], s: [t, COURSE * 0.96, len - 0.04], r: [0, ry, 0],
            ruin, order: (yb / 32) + rowBias + rand() * 0.04, shade: rand(),
          });
          u += len;
        }
      }
    }
    // Arch stones (voussoirs) and tracery around each pointed opening.
    for (const o of openings) {
      const n = 9;
      for (let side = -1; side <= 1; side += 2) {
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * (Math.PI / 3), a1 = ((i + 1) / n) * (Math.PI / 3);
          const am = (a0 + a1) / 2, rad = o.w + 0.2;
          // centre of the arc sits on the opposite springing point
          const cu = o.u - side * (o.w / 2);
          const uu = cu + side * (rad * Math.cos(am)), yy = o.spring + rad * Math.sin(am);
          const x = A[0] + ux * uu, z = A[1] + uz * uu;
          const segL = rad * (a1 - a0) - 0.03;
          // tangent of the arc in the wall plane
          const tu = -side * Math.sin(am), ty = Math.cos(am), sg = tu < 0 ? -1 : 1;
          push('stone', {
            layer, p: [x, yy, z], s: [t + 0.08, 0.4, segL],
            r: [-Math.atan2(ty, Math.abs(tu)), Math.atan2(sg * ux, sg * uz), 0], ruin: false,
            order: (yy / 32) + rowBias + 0.02, shade: 0.85 + rand() * 0.15,
          });
        }
      }
      if (o.door) continue;
      // Mullion and stained glass rows.
      const topY = o.spring + o.w * 0.866;
      push('stone', {
        layer, p: [A[0] + ux * o.u, (o.sill + o.spring + 1.2) / 2, A[1] + uz * o.u],
        s: [0.22, o.spring + 1.2 - o.sill, 0.22], r: [0, ry, 0], ruin: false,
        order: (o.spring / 32) + rowBias + 0.03, shade: 0.9,
      });
      for (let y = o.sill; y < topY - 0.1; y += 0.5) {
        const yc = y + 0.25;
        let half = o.w / 2;
        if (yc > o.spring) {
          const h = yc - o.spring;
          half = o.w / 2 - (o.w - Math.sqrt(Math.max(0, o.w * o.w - h * h)));
        }
        if (half < 0.08) continue;
        const pieces = Math.max(1, Math.round((half * 2) / 0.45));
        const pw = (half * 2) / pieces;
        for (let i = 0; i < pieces; i++) {
          const uc = o.u - half + pw * (i + 0.5);
          push('glass', {
            layer: 'glas', p: [A[0] + ux * uc, yc, A[1] + uz * uc], s: [0.06, 0.48, pw - 0.03],
            r: [0, ry, 0], ruin: false, order: rand(), shade: rand(),
          });
        }
      }
    }
  }

  // ---- ruin profile: what was left standing after 1945 --------------------
  const ragged = (lo, hi, n) => { const f = noise1(rand, n); return (u) => lo + (hi - lo) * Math.pow(f(u), 1.6); };

  // ---- foundation plinth --------------------------------------------------
  const plinth = (x0, x1, z0, z1) => {
    for (let x = x0; x < x1 - 0.01; x += 2) {
      for (const z of [z0, z1]) push('stone', { layer: 'fundament', p: [x + 1, 0.2, z], s: [1.6, 0.4, 2.0], r: [0, Math.PI / 2, 0], ruin: true, order: 0, shade: 0.2 + rand() * 0.2 });
    }
    for (let z = z0; z < z1 - 0.01; z += 2) {
      for (const x of [x0, x1]) push('stone', { layer: 'fundament', p: [x, 0.2, z + 1], s: [1.6, 0.4, 2.0], r: [0, 0, 0], ruin: true, order: 0, shade: 0.2 + rand() * 0.2 });
    }
  };
  plinth(N.x0, N.x1, -N.z - 0.2, N.z + 0.2);
  plinth(C.x0, C.x1, -C.z - 0.2, C.z + 0.2);
  plinth(T.x0, T.x1, -T.z - 0.2, T.z + 0.2);

  const y0 = 0.4;

  // ---- nave long walls with pointed windows and buttresses -----------------
  const winN = (i, south) => {
    const o = { u: bay * (i + 0.5), w: 2.8, sill: 3.2, spring: 9.0 };
    if (south && i === 2) o.sill = 5.6;
    return o;
  };
  for (const side of [1, -1]) {
    const south = side === 1;
    const openings = Array.from({ length: bays }, (_, i) => winN(i, south));
    if (south) openings.push({ u: bay * 2.5, w: 2.2, sill: 0, spring: 3.0, door: true });
    wall({
      A: [N.x0, side * N.z], B: [N.x1, side * N.z], y0, top: N.eave, t: N.t, openings,
      ruinH: ragged(1.5, 8.5, 7), extend: N.t / 2, parity: 0,
    });
    // Buttresses: stepped, outside the wall.
    for (let i = 0; i <= bays; i++) {
      const x = N.x0 + i * bay;
      const steps = [[0, 6.6, 1.9], [6.6, 10.2, 1.4], [10.2, 12.6, 0.9]];
      for (const [a, b, depth] of steps) {
        for (let y = a; y < b - 0.01; y += COURSE) {
          const zc = side * (N.z + N.t / 2 + depth / 2);
          push('stone', {
            layer: 'mauer', p: [x, y0 + y + COURSE / 2, zc], s: [1.3, COURSE * 0.96, depth],
            r: [0, 0, 0], ruin: y0 + y + COURSE <= 2 + rand() * 6, order: (y / 32) + 0.01, shade: rand(),
          });
        }
      }
    }
  }

  // ---- nave west wall (behind the tower) and east wall (chancel arch) ------
  const gableN = (mid) => ({ eave: N.eave, rise: N.rise, half: N.z + N.t / 2, mid });
  wall({
    A: [N.x0, -N.z], B: [N.x0, N.z], y0, top: N.eave + N.rise, t: N.t,
    openings: [{ u: N.z, w: 2.6, sill: 0, spring: 4.2, door: true }],
    gable: gableN(N.z), ruinH: ragged(4, 12, 4), extend: N.t / 2, parity: 1,
  });
  wall({
    A: [N.x1, -N.z], B: [N.x1, N.z], y0, top: N.eave + N.rise, t: N.t,
    openings: [{ u: N.z, w: 8.4, sill: 0, spring: 6.4, door: true }],
    gable: gableN(N.z), ruinH: ragged(2, 9, 4), extend: N.t / 2, parity: 1,
  });

  // ---- choir --------------------------------------------------------------
  for (const side of [1, -1]) {
    wall({
      A: [C.x0 + N.t / 2, side * C.z], B: [C.x1, side * C.z], y0, top: C.eave, t: C.t,
      openings: [0, 1].map((i) => ({ u: 3 + i * 5.6, w: 2.4, sill: 3.2, spring: 7.6 })),
      ruinH: ragged(2, 7, 4), extend: C.t / 2, parity: 0, rowBias: 0.01, noExtA: true,
    });
  }
  wall({
    A: [C.x1, -C.z], B: [C.x1, C.z], y0, top: C.eave + C.rise, t: C.t,
    openings: [{ u: C.z, w: 3.4, sill: 3.0, spring: 8.0 }],
    gable: { eave: C.eave, rise: C.rise, half: C.z + C.t / 2, mid: C.z },
    ruinH: ragged(2, 8, 4), extend: C.t / 2, parity: 1, rowBias: 0.01,
  });

  // ---- west tower -----------------------------------------------------------
  const belfry = (u) => [
    { u: u - 1.25, w: 1.6, sill: 31.2, spring: 33.6 },
    { u: u + 1.25, w: 1.6, sill: 31.2, spring: 33.6 },
  ];
  const towerWalls = [
    { A: [T.x0, -T.z], B: [T.x1, -T.z], parity: 0, extend: T.t / 2 },
    { A: [T.x0, T.z], B: [T.x1, T.z], parity: 0, extend: T.t / 2 },
    { A: [T.x0, -T.z], B: [T.x0, T.z], parity: 1, extend: T.t / 2, portal: true },
    { A: [T.x1, -T.z], B: [T.x1, T.z], parity: 1, extend: T.t / 2, inner: true },
  ];
  for (const tw of towerWalls) {
    const L = Math.hypot(tw.B[0] - tw.A[0], tw.B[1] - tw.A[1]);
    const openings = [...belfry(L / 2), { u: L / 2, w: 1.4, sill: 23.4, spring: 26.2 }];
    if (tw.portal) openings.push({ u: L / 2, w: 2.6, sill: 0, spring: 4.0, door: true });
    if (tw.inner) openings.push({ u: L / 2, w: 2.6, sill: 0, spring: 4.2, door: true });
    wall({
      A: tw.A, B: tw.B, y0, top: T.top, t: T.t, openings, layer: 'turm',
      ruinH: ragged(10, 24, 3), extend: tw.extend, parity: tw.parity,
    });
  }

  // ---- piers of the hall (drums) ------------------------------------------------
  const pierZ = 3.4, pierTop = 11.2;
  for (let i = 1; i < bays; i++) {
    for (const z of [-pierZ, pierZ]) {
      const x = N.x0 + i * bay;
      push('stone', { layer: 'pfeiler', p: [x, y0 + 0.25, z], s: [1.9, 0.5, 1.9], r: [0, 0, 0], ruin: true, order: 0, shade: 0.6 });
      const ruinTop = y0 + 0.5 + rand() * 5;
      for (let y = y0 + 0.5; y < pierTop - 0.01; y += COURSE) {
        push('drum', {
          layer: 'pfeiler', p: [x, y + COURSE / 2, z], s: [1.5, COURSE * 0.97, 1.5], r: [0, rand() * 6.28, 0],
          ruin: y + COURSE <= ruinTop, order: y / 14, shade: rand(),
        });
      }
      push('stone', { layer: 'pfeiler', p: [x, pierTop + 0.25, z], s: [2.0, 0.5, 2.0], r: [0, 0, 0], ruin: false, order: 1, shade: 0.9 });
    }
  }

  // ---- rib vault: diagonal ribs, transverse and arcade arches --------------------
  const spring = pierTop + 0.5, crown = N.eave - 0.4;
  const xs = Array.from({ length: bays + 1 }, (_, i) => N.x0 + i * bay);
  const zs = [-N.z + N.t / 2, -pierZ, pierZ, N.z - N.t / 2];
  const rib = (P, Q, rise, thick, ord) => {
    const dx = Q[0] - P[0], dz = Q[1] - P[1], D = Math.hypot(dx, dz);
    const n = Math.max(6, Math.round(D / 0.75));
    const ry = Math.atan2(dx / D, dz / D);
    for (let i = 0; i < n; i++) {
      const s0 = i / n, s1 = (i + 1) / n, sm = (s0 + s1) / 2;
      const y = (s) => spring + rise * Math.sin(Math.PI * s);
      const ya = y(s0), yb = y(s1);
      const len = Math.hypot(D / n, yb - ya);
      const phi = Math.atan2(yb - ya, D / n);
      push('stone', {
        layer: 'gewoelbe', p: [P[0] + dx * sm, (ya + yb) / 2, P[1] + dz * sm],
        s: [thick, thick * 1.2, len - 0.02], r: [-phi, ry, 0], ruin: false,
        order: ord + Math.abs(sm - 0.5) * -0.2 + 0.1, shade: 0.75 + rand() * 0.2,
      });
    }
  };
  for (let i = 0; i < bays; i++) {
    for (let j = 0; j < 3; j++) {
      const a = [xs[i], zs[j]], b = [xs[i + 1], zs[j + 1]];
      const ord = (i / bays) * 0.7;
      rib(a, b, crown - spring, 0.32, ord);
      rib([a[0], b[1]], [b[0], a[1]], crown - spring, 0.32, ord);
      rib([xs[i], zs[j]], [xs[i], zs[j + 1]], (crown - spring) * 0.92, 0.38, ord);
    }
    for (const z of [-pierZ, pierZ]) rib([xs[i], z], [xs[i + 1], z], (crown - spring) * 0.9, 0.44, (i / bays) * 0.7);
  }
  for (let j = 0; j < 3; j++) rib([xs[bays], zs[j]], [xs[bays], zs[j + 1]], (crown - spring) * 0.92, 0.38, 0.7);

  // ---- roof structure (Kehlbalkendach) ------------------------------------------
  const pitchN = Math.atan2(N.rise, N.z);
  const truss = (x, half, eave, rise, ord) => {
    const pitch = Math.atan2(rise, half);
    const rl = Math.hypot(half, rise);
    for (const side of [1, -1]) {
      push('timber', {
        layer: 'dachstuhl', p: [x, eave + rise / 2 - 0.22, side * half / 2], s: [0.18, 0.24, rl + 0.4],
        r: [pitch, side === 1 ? 0 : Math.PI, 0], ruin: false, order: ord, shade: rand(),
      });
    }
    for (const f of [0.45, 0.75]) {
      const y = eave + rise * f, w = half * (1 - f) * 2;
      push('timber', { layer: 'dachstuhl', p: [x, y, 0], s: [0.16, 0.2, w], r: [0, 0, 0], ruin: false, order: ord + 0.01, shade: rand() });
    }
  };
  let ti = 0;
  for (let x = N.x0 + 0.6; x < N.x1; x += 1.2, ti++) {
    truss(x, N.z + N.t / 2, N.eave, N.rise, (x - N.x0) / 60);
    if (ti % 4 === 0) push('timber', { layer: 'dachstuhl', p: [x, N.eave + 0.15, 0], s: [0.22, 0.26, 2 * N.z + N.t], r: [0, 0, 0], ruin: false, order: (x - N.x0) / 60, shade: rand() });
  }
  for (let x = C.x0 + 1.2; x < C.x1; x += 1.2) truss(x, C.z + C.t / 2, C.eave, C.rise, 0.6 + (x - C.x0) / 60);

  // ---- roof tiles ------------------------------------------------------------------
  const tiles = (x0, x1, half, eave, rise, ord0) => {
    const pitch = Math.atan2(rise, half);
    const slope = Math.hypot(half, rise) + 0.7;  // eave overhang
    const rows = Math.ceil(slope / 0.42);
    for (const side of [1, -1]) {
      for (let r = 0; r < rows; r++) {
        const sAlong = slope - (r + 0.5) * (slope / rows); // distance from ridge
        const zc = side * (sAlong * Math.cos(pitch));
        const yc = eave + rise - sAlong * Math.sin(pitch) + 0.2;
        const off = (r % 2) * 0.36;
        for (let x = x0 - 0.5 - off; x < x1 + 0.5; x += 0.72) {
          push('tile', {
            layer: 'dach', p: [x + 0.36, yc, zc], s: [0.7, 0.05, 0.56],
            r: [pitch + R(-0.02, 0.02), side === 1 ? 0 : Math.PI, R(-0.03, 0.03)], ruin: false,
            order: ord0 + (1 - r / rows) * 0.75 + ((x - x0) / (x1 - x0)) * 0.2, shade: rand(),
          });
        }
      }
    }
  };
  tiles(N.x0, N.x1, N.z + N.t / 2, N.eave, N.rise, 0);
  tiles(C.x0 + N.t / 2, C.x1, C.z + C.t / 2, C.eave, C.rise, 0.05);

  // ---- tower spire: four tiled faces ----------------------------------------------------
  const sp = { half: T.z + T.t / 2 + 0.2, base: T.top + 0.1, h: T.spire, cx: (T.x0 + T.x1) / 2 };
  const pS = Math.atan2(sp.h, sp.half), slopeS = Math.hypot(sp.half, sp.h);
  const rowsS = Math.ceil(slopeS / 0.42);
  for (let f = 0; f < 4; f++) {
    const ry = f * Math.PI / 2, nx = Math.sin(ry), nz = Math.cos(ry), tx = Math.cos(ry), tz = -Math.sin(ry);
    for (let r = 0; r < rowsS; r++) {
      const sA = slopeS - (r + 0.5) * (slopeS / rowsS);
      const d = sA * Math.cos(pS), y = sp.base + sp.h - sA * Math.sin(pS);
      const halfW = d + 0.05, off = (r % 2) * 0.25;
      for (let w = -halfW - off; w < halfW; w += 0.5) {
        const wc = w + 0.25;
        if (Math.abs(wc) > halfW) continue;
        push('tile', {
          layer: 'turmhelm', p: [sp.cx + nx * d + tx * wc, y + 0.15, nz * d + tz * wc], s: [0.5, 0.05, 0.5],
          r: [pS, ry, 0], ruin: false, order: 0.3 + (1 - r / rowsS) * 0.7, shade: rand(),
        });
      }
    }
  }

  return { meta: { N, C, T, bays, pierZ, pitchN }, ...out };
}

// Footprint outlines for the plan drawing on the ground: list of [x0,z0,x1,z1].
export function planLines() {
  const L = [];
  const rect = (x0, z0, x1, z1) => { L.push([x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]); };
  rect(-18.6, -10.6, 18.6, 10.6); rect(-17.4, -9.4, 17.4, 9.4);
  rect(18.6, -7.55, 30.55, 7.55); rect(18.6, -6.45, 29.45, 6.45);
  rect(-28.0, -4.7, -18.6, 4.7); rect(-26.6, -3.3, -20.0, 3.3);
  for (let i = 1; i < 6; i++) for (const z of [-3.4, 3.4]) {
    const x = -18 + i * 6; L.push([x - 0.75, z, x + 0.75, z], [x, z - 0.75, x, z + 0.75]);
  }
  // vault diagonals, dashed by the renderer
  for (let i = 0; i < 6; i++) {
    const x0 = -18 + i * 6, x1 = x0 + 6;
    for (const [z0, z1] of [[-9.4, -3.4], [-3.4, 3.4], [3.4, 9.4]]) L.push([x0, z0, x1, z1], [x0, z1, x1, z0]);
  }
  return L;
}
