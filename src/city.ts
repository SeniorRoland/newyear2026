import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, Group, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { bridgePoint, buildBridge } from './bridge';
import { CityMap, QUAY } from './budapest';
import { Builder, PAINT, ROOF, STONE, rng, surfaceMaterial } from './builder';
import { FLASH_GLSL, HAZE_GLSL, type FlashLights } from './light';
import { buildShips } from './ships';

/** Hipped roof with its ridge along x. */
function roof(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number) {
  const a = w / 2, c = d / 2, r = Math.max(0, a - c * 0.8);
  const p = [[-a, 0, c], [a, 0, c], [a, 0, -c], [-a, 0, -c], [-r, h, 0], [r, h, 0]];
  const idx = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(idx.flatMap((i) => p[i])), 3));
  g.computeVertexNormals();
  b.add(g.translate(x, y, z), ROOF);
}

function parliament(b: Builder, cx: number, front: number) {
  const z = front - 30;
  b.box(cx, 0, z, 268, 8, 62, STONE);
  b.box(cx, 8, z - 2, 262, 20, 50, STONE, 1);
  roof(b, cx - 82, 28, z - 2, 98, 13, 50);
  roof(b, cx + 82, 28, z - 2, 98, 13, 50);
  // Chambers on both sides, each with four corner turrets.
  for (const s of [-1, 1]) {
    const x = cx + s * 70;
    b.box(x, 8, z + 3, 40, 31, 58, STONE, 1);
    roof(b, x, 39, z + 3, 40, 17, 58);
    for (const dx of [-19, 19]) for (const dz of [-27, 27]) {
      b.box(x + dx, 8, z + 3 + dz, 5, 41, 5, STONE);
      b.spire(x + dx, 49, z + 3 + dz, 3.8, 17);
    }
    const ex = cx + s * 126;
    b.box(ex, 8, z, 18, 27, 60, STONE, 1);
    roof(b, ex, 35, z, 18, 9, 60);
    for (const dz of [-28, 28]) { b.box(ex + s * 7, 8, z + dz, 5, 33, 5, STONE); b.spire(ex + s * 7, 41, z + dz, 3.8, 14); }
  }
  // Pinnacles along the river front.
  for (let i = 0; i <= 44; i++) {
    const x = cx - 129 + i * (258 / 44);
    b.box(x, 8, front - 6.5, 1.5, 22, 1.8, STONE);
    b.spire(x, 30, front - 6.5, 1.3, 6.5, STONE);
  }
  // Centre: block, main towers, drum and the 96 m dome.
  b.box(cx, 8, z, 46, 32, 62, STONE, 1);
  for (const s of [-1, 1]) {
    b.box(cx + s * 24, 8, z + 26, 8, 48, 8, STONE);
    b.spire(cx + s * 24, 56, z + 26, 6, 22);
    b.box(cx + s * 24, 8, z - 26, 8, 48, 8, STONE);
    b.spire(cx + s * 24, 56, z - 26, 6, 22);
  }
  b.add(new CylinderGeometry(18, 19, 20, 16).translate(cx, 50, z), STONE);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.box(cx + Math.cos(a) * 20, 38, z + Math.sin(a) * 20, 2, 22, 2, STONE);
    b.spire(cx + Math.cos(a) * 20, 60, z + Math.sin(a) * 20, 1.7, 8, STONE);
  }
  b.lathe(cx, 60, z, [[17.5, 0], [17, 5], [15, 11], [11.5, 16.5], [7, 20.5], [3.2, 23]], ROOF);
  b.add(new CylinderGeometry(2.6, 3, 6, 8).translate(cx, 85, z), STONE);
  b.spire(cx, 88, z, 2.8, 12, ROOF, 8);
}

/** St Stephen's Basilica at its real position. */
function basilica(b: Builder, x: number, z: number) {
  const y = QUAY.high;
  b.box(x, y, z, 55, 28, 84, STONE, 1);
  roof(b, x, y + 28, z, 55, 10, 84);
  for (const s of [-1, 1]) {
    b.box(x + s * 21, y, z + 38, 13, 52, 13, STONE, 1);
    b.lathe(x + s * 21, y + 52, z + 38, [[6.6, 0], [6, 4], [3.4, 7.5], [1.2, 9], [1, 14], [0.1, 17]], ROOF, 12);
  }
  b.box(x, y + 28, z - 8, 30, 14, 30, STONE, 1);
  b.cylinder(x, y + 42, z - 8, 13, 16, STONE, 1, 24);
  b.lathe(x, y + 58, z - 8, [[13.4, 0], [12.6, 6], [9.8, 11], [5.4, 14.6], [2.2, 16]], ROOF, 24);
  b.cylinder(x, y + 74, z - 8, 2, 6, STONE, 0, 10);
  b.spire(x, y + 80, z - 8, 2.4, 8, ROOF, 8);
}

export class City {
  readonly group = new Group();
  /** Decks of the firework barges and launch points along the bridge. */
  readonly launchSites: Vector3[];

  constructor(flash: FlashLights, readonly map: CityMap, pointScale: { value: number }) {
    const b = new Builder(), lampPos: number[] = [], lampData: number[] = [];
    const lamp = (p: Vector3, size: number, at: number) => { lampPos.push(p.x, p.y, p.z); lampData.push(size, at); };
    map.build(b);
    parliament(b, 0, 52);
    basilica(b, 629, -686);
    buildBridge(b, lamp);
    const barges = buildShips(b, map, lamp);
    this.launchSites = [...barges, ...[0.18, 0.5, 0.82].map((t) => bridgePoint(t, 16))];

    // Lamp posts on both embankments.
    const rand = rng(7);
    for (const [side, dir] of [['buda', 1], ['pest', -1]] as const) for (let x = -900; x < 1900; x += 24) {
      for (const [off, y] of [[QUAY.width - 1.2, QUAY.low], [QUAY.width + 9, QUAY.high]]) {
        const z = map.bank(side, x) + dir * off;
        b.add(new CylinderGeometry(0.07, 0.12, 5, 6).translate(x, y + 2.5, z), PAINT, 1);
        b.box(x, y + 5, z, 0.42, 0.55, 0.42, PAINT, 1);
        lamp(new Vector3(x, y + 5.3, z), 4.2, rand() * 0.2);
      }
    }
    const surface = new Mesh(b.merge(), surfaceMaterial(flash));
    surface.frustumCulled = false;
    this.group.add(surface);

    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(lampPos), 3));
    g.setAttribute('aData', new BufferAttribute(new Float32Array(lampData), 2));
    const lamps = new Points(g, new ShaderMaterial({
      uniforms: { ...flash.uniforms, uScale: pointScale }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aData; uniform float uScale; varying float vOn; ${FLASH_GLSL}${HAZE_GLSL}
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float air = hazeAmount(position), size = aData.x * uScale / -mv.z;
          // Humid air dims the lamp itself but widens its halo.
          vOn = smoothstep(aData.y, aData.y + 0.04, uLife + 0.001) * (1.0 - air * 0.65) * min(1.0, 0.45 + size / 5.0);
          gl_Position = projectionMatrix * mv; gl_PointSize = clamp(size * (1.0 + air), 2.2, 120.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vOn;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float v = (exp(-r * 11.0) * 2.4 + 0.22 * pow(max(0.0, 1.0 - r), 2.2)) * vOn;
          gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * v, v);
        }`,
    }));
    lamps.frustumCulled = false;
    this.group.add(lamps);
  }
}
