import { BufferAttribute, BufferGeometry } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUAY } from './budapest';
import { PAINT, ROOF, STONE, type Builder } from './builder';

/** Kind and seed for the model's materials: walls (openness is added to the seed), roofs, green trims, dark spires. */
const MATERIALS = [[STONE, 3], [ROOF, 9], [PAINT, 4], [PAINT, 1]];

/** The Parliament model packed by tools/build-parliament.mjs. */
export async function loadParliament() {
  const res = await fetch(`${import.meta.env.BASE_URL}parliament.bin`);
  if (!res.ok) throw new Error(`parliament.bin: ${res.status}`);
  return res.arrayBuffer();
}

export function buildParliament(b: Builder, data: ArrayBuffer) {
  const [vertices, indices] = new Uint32Array(data, 0, 2);
  const pos = new Int16Array(data, 8, vertices * 3), index = new Uint16Array(data, 8 + vertices * 6, indices);
  const material = new Uint8Array(data, 8 + vertices * 6 + indices * 2, vertices);
  const open = new Uint8Array(data, 8 + vertices * 7 + indices * 2, indices);
  MATERIALS.forEach(([kind, seed], id) => {
    const corners: number[] = [], info: number[] = [];
    index.forEach((i, at) => {
      if (material[i] !== id) return;
      corners.push(pos[i * 3] / 200, pos[i * 3 + 1] / 200 + QUAY.high, pos[i * 3 + 2] / 200);
      info.push(kind, seed + (kind === STONE ? (open[at] / 255) * 0.99 : 0), QUAY.high);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    // Smooth domes and columns, crisp edges elsewhere.
    const { position, normal } = toCreasedNormals(g, 0.6).attributes;
    b.raw([...position.array], [...normal.array], info);
  });
}
