// Converts the Sketchfab Parliament model into the compact scene file public/parliament.bin.
// Usage: node tools/build-parliament.mjs
// Model: "Hungarian Parliament Building WIP" by Ákos (sketchfab.com/Yzahkin), CC BY 4.0; rescaled and re-coloured here.
// Output: uint32 vertices, uint32 indices, int16 xyz (5 mm), uint16 indices, uint8 material per vertex,
// uint8 openness per index (255 = open sky, 0 = deep inside an arcade).
import fs from 'node:fs';

const file = fs.readFileSync(new URL('./models/hungarian_parliament_building_wip.glb', import.meta.url));
const jsonLen = file.readUInt32LE(12), gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLen)), bin = 20 + jsonLen + 8;
const read = (id) => {
  const a = gltf.accessors[id], v = gltf.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type];
  const start = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), size = { 5126: 4, 5125: 4, 5123: 2 }[a.componentType];
  const get = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE' }[a.componentType], stride = v.byteStride ?? n * size;
  return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, k) => file[get](start + i * stride + k * size)));
};
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const verts = [], tris = [];
const visit = (id, parent) => {
  const node = gltf.nodes[id], m = node.matrix ? mul(parent, node.matrix) : parent;
  for (const p of node.mesh === undefined ? [] : gltf.meshes[node.mesh].primitives) {
    const c = [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)], cof = [cross(c[1], c[2]), cross(c[2], c[0]), cross(c[0], c[1])];
    const sign = Math.sign(c[0][0] * cof[0][0] + c[0][1] * cof[0][1] + c[0][2] * cof[0][2]), first = verts.length;
    const normals = read(p.attributes.NORMAL);
    read(p.attributes.POSITION).forEach((v, i) => verts.push({
      p: [0, 1, 2].map((k) => c[0][k] * v[0] + c[1][k] * v[1] + c[2][k] * v[2] + m[12 + k]),
      n: [0, 1, 2].map((k) => sign * (cof[0][k] * normals[i][0] + cof[1][k] * normals[i][1] + cof[2][k] * normals[i][2])),
      material: p.material,
    }));
    const idx = read(p.indices).flat();
    for (let i = 0; i < idx.length; i += 3) tris.push([first + idx[i], first + idx[i + 1], first + idx[i + 2]]);
  }
  for (const child of node.children ?? []) visit(child, m);
};
for (const root of gltf.scenes[gltf.scene ?? 0].nodes) visit(root, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

const used = new Set(tris.flat());
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (const i of used) verts[i].p.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
// Real size and position: 268 m long, 96 m high, river front (+z) at z = 55.
const from = [-134, 0, -63], to = [134, 96, 55], scale = lo.map((l, k) => (to[k] - from[k]) / (hi[k] - l));
console.log('model size', hi.map((h, k) => (h - lo[k]).toFixed(2)), 'scale', scale.map((s) => s.toFixed(1)));

// Surface normals are recomputed in the browser, so corners are shared and every triangle is wound to face outwards.
const ids = new Map(), pos = [], materials = [], index = [];
for (const t of tris) {
  const out = t.map((i) => {
    const { p, material } = verts[i], q = p.map((v, k) => Math.round((from[k] + (v - lo[k]) * scale[k]) * 200));
    const key = [...q, material].join();
    if (!ids.has(key)) { ids.set(key, ids.size); pos.push(...q); materials.push(material); }
    return ids.get(key);
  });
  if (new Set(out).size < 3) continue;
  const [a, b, c] = t.map((i) => verts[i].p), sub = (u, v) => u.map((x, k) => x - v[k]);
  const face = cross(sub(b, a), sub(c, a)), n = t.reduce((sum, i) => sum + verts[i].n.reduce((s, v, k) => s + v * face[k], 0), 0);
  index.push(...(n < 0 ? [out[0], out[2], out[1]] : out));
}

// Openness: short rays from every triangle corner against a bounding volume tree.
const REACH = 9, RAYS = 32, count = index.length / 3, tri = new Float64Array(count * 9);
index.forEach((v, i) => { for (let k = 0; k < 3; k++) tri[i * 3 + k] = pos[v * 3 + k] / 200; });
const build = (ids) => {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const t of ids) for (let i = 0; i < 9; i++) { const v = tri[t * 9 + i], k = i % 3; box[k] = Math.min(box[k], v); box[k + 3] = Math.max(box[k + 3], v); }
  if (ids.length <= 6) return { box, ids };
  const axis = [0, 1, 2].reduce((a, k) => (box[k + 3] - box[k] > box[a + 3] - box[a] ? k : a), 0);
  const mid = (t) => tri[t * 9 + axis] + tri[t * 9 + 3 + axis] + tri[t * 9 + 6 + axis];
  ids.sort((a, b) => mid(a) - mid(b));
  const half = ids.length >> 1;
  return { box, a: build(ids.slice(0, half)), b: build(ids.slice(half)) };
};
const tree = build(Array.from({ length: count }, (_, i) => i));
const hitTriangle = (o, d, t) => { // Moeller-Trumbore
  const T = t * 9, e1 = [tri[T + 3] - tri[T], tri[T + 4] - tri[T + 1], tri[T + 5] - tri[T + 2]], e2 = [tri[T + 6] - tri[T], tri[T + 7] - tri[T + 1], tri[T + 8] - tri[T + 2]];
  const p = cross(d, e2), det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-9) return false;
  const s = [o[0] - tri[T], o[1] - tri[T + 1], o[2] - tri[T + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
  if (u < 0 || u > 1) return false;
  const q = cross(s, e1), v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det, far = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return v >= 0 && u + v <= 1 && far > 0.02 && far < REACH;
};
const blocked = (node, o, d) => {
  let near = 0, far = REACH;
  for (let k = 0; k < 3; k++) {
    const a = (node.box[k] - 0.001 - o[k]) / d[k], b = (node.box[k + 3] + 0.001 - o[k]) / d[k];
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  if (near > far) return false;
  return node.ids ? node.ids.some((t) => hitTriangle(o, d, t)) : blocked(node.a, o, d) || blocked(node.b, o, d);
};
const open = new Uint8Array(index.length);
for (let t = 0; t < count; t++) {
  const c = [0, 1, 2].map((i) => [0, 1, 2].map((k) => tri[t * 9 + i * 3 + k]));
  const mid = [0, 1, 2].map((k) => (c[0][k] + c[1][k] + c[2][k]) / 3);
  const n = cross(c[1].map((v, k) => v - c[0][k]), c[2].map((v, k) => v - c[0][k])), len = Math.hypot(...n) || 1;
  c.forEach((p, i) => {
    const o = p.map((v, k) => v + (mid[k] - v) * 0.12 + (n[k] / len) * 0.03);
    let free = 0;
    for (let j = 0; j < RAYS; j++) { // cosine-weighted directions: normal plus a point on the sphere
      const y = 1 - (2 * j + 1) / RAYS, ring = Math.sqrt(1 - y * y), a = j * 2.39996;
      const d = [Math.cos(a) * ring, y, Math.sin(a) * ring].map((v, k) => v * 0.999 + n[k] / len + 1e-6), l = Math.hypot(...d);
      if (!blocked(tree, o, d.map((v) => v / l))) free++;
    }
    open[t * 3 + i] = Math.round((free / RAYS) * 255);
  });
}

if (ids.size > 65535) throw new Error(`${ids.size} vertices do not fit 16-bit indices`);
const data = Buffer.concat([new Uint32Array([ids.size, index.length]), new Int16Array(pos), new Uint16Array(index), new Uint8Array(materials), open]
  .map((a) => Buffer.from(a.buffer)));
fs.writeFileSync(new URL('../public/parliament.bin', import.meta.url), data);
console.log(`${ids.size} vertices, ${index.length / 3} triangles, ${data.length} bytes`);
