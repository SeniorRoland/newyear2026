import { ExtrudeGeometry, Matrix4, Shape, Vector3 } from 'three';
import { Builder, CABIN, PAINT } from './builder';
import type { CityMap } from './budapest';

type Lamp = (p: Vector3, size: number, at: number) => void;

function hull(b: Builder, length: number, width: number, height: number, seed: number) {
  const l = length / 2, w = width / 2;
  const plan = (k: number) => {
    const s = new Shape();
    s.moveTo(-l, -w * k * 0.8); s.lineTo(-l + 4, -w * k); s.lineTo(l - 13, -w * k); s.quadraticCurveTo(l - 3, -w * k * 0.9, l * (0.94 + 0.06 * k), 0);
    s.quadraticCurveTo(l - 3, w * k * 0.9, l - 13, w * k); s.lineTo(-l + 4, w * k); s.lineTo(-l, w * k * 0.8); s.closePath();
    return s;
  };
  const layer = (k: number, y: number, h: number, paint: number) =>
    b.add(new ExtrudeGeometry(plan(k), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(0, y + h, 0), PAINT, paint);
  layer(0.96, -1, 1.7, 0);
  layer(1, 0.7, height - 0.7, seed);
  layer(1.03, height, 0.25, 2);
}

function rails(b: Builder, x0: number, x1: number, y: number, w: number) {
  for (const s of [-1, 1]) {
    for (const h of [0.55, 1.05]) b.box((x0 + x1) / 2, y + h, s * w, x1 - x0, 0.06, 0.06, PAINT, 3);
    for (let x = x0; x <= x1; x += 2.2) b.box(x, y, s * w, 0.07, 1.1, 0.07, PAINT, 3);
  }
}

/** Cargo barge carrying the firework mortars; bow towards +x. */
function barge(b: Builder, lamp: Lamp) {
  hull(b, 78, 11.4, 3, 1);
  b.box(4, 3.2, 0, 48, 1.1, 8.6, PAINT, 0);
  b.box(4, 4.3, 0, 47, 0.12, 7.8, PAINT, 2);
  rails(b, -36, 27, 3.2, 5.4);
  for (let r = 0; r < 7; r++) { // mortar racks
    const x = -15 + r * 6.4;
    b.box(x, 4.4, 0, 2.6, 0.5, 6.4, PAINT, 2);
    for (let i = 0; i < 8; i++) for (const dx of [-0.7, 0.7]) b.cylinder(x + dx, 4.6, -2.7 + i * 0.77, 0.26, 1.7, PAINT, 1, 6);
  }
  b.box(-30, 3.2, 0, 9, 2.7, 7.6, CABIN);
  b.box(-31, 5.9, 0, 5.6, 2.7, 5.4, CABIN);
  b.box(-31, 8.6, 0, 7, 0.25, 6.6, PAINT, 3);
  b.cylinder(-34.5, 3.2, 2, 0.5, 6, PAINT, 0, 8);
  b.cylinder(-30, 8.6, 0, 0.09, 6, PAINT, 3, 5);
  b.cylinder(34, 3.2, 0, 0.1, 4.5, PAINT, 3, 5);
  for (const s of [-1, 1]) { b.cylinder(31, 3.2, s * 2, 0.35, 0.9, PAINT, 1, 7); b.cylinder(-37, 3.2, s * 3, 0.35, 0.9, PAINT, 1, 7); }
  lamp(new Vector3(-30, 14.8, 0), 4.5, 0); lamp(new Vector3(34, 7.9, 0), 3.5, 0);
  for (let x = -12; x <= 26; x += 9.5) for (const s of [-1, 1]) lamp(new Vector3(x, 4.6, s * 5.3), 1.8, 0.02);
}

/** Moored restaurant or cruise ship with lit decks. */
function cruiser(b: Builder, lamp: Lamp, length: number, decks: number) {
  hull(b, length, 10, 2.4, 3);
  for (let d = 0; d < decks; d++) {
    const l = length - 18 - d * 9;
    b.box(-4 - d * 1.5, 2.65 + d * 2.95, 0, l, 2.7, 8.6 - d * 0.7, CABIN);
    b.box(-4 - d * 1.5, 5.35 + d * 2.95, 0, l + 1.6, 0.25, 9.4 - d * 0.7, PAINT, 3);
  }
  const y = 2.65 + decks * 2.95;
  rails(b, -length / 2 + 12, length / 2 - 20, y, 3.9);
  b.box(length / 2 - 22 - decks * 4, y, 0, 4, 2.4, 4.6, CABIN);
  b.cylinder(-6, y, 0, 0.1, 6, PAINT, 3, 5);
  for (let x = -length / 2 + 8; x < length / 2 - 12; x += 5) for (const s of [-1, 1]) lamp(new Vector3(x, y + 1.5, s * 4.2), 1.6, 0.05);
}

/** Barges in mid-river as [x, share of the way from Pest to Buda]. */
const BARGES: [number, number][] = [[-95, 0.46], [75, 0.4], [270, 0.47], [470, 0.42]];

export function buildShips(b: Builder, map: CityMap, lamp: Lamp): Vector3[] {
  const place = (x: number, z: number, turn: number, draw: (l: Lamp) => void) => {
    const m = new Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    b.transform = m;
    draw((p, size, at) => lamp(p.applyMatrix4(m), size, at));
    b.transform = null;
  };
  const along = (side: 'buda' | 'pest', x: number) => -Math.atan2(map.bank(side, x + 40) - map.bank(side, x - 40), 80);
  const decks = BARGES.map(([x, share]) => {
    const p = map.bank('pest', x), q = map.bank('buda', x);
    place(x, p + (q - p) * share, (along('pest', x) + along('buda', x)) / 2, (l) => barge(b, l));
    return new Vector3(x, 6, p + (q - p) * share);
  });
  for (const [side, x, length, levels, turn] of [
    ['buda', 40, 62, 2, 0], ['buda', 260, 48, 1, Math.PI], ['buda', 440, 66, 2, 0], ['buda', 740, 52, 2, 0],
    ['pest', 590, 46, 1, 0], ['pest', 690, 88, 2, 0], ['pest', 300, 40, 1, Math.PI], ['pest', 1130, 80, 2, 0], ['pest', -330, 42, 1, 0],
  ] as ['buda' | 'pest', number, number, number, number][]) {
    const off = side === 'buda' ? -13 : 13;
    place(x, map.bank(side, x) + off, along(side, x) + turn, (l) => cruiser(b, l, length, levels));
    b.box(x, 2.2, map.bank(side, x) + off / 2, 2.2, 0.3, Math.abs(off), PAINT, 2); // gangway
  }
  return decks;
}
