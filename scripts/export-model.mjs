// Dump the procedural church as world matrices for Blender (Y-up, three.js convention).
//   node scripts/export-model.mjs [out.json]
import { writeFileSync } from 'node:fs';
import { Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { buildChurch } from '../src/church/model.js';

const model = buildChurch();
const m = new Matrix4(), q = new Quaternion(), e = new Euler(0, 0, 0, 'YXZ');
const out = { meta: model.meta, kinds: {} };
for (const kind of ['stone', 'drum', 'timber', 'tile', 'glass']) {
  out.kinds[kind] = model[kind].map((o) => {
    e.set(o.r[0], o.r[1], o.r[2], 'YXZ');
    q.setFromEuler(e);
    m.compose(new Vector3(...o.p), q, new Vector3(...o.s));
    return { l: o.layer, m: m.elements.map((v) => +v.toFixed(5)), c: +o.shade.toFixed(3), ruin: o.ruin ? 1 : 0 };
  });
}
const file = process.argv[2] || 'art/blender/church.json';
writeFileSync(file, JSON.stringify(out));
const counts = Object.fromEntries(Object.entries(out.kinds).map(([k, v]) => [k, v.length]));
console.log(file, counts, 'total', Object.values(counts).reduce((a, b) => a + b, 0));
