import { ShapeUtils, Vector2 } from 'three';
import { Builder, GROUND, HOUSE, ROOF } from './builder';

type Line = [number, number][];
interface MapData { buda: Line; pest: Line; buildings: (number | number[])[][] }

/** Lower quay width, and the heights of the water-side and street-side levels. */
export const QUAY = { width: 24, low: 3.5, high: 8 };

/** Real river banks and building footprints from OpenStreetMap; see tools/build-map.mjs. */
export class CityMap {
  private constructor(private readonly data: MapData) {}

  static async load() {
    const res = await fetch(`${import.meta.env.BASE_URL}budapest.json`);
    if (!res.ok) throw new Error(`budapest.json: ${res.status}`);
    return new CityMap(await res.json());
  }

  /** z of the river edge at a given x. */
  bank(side: 'buda' | 'pest', x: number) {
    const line = this.data[side];
    let i = line.findIndex((p) => p[0] > x);
    if (i < 0) i = line.length - 1;
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.max(1, i)]];
    return a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]);
  }

  ground(x: number, z: number) {
    if (z < (this.bank('buda', x) + this.bank('pest', x)) / 2) return QUAY.high;
    // Castle Hill: a ridge running parallel to the river.
    const ax = 500, az = 1080, bx = 1270, bz = 360;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    const d = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
    const s = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
    return QUAY.high + 47 * s((320 - d) / 230) * s((z - this.bank('buda', x) - 40) / 150);
  }

  build(b: Builder) {
    this.land(b, 'buda', 1);
    this.land(b, 'pest', -1);
    this.houses(b);
  }

  private land(b: Builder, side: 'buda' | 'pest', dir: 1 | -1) {
    const rows = [0, 0.01, QUAY.width, QUAY.width + 0.3, 60, 100, 150, 210, 280, 360, 450, 560, 700, 1000, 1800, 3000];
    const pos: number[] = [], nor: number[] = [], info: number[] = [];
    const point = (x: number, r: number) => {
      const z = this.bank(side, x) + dir * rows[r];
      return [x, r === 0 ? -3 : r < 3 ? QUAY.low : this.ground(x, z), z];
    };
    for (let x = -2600; x < 4000; x += 20) for (let r = 0; r < rows.length - 1; r++) {
      const q = [point(x, r), point(x + 20, r), point(x + 20, r + 1), point(x, r + 1)];
      const n = r === 0 || r === 2 ? [0, 0, -dir] : [0, 1, 0];
      for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); nor.push(...n); info.push(GROUND, 0, 0); }
    }
    b.raw(pos, nor, info);
  }

  private houses(b: Builder) {
    const pos: number[] = [], nor: number[] = [], info: number[] = [];
    const tri = (p: number[][], n: number[], kind: number, seed: number, base: number) => {
      for (const v of p) { pos.push(...v); nor.push(...n); info.push(kind, seed, base); }
    };
    this.data.buildings.forEach((entry, id) => {
      const [height, church, ...packed] = entry as [number, number, ...number[][]];
      const rings = packed.map((r) => {
        const out: Line = [];
        let x = 0, z = 0;
        for (let i = 0; i < r.length; i += 2) out.push([(x += r[i]) / 2, (z += r[i + 1]) / 2]);
        return out;
      });
      const [cx, cz] = rings[0].reduce(([a, c], p) => [a + p[0] / rings[0].length, c + p[1] / rings[0].length], [0, 0]);
      const base = this.ground(cx, cz), top = base + height;
      const { inner, width } = insetRoof(rings);
      rings.forEach((ring, k) => ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const n = [(q[1] - p[1]) / len, 0, -(q[0] - p[0]) / len];
        const a = [p[0], base - 6, p[1]], c = [q[0], base - 6, q[1]], d = [q[0], top, q[1]], e = [p[0], top, p[1]];
        tri([a, c, d, a, d, e], n, HOUSE, id, base);
        if (!width) return;
        const j = (i + 1) % ring.length, r1 = inner[k][i], r2 = inner[k][j], rise = width * 0.72;
        const slope = Math.hypot(1, 0.72), rn = [(n[0] * 0.72) / slope, 1 / slope, (n[2] * 0.72) / slope];
        const s = [r2[0], top + rise, r2[1]], t = [r1[0], top + rise, r1[1]];
        tri([e, d, s, e, s, t], rn, ROOF, id, base);
        if (i % 3 === 0 && height > 9) b.box((p[0] + r1[0]) / 2, top + rise * 0.4, (p[1] + r1[1]) / 2, 1.1, 3.4, 1.1, HOUSE, id);
      }));
      const v = inner.map((r) => r.map((p) => new Vector2(p[0], p[1]))), flat = v.flat();
      const y = top + width * 0.72;
      for (const f of ShapeUtils.triangulateShape(v[0], v.slice(1))) tri(f.map((i) => [flat[i].x, y, flat[i].y]), [0, 1, 0], ROOF, id, base);
      if (church) {
        b.box(cx, base, cz, 8, height + 20, 8, HOUSE, id);
        b.spire(cx, top + 20, cz, 6, 20);
      }
    });
    b.raw(pos, nor, info);
  }
}

/** Insets every ring to form a hipped or mansard roof; width 0 means a flat roof. */
function insetRoof(rings: Line[]): { inner: Line[]; width: number } {
  const outer = rings[0];
  const shortest = Math.min(...outer.map((p, i) => Math.hypot(outer[(i + 1) % outer.length][0] - p[0], outer[(i + 1) % outer.length][1] - p[1])));
  const options = outer.length === 4 && rings.length === 1 ? [Math.min(8, shortest * 0.47), 3] : [6, 4.5, 3, 1.8];
  for (const w of options) {
    const inner = rings.map((r) => r.map((p, i): [number, number] => {
      const a = r[(i + r.length - 1) % r.length], c = r[(i + 1) % r.length];
      const la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lc = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1;
      const n1 = [-(p[1] - a[1]) / la, (p[0] - a[0]) / la], n2 = [-(c[1] - p[1]) / lc, (c[0] - p[0]) / lc];
      const k = w / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
      return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
    }));
    const ok = rings.every((r, k) => r.every((p, i) => {
      const j = (i + 1) % r.length;
      return (r[j][0] - p[0]) * (inner[k][j][0] - inner[k][i][0]) + (r[j][1] - p[1]) * (inner[k][j][1] - inner[k][i][1]) > 0;
    }));
    if (ok) return { inner, width: w };
  }
  return { inner: rings, width: 0 };
}
