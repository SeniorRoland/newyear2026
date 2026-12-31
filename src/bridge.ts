import { ExtrudeGeometry, Matrix4, Path, Shape, Vector3 } from 'three';
import { Builder, PAINT, STONE } from './builder';

// Tower positions measured from the OpenStreetMap outline; the real main span is 202 m.
const PEST_TOWER = new Vector3(877, 0, -28), BUDA_TOWER = new Vector3(954, 0, 158);
const SPAN = PEST_TOWER.distanceTo(BUDA_TOWER), SIDE = 88, DECK = 14, TOP = 46;
/** Local axes: x across the bridge, z from the Pest tower towards Buda. */
const PLACE = new Matrix4().makeRotationY(Math.atan2(BUDA_TOWER.x - PEST_TOWER.x, BUDA_TOWER.z - PEST_TOWER.z)).setPosition(PEST_TOWER);

function chainY(z: number) {
  if (z >= 0 && z <= SPAN) { const t = (z / SPAN) * 2 - 1; return DECK + 3.2 + (TOP - DECK - 6) * t * t; }
  const t = Math.min(1, (z < 0 ? -z : z - SPAN) / SIDE);
  return DECK + 1 + (TOP - DECK - 3.8) * Math.pow(1 - t, 1.35);
}

/** World positions along the deck edge, used for launches and the waterfall of sparks. */
export const bridgePoint = (t: number, y = DECK, across = 0) => new Vector3(across, y, t * SPAN).applyMatrix4(PLACE);

export function buildBridge(b: Builder, lamp: (p: Vector3, size: number, at: number) => void) {
  b.transform = PLACE;
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const glow = (x: number, y: number, z: number, size: number, at: number) => lamp(v(x, y, z).applyMatrix4(PLACE), size, at);

  for (const z of [0, SPAN]) {
    // River pier with pointed cutwaters, stepping in towards the deck.
    for (const [w, d, y, h] of [[17, 13, -4, 7.5], [15.6, 11.4, 3.5, 7], [14.6, 10.4, 10.5, 1.4]]) {
      const s = new Shape();
      s.moveTo(-w + 6, -d / 2); s.lineTo(w - 6, -d / 2); s.quadraticCurveTo(w - 1, -d / 2, w + 1, 0); s.quadraticCurveTo(w - 1, d / 2, w - 6, d / 2);
      s.lineTo(-w + 6, d / 2); s.quadraticCurveTo(-w + 1, d / 2, -w - 1, 0); s.quadraticCurveTo(-w + 1, -d / 2, -w + 6, -d / 2);
      b.add(new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(0, y + h, z), STONE, 2);
    }
    // Triumphal arch.
    const gate = new Shape();
    gate.moveTo(-10.4, 0); gate.lineTo(10.4, 0); gate.lineTo(9.8, 27); gate.lineTo(-9.8, 27); gate.closePath();
    const hole = new Path();
    hole.moveTo(-3.7, 0.4); hole.lineTo(3.7, 0.4); hole.lineTo(3.7, 14); hole.absarc(0, 14, 3.7, 0, Math.PI, false); hole.closePath();
    gate.holes.push(hole);
    b.add(new ExtrudeGeometry(gate, { depth: 8, bevelEnabled: false, curveSegments: 14 }).translate(0, DECK - 2.2, z - 4), STONE, 2);
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) { // corner piers and arch surround
        b.box(s * 9.4, DECK - 2.2, z + f * 4.1, 2.6, 27, 1.2, STONE, 2);
        b.box(s * 4.8, DECK - 2.2, z + f * 4.2, 1.1, 16.4, 0.7, STONE, 2);
      }
      for (const f of [-1, 1]) glow(s * 7, DECK + 2, z + f * 6.5, 11, 0.1);
    }
    b.box(0, DECK + 18.6, z, 22.4, 0.8, 10.2, STONE, 2);
    b.box(0, DECK + 24.6, z, 23, 1.2, 11, STONE, 2);
    b.box(0, DECK + 25.8, z, 24.6, 1, 12.4, STONE, 2);
    b.box(0, DECK + 26.8, z, 21, 4.4, 9, STONE, 2);
    b.box(0, DECK + 31.2, z, 22.2, 0.9, 10, STONE, 2);
    for (const f of [-1, 1]) b.cylinder(0, DECK + 20.2, z + f * 4.4, 1.7, 3.6, STONE, 2, 10); // crest
  }

  // Deck with stiffening trusses.
  b.box(0, DECK - 2.4, SPAN / 2, 14.6, 1, SPAN + SIDE * 2, PAINT, 4);
  for (const s of [-1, 1]) {
    const x = s * 7.3;
    b.box(x, DECK + 1.5, SPAN / 2, 0.35, 0.3, SPAN + SIDE * 2, PAINT, 4);
    b.box(x, DECK - 1.5, SPAN / 2, 0.5, 0.5, SPAN + SIDE * 2, PAINT, 4);
    for (let z = -SIDE; z < SPAN + SIDE; z += 3.6) {
      b.bar(v(x, DECK - 1.2, z), v(x, DECK + 1.5, z + 3.6), 0.16, 0.2, PAINT, 4);
      b.bar(v(x, DECK + 1.5, z), v(x, DECK - 1.2, z + 3.6), 0.16, 0.2, PAINT, 4);
    }
    // Twin chains of flat links, hangers and the famous string of bulbs.
    for (let z = -SIDE; z < SPAN + SIDE - 0.1; z += 3.6) {
      const z2 = Math.min(z + 3.6, SPAN + SIDE), y1 = chainY(z), y2 = chainY(z2);
      for (const dy of [0, 1.5]) b.bar(v(x, y1 + dy, z), v(x, y2 + dy, z2), 0.55, 0.62, PAINT, 4);
      if (y1 > DECK + 2) b.box(x, DECK + 1.5, z, 0.2, y1 - DECK - 1.5, 0.2, PAINT, 4);
      const at = 0.12 + (0.5 * (z + SIDE)) / (SPAN + SIDE * 2);
      glow(x, y1 + 2.4, z, 4.6, at); glow(x, (y1 + y2) / 2 + 2.4, (z + z2) / 2, 4.6, at);
    }
    for (let z = -SIDE + 9; z < SPAN + SIDE; z += 22) { b.box(x, DECK + 1.5, z, 0.25, 4.4, 0.25, PAINT, 1); glow(x, DECK + 6.4, z, 5, 0.08); }
    // Abutments with the lions.
    for (const [z, f] of [[-SIDE - 7, 1], [SPAN + SIDE + 7, -1]]) {
      b.box(s * 9.5, 0, z, 7, DECK + 1, 15, STONE, 2);
      b.box(s * 9.5, DECK + 1, z, 5.4, 3, 9, STONE, 2);
      const y = DECK + 4;
      b.box(s * 9.5, y, z - f * 0.6, 1.9, 1.9, 5, STONE, 2);
      b.cylinder(s * 9.5, y + 0.8, z + f * 2, 1.35, 2.5, STONE, 2, 9, 1.05);
      b.box(s * 9.5, y + 2, z + f * 3.1, 1.1, 1, 1.3, STONE, 2);
      for (const w of [-0.65, 0.65]) b.box(s * 9.5 + w, y, z + f * 3.4, 0.55, 0.6, 2.6, STONE, 2);
    }
  }
  b.transform = null;
}
