// Converts an OpenStreetMap extract into the compact scene file public/budapest.json.
// Usage: node tools/build-map.mjs <overpass.json>   (query: tools/budapest.overpassql)
// Scene axes: origin = Parliament, +x downstream (south), -z Pest, +z Buda, 1 unit = 1 m.
import fs from 'node:fs';

const els = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).elements;
const LAT0 = 47.5070937, LON0 = 19.045872, M = (Math.PI / 180) * 6371000, C = Math.cos((LAT0 * Math.PI) / 180);
const A = (83.6 * Math.PI) / 180, K = Math.cos(A), S = Math.sin(A); // river front direction of the Parliament
const project = (p) => {
  const e = (p.lon - LON0) * M * C, n = (p.lat - LAT0) * M;
  return [-(e * K + n * S), -e * S + n * K];
};
const area = (r) => r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z; }, 0) / 2;
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = len < 1e-6 ? Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1])
      : Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / len;
    if (d > far) { far = d; at = i; }
  }
  return far <= tol ? [a, b] : [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}
function ring(pts, tol = 0.9) {
  if (same(pts[0], pts.at(-1))) pts = pts.slice(0, -1);
  if (pts.length < 3) return null;
  const half = pts.length >> 1; // split so that a closed ring can be simplified
  const r = [...simplify(pts.slice(0, half + 1), tol).slice(0, -1), ...simplify([...pts.slice(half), pts[0]], tol).slice(0, -1)];
  return r.length >= 3 ? r : null;
}
/** Joins relation members into closed rings. */
function join(ways) {
  const open = ways.map((w) => [...w]), rings = [];
  while (open.length) {
    let cur = open.pop();
    while (!same(cur[0], cur.at(-1))) {
      const i = open.findIndex((w) => same(w[0], cur.at(-1)) || same(w.at(-1), cur.at(-1)));
      if (i < 0) break;
      const w = open.splice(i, 1)[0];
      cur = cur.concat((same(w[0], cur.at(-1)) ? w : w.reverse()).slice(1));
    }
    if (same(cur[0], cur.at(-1))) rings.push(cur);
  }
  return rings;
}
const hash = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

const PARLIAMENT = 3199085, BASILICA = 313947864;
const buildings = [];
for (const e of els) {
  const t = e.tags ?? {};
  if (!t.building || e.id === PARLIAMENT || e.id === BASILICA || t.location === 'underground') continue;
  const groups = e.type === 'way' ? [[e.geometry.map(project)]]
    : join(e.members.filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry.map(project)))
      .map((o, i) => [o, ...(i ? [] : join(e.members.filter((m) => m.role === 'inner' && m.geometry).map((m) => m.geometry.map(project))))]);
  for (const g of groups) {
    const outer = ring(g[0]);
    if (!outer || Math.abs(area(outer)) < 45) continue;
    const [x, z] = outer.reduce(([a, b], p) => [a + p[0] / outer.length, b + p[1] / outer.length], [0, 0]);
    if (x < -750 || x > 1800 || z < -1000 || z > 900) continue;
    if (Math.abs(x) < 150 && z > -75 && z < 70) continue; // covered by the Parliament model
    if (x > 820 && x < 1010 && Math.abs(z - (2.42 * (x - 877) - 28)) < 45 && Math.abs(area(outer)) < 900) continue; // bridge towers are modelled separately
    const holes = g.slice(1).map((h) => ring(h)).filter((h) => h && Math.abs(area(h)) > 25);
    const levels = parseFloat(t['building:levels']);
    const small = Math.abs(area(outer)) < 130;
    const guess = small ? 7 : z < 100 ? 19 + 6 * hash(e.id) : 13 + 6 * hash(e.id);
    const height = parseFloat(t.height) || (levels ? levels * 3.7 + 2 : guess);
    const church = /church|cathedral/.test(t.building) ? 1 : 0;
    const pack = (r, ccw) => { // half-metre integers, delta coded; outer rings positive, holes negative
      const o = area(r) > 0 === ccw ? r : [...r].reverse(), out = [];
      let px = 0, pz = 0;
      for (const p of o) { const a = Math.round(p[0] * 2), b = Math.round(p[1] * 2); out.push(a - px, b - pz); px = a; pz = b; }
      return out;
    };
    buildings.push([Math.round(Math.min(height, 60)), church, pack(outer, true), ...holes.map((h) => pack(h, false))]);
  }
}

const member = (rel, ref) => els.find((e) => e.id === rel).members.find((m) => m.ref === ref).geometry.map(project);
function bank(parts) {
  const pts = parts.flatMap(([rel, ref]) => member(rel, ref)).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const p of simplify(pts, 1.5)) if (!out.length || p[0] - out.at(-1)[0] > 6) out.push(p.map(Math.round));
  return out;
}
const buda = bank([[70396, 293068536], [70396, 293068539], [30036, 293068537], [30036, 361815755]]);
const pest = bank([[70396, 32574079], [30036, 813695394]]);

const json = JSON.stringify({ source: '© OpenStreetMap contributors, ODbL 1.0', buda, pest, buildings });
fs.writeFileSync(new URL('../public/budapest.json', import.meta.url), json);
console.log(buildings.length, 'buildings,', json.length, 'bytes', buda.length, pest.length);
