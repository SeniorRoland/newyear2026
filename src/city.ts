import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry,
  Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, Points, ShaderMaterial, SphereGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLASH_GLSL, NOISE_GLSL, type FlashLights } from './light';

/** Surface types understood by the building shader. */
const HOUSE = 0, STONE = 1, ROOF = 2, DARK = 3;
const UP = new Vector3(0, 1, 0);

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

class Builder {
  private parts: BufferGeometry[] = [];

  add(geo: BufferGeometry, kind: number, seed = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const n = g.attributes.position.count;
    const info = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { info[i * 2] = kind; info[i * 2 + 1] = seed; }
    g.setAttribute('aInfo', new BufferAttribute(info, 2));
    this.parts.push(g);
  }
  /** Box standing on y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, kind: number, seed = 0) {
    this.add(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), kind, seed);
  }
  spire(x: number, y: number, z: number, r: number, h: number, kind = ROOF, sides = 4) {
    const g = new ConeGeometry(r, h, sides, 1);
    if (sides === 4) g.rotateY(Math.PI / 4);
    this.add(g.translate(x, y + h / 2, z), kind);
  }
  /** Hipped roof with its ridge along x. */
  roof(x: number, y: number, z: number, w: number, h: number, d: number) {
    const a = w / 2, b = d / 2, r = Math.max(0, a - b * 0.8);
    const p = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-r, h, 0], [r, h, 0]];
    const idx = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(idx.flatMap((i) => p[i])), 3));
    g.computeVertexNormals();
    this.add(g.translate(x, y, z), ROOF);
  }
  lathe(x: number, y: number, z: number, profile: [number, number][], kind: number, sides = 16) {
    this.add(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), sides).translate(x, y, z), kind);
  }
  merge() { return mergeGeometries(this.parts); }
}

function parliament(b: Builder, cx: number, front: number) {
  const z = front - 30;
  b.box(cx, 0, z, 268, 8, 62, STONE);
  b.box(cx, 8, z - 2, 262, 20, 50, STONE, 1);
  b.roof(cx - 82, 28, z - 2, 98, 13, 50);
  b.roof(cx + 82, 28, z - 2, 98, 13, 50);
  // Chambers on both sides, each with four corner turrets.
  for (const s of [-1, 1]) {
    const x = cx + s * 70;
    b.box(x, 8, z + 3, 40, 31, 58, STONE, 2);
    b.roof(x, 39, z + 3, 40, 17, 58);
    for (const dx of [-19, 19]) for (const dz of [-27, 27]) {
      b.box(x + dx, 8, z + 3 + dz, 5, 41, 5, STONE);
      b.spire(x + dx, 49, z + 3 + dz, 3.8, 17);
    }
    const ex = cx + s * 126;
    b.box(ex, 8, z, 18, 27, 60, STONE, 3);
    b.roof(ex, 35, z, 18, 9, 60);
    for (const dz of [-28, 28]) { b.box(ex + s * 7, 8, z + dz, 5, 33, 5, STONE); b.spire(ex + s * 7, 41, z + dz, 3.8, 14); }
  }
  // Pinnacles along the river front.
  for (let i = 0; i <= 44; i++) {
    const x = cx - 129 + i * (258 / 44);
    b.box(x, 8, front - 6.5, 1.5, 22, 1.8, STONE);
    b.spire(x, 30, front - 6.5, 1.3, 6.5, STONE);
  }
  // Centre: block, main towers, drum and the 96 m dome.
  b.box(cx, 8, z, 46, 32, 62, STONE, 4);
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

function basilica(b: Builder, x: number, z: number) {
  b.box(x, 0, z, 50, 36, 70, STONE, 5);
  for (const s of [-1, 1]) { b.box(x + s * 20, 36, z + 30, 11, 24, 11, STONE); b.spire(x + s * 20, 60, z + 30, 7, 12, ROOF, 8); }
  b.add(new CylinderGeometry(13, 13, 20, 20).translate(x, 46, z), STONE);
  b.lathe(x, 56, z, [[13.5, 0], [12.5, 6], [9.5, 11], [5, 14.5], [2, 16]], ROOF, 20);
  b.add(new CylinderGeometry(2, 2, 6, 8).translate(x, 75, z), STONE);
  b.spire(x, 78, z, 2.4, 8, ROOF, 8);
}

function houses(b: Builder) {
  const rand = rng(2027);
  for (let row = 0; row < 9; row++) {
    for (let x = -1100; x < 1100;) {
      const w = 18 + rand() * 26, h = 17 + rand() * 9 + Math.min(row, 4) * 4, d = 30;
      const z = -372 - row * 48;
      const nearParliament = row < 2 && x + w > -260 && x < 30;
      const nearBasilica = row < 3 && x + w > 55 && x < 115;
      if (!nearParliament && !nearBasilica) {
        b.box(x + w / 2, 0, z, w - 0.6, h, d, HOUSE, 1 + rand() * 90);
        b.roof(x + w / 2, h, z, w, 5 + rand() * 6, d + 2);
        if (rand() < 0.16) { b.box(x + 5, h, z + 11, 6, 9, 6, HOUSE, 3); b.spire(x + 5, h + 9, z + 11, 5, 10); }
      }
      x += w;
    }
  }
  b.box(0, 0, -349, 7000, 5, 26, DARK); // Pest embankment
  b.box(0, -3, -1850, 7000, 3.2, 3000, DARK); // land behind the city
}

const BRIDGE_X = 148, DECK = 15, TOWERS = [-140, -268], TOWER_H = 47;

/** Height of the chain above the deck at a given z. */
function chainY(z: number) {
  const [a, b] = TOWERS;
  if (z <= a && z >= b) { const t = (z - (a + b) / 2) / ((a - b) / 2); return DECK + 4 + (TOWER_H - DECK - 6) * t * t; }
  const t = z > a ? (z - a) / 148 : (b - z) / 66;
  return DECK + 2 + (TOWER_H - DECK - 4) * Math.pow(1 - Math.min(t, 1), 1.5);
}

function bridge(b: Builder) {
  b.box(BRIDGE_X, DECK - 2.5, -160, 14, 2.5, 360, DARK);
  for (const z of TOWERS) {
    b.box(BRIDGE_X, 0, z, 27, DECK - 2, 15, STONE);
    for (const s of [-1, 1]) b.box(BRIDGE_X + s * 8.5, DECK - 2, z, 6.5, 25, 10, STONE);
    b.box(BRIDGE_X, DECK + 19, z, 23.5, TOWER_H - DECK - 19, 10, STONE);
    b.box(BRIDGE_X, TOWER_H, z, 27, 2.4, 13, STONE);
  }
  for (const s of [-1, 1]) for (let z = 8; z > -334; z -= 6) {
    const y0 = chainY(z), y1 = chainY(z - 6), x = BRIDGE_X + s * 7.5;
    const from = new Vector3(x, y0, z), to = new Vector3(x, y1, z - 6);
    const dir = to.clone().sub(from), len = dir.length();
    const g = new BoxGeometry(0.7, len, 1.1);
    g.applyMatrix4(new Matrix4().lookAt(new Vector3(), dir, UP).multiply(new Matrix4().makeRotationX(Math.PI / 2)));
    b.add(g.translate(x, (y0 + y1) / 2, z - 3), DARK);
    b.box(x, DECK, z, 0.25, Math.max(0.1, y0 - DECK), 0.25, DARK);
  }
}

/** Lamps: bridge chains, deck and both embankments, reflecting in the water. */
function lamps() {
  const pos: number[] = [], data: number[] = [];
  const rand = rng(7);
  const add = (x: number, y: number, z: number, size: number, at: number) => { pos.push(x, y, z); data.push(size, at); };
  for (const s of [-1, 1]) {
    for (let z = 10; z > -335; z -= 3.6) add(BRIDGE_X + s * 7.9, chainY(z) + 0.6, z, 1.5, 0.12 + 0.55 * (10 - z) / 345);
    for (let z = 5; z > -330; z -= 18) add(BRIDGE_X + s * 6.5, DECK + 5, z, 2.2, 0.1);
  }
  for (let x = -1000; x < 1000; x += 17) add(x, 10.5, -337, 2.6, rand() * 0.25);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aData', new BufferAttribute(new Float32Array(data), 2));
  return g;
}

/** A person in a winter coat and bobble hat, about 1.75 m tall. */
function person(armsUp: boolean) {
  const parts: BufferGeometry[] = [
    new LatheGeometry([[0.2, 0.62], [0.27, 0.66], [0.235, 1.05], [0.27, 1.32], [0.2, 1.44], [0.07, 1.5], [0.07, 1.56]].map(([r, h]) => new Vector2(r, h)), 9).scale(1, 1, 0.66),
    new SphereGeometry(0.125, 8, 7).scale(0.92, 1.12, 1).translate(0, 1.64, 0),
    new SphereGeometry(0.14, 8, 5, 0, 6.3, 0, 1.6).translate(0, 1.68, 0),
    new SphereGeometry(0.045, 5, 4).translate(0, 1.85, 0),
  ];
  for (const s of [-1, 1]) {
    parts.push(new CylinderGeometry(0.085, 0.07, 0.7, 6).translate(s * 0.1, 0.35, 0));
    const arm = new CapsuleGeometry(0.06, 0.52, 2, 6);
    parts.push(armsUp ? arm.rotateZ(-s * 0.4).translate(s * 0.37, 1.68, 0) : arm.rotateZ(s * 0.16).translate(s * 0.31, 1.06, 0));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

export class City {
  readonly group = new Group();
  readonly crowd = new Group();
  private readonly life = { value: 0 };
  private readonly scale = { value: 1 };
  private readonly people: { x: number; y: number; z: number; s: number; turn: number; phase: number; waves: boolean }[] = [];
  /** Two silhouettes: hands down and hands up. */
  private readonly groups: InstancedMesh[];
  private readonly m = new Matrix4();
  private readonly v = new Vector3();
  private cheer = 0;

  constructor(flash: FlashLights) {
    const b = new Builder();
    parliament(b, -115, -334);
    basilica(b, 85, -440);
    houses(b);
    bridge(b);
    const material = new ShaderMaterial({
      uniforms: { ...flash.uniforms, uLife: this.life },
      vertexShader: /* glsl */ `
        attribute vec2 aInfo; varying vec2 vInfo; varying vec3 vPos; varying vec3 vN;
        void main() { vInfo = aInfo; vPos = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vInfo; varying vec3 vPos; varying vec3 vN; uniform float uLife;
        ${FLASH_GLSL}${NOISE_GLSL}
        void main() {
          vec3 n = normalize(vN);
          float kind = floor(vInfo.x + 0.5), u = abs(n.x) > abs(n.z) ? vPos.z : vPos.x;
          float grain = 0.8 + 0.4 * noise(vec2(u, vPos.y) * 0.7);
          vec3 albedo, light = vec3(0.035, 0.045, 0.085) * (0.7 + 0.5 * n.y);
          vec3 glow = vec3(0.0);
          if (kind < 0.5) {
            albedo = mix(vec3(0.32, 0.25, 0.19), vec3(0.42, 0.39, 0.34), hash(vec2(vInfo.y, 1.0))) * grain;
            vec2 g = vec2(u / 3.1, vPos.y / 3.9), c = floor(g), f = fract(g);
            float win = step(0.3, f.x) * step(f.x, 0.72) * step(0.25, f.y) * step(f.y, 0.78) * step(abs(n.y), 0.3);
            float h = hash(c + floor(vInfo.y) * 3.7);
            float on = smoothstep(h, h + 0.05, uLife * 0.62 + 0.05);
            vec3 tint = mix(vec3(1.0, 0.52, 0.2), vec3(1.0, 0.8, 0.52), hash(c + 9.0));
            glow = win * on * tint * (0.35 + 0.9 * hash(c + 4.0));
            albedo *= 1.0 - win * 0.6;
            light += vec3(1.0, 0.55, 0.22) * 0.28 * exp(-vPos.y / 7.0) * (0.3 + uLife);
          } else if (kind < 1.5) {
            float side = step(abs(n.y), 0.3);
            // Gothic bays: pilaster, pointed window, cornice between storeys.
            vec2 g = vec2(u / 4.3, vPos.y / 8.2), c = floor(g), f = fract(g);
            float x = abs(f.x - 0.5), top = 0.8 - x * x * 5.5;
            float win = smoothstep(0.24, 0.2, x) * smoothstep(0.14, 0.18, f.y) * smoothstep(top + 0.03, top - 0.03, f.y) * side;
            float mullion = smoothstep(0.02, 0.045, x);
            float pilaster = smoothstep(0.36, 0.42, x) * side;
            float cornice = smoothstep(0.9, 0.93, f.y) * side;
            float shade = 0.62 + 0.38 * max(pilaster, cornice);
            shade *= 1.0 - 0.45 * smoothstep(0.82, 0.9, f.y) * (1.0 - cornice) * side;
            albedo = vec3(0.7, 0.57, 0.4) * grain * shade * (1.0 - 0.86 * win * mullion);
            float up = 0.2 + 0.75 * exp(-fract(vPos.y / 33.0) * 2.6) + 0.35 * smoothstep(45.0, 70.0, vPos.y);
            float on = smoothstep(0.05, 0.75, uLife);
            light += vec3(1.0, 0.6, 0.25) * up * (0.12 + 0.72 * on) * (0.35 + 0.65 * abs(n.z)) * step(-0.4, n.y);
            glow = win * mullion * step(hash(c + 2.0), 0.1 + 0.5 * on) * vec3(1.0, 0.58, 0.24) * 0.3;
          } else if (kind < 2.5) {
            float snow = smoothstep(0.35, 0.75, n.y + 0.35 * noise(vPos.xz * 0.35) - 0.12);
            albedo = mix(vec3(0.17, 0.08, 0.065), vec3(0.72, 0.78, 0.9), snow);
            light += vec3(1.0, 0.6, 0.3) * 0.13 * (0.2 + uLife);
          } else {
            float trodden = 0.45 + 0.55 * smoothstep(0.3, 0.65, fbm(vPos.xz * 0.9));
            albedo = mix(vec3(0.12, 0.13, 0.15), vec3(0.4, 0.44, 0.52) * trodden, smoothstep(0.6, 0.9, n.y));
            light += vec3(1.0, 0.6, 0.3) * 0.08 * uLife;
          }
          for (int i = 0; i < 4; i++) {
            vec3 d = uFlashPos[i] - vPos; float r = length(d);
            light += uFlashColor[i] * (0.25 + 0.75 * max(0.0, dot(n, d / r))) * 0.55 / (1.0 + r * r / 26000.0);
          }
          vec3 col = albedo * light + glow;
          float haze = 1.0 - exp(-max(0.0, distance(vPos, cameraPosition) - 260.0) / 800.0);
          gl_FragColor = vec4(mix(col, vec3(0.046, 0.034, 0.045), haze), 1.0);
        }`,
    });
    this.group.add(new Mesh(b.merge(), material));

    const lampPoints = new Points(lamps(), new ShaderMaterial({
      uniforms: { uLife: this.life, uScale: this.scale },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aData; uniform float uLife, uScale; varying float vOn;
        void main() {
          vOn = smoothstep(aData.y, aData.y + 0.04, uLife);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv; gl_PointSize = max(1.6, aData.x * uScale / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying float vOn;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.6) * vOn; gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * 2.2 * a, a); }`,
    }));
    lampPoints.frustumCulled = false;
    this.group.add(lampPoints);

    // Buda quay with the crowd in front of the camera.
    const quay = new Builder();
    quay.box(0, 0, 60, 7000, 4, 96, DARK);
    quay.box(0, 4, 12.6, 7000, 0.9, 0.7, DARK);
    this.crowd.add(new Mesh(quay.merge(), material));

    const rand = rng(31), count = 420;
    const material2 = new MeshBasicMaterial({ color: new Color(0.012, 0.014, 0.024) });
    const [still, waving] = [person(false), person(true)].map((g) => new InstancedMesh(g, material2, count));
    this.groups = [still, waving];
    for (let i = 0; i < count; i++) {
      const near = Math.pow(rand(), 0.8);
      this.people.push({
        x: (rand() - 0.5) * (95 - near * 45) - 2, y: 4, z: 14 + near * 26, s: 0.88 + rand() * 0.2,
        turn: Math.PI + (rand() - 0.5) * 1.3, phase: rand() * 6.28, waves: rand() < 0.35,
      });
    }
    for (const g of this.groups) { g.frustumCulled = false; this.crowd.add(g); }
  }

  setCheer(v: number) { this.cheer = v; }

  update(time: number, life: number, pointScale: number, still: boolean) {
    this.life.value = life;
    this.scale.value = pointScale;
    const n = Math.round(this.people.length * (0.14 + 0.86 * life));
    const used = [0, 0];
    for (let i = 0; i < n; i++) {
      const p = this.people[i];
      const hop = still ? 0 : Math.max(0, Math.sin(time * 7 + p.phase)) * 0.16 * this.cheer;
      const sway = still ? 0 : Math.sin(time * 0.9 + p.phase) * 0.06;
      const g = p.waves && this.cheer > 0.5 ? 1 : 0;
      this.m.makeRotationY(p.turn + sway).scale(this.v.setScalar(p.s)).setPosition(p.x + sway, p.y + hop, p.z);
      this.groups[g].setMatrixAt(used[g]++, this.m);
    }
    this.groups.forEach((g, i) => { g.count = used[i]; g.instanceMatrix.needsUpdate = true; });
  }
}
