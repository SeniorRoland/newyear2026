import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Group, InstancedBufferAttribute,
  InstancedMesh, LatheGeometry, Matrix4, Points, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUAY, type CityMap } from './budapest';
import { rng } from './builder';
import { FLASH_GLSL, type FlashLights } from './light';

const COAT = 0, TROUSERS = 1, SKIN = 2, HAT = 3, SCARF = 4, DARK = 5, SCREEN = 6, HAIR = 7;
type Look = 'man' | 'woman' | 'phone' | 'sparkler' | 'father';
const LOOKS: Look[] = ['man', 'woman', 'phone', 'sparkler', 'father'];
const COATS = ['#27303f', '#5b2327', '#3a3f33', '#6b5138', '#1d1f26', '#7d7466', '#2b4a52', '#8c3b2e', '#4b3a55', '#a08a5c'];
const HATS = ['#b8b2a4', '#8f2f2f', '#29405c', '#d3a03c', '#2f2f35', '#5e7a52'];
/** Tip of the sparkler in body space. */
const SPARK = new Vector3(0.52, 1.98, 0.42);

/** Builds a winter-dressed figure, 1.75 m tall, facing +z. */
class Figure {
  private readonly parts: BufferGeometry[] = [];
  /** `low` halves the segments for people far from the viewer. */
  constructor(private readonly low: boolean, private readonly offset = new Vector3(), private readonly size = 1) {}
  private seg(n: number) { return this.low ? Math.max(3, Math.ceil(n * 0.55)) : n; }

  add(g: BufferGeometry, part: number, arm = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    geo.scale(this.size, this.size, this.size).translate(this.offset.x, this.offset.y, this.offset.z);
    const n = geo.attributes.position.count, a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) a.set([part, arm], i * 2);
    geo.setAttribute('aPart', new BufferAttribute(a, 2));
    this.parts.push(geo);
  }
  /** Tapered limb between two points. */
  limb(a: Vector3, b: Vector3, r1: number, r2: number, part: number, arm = 0) {
    const d = b.clone().sub(a), len = d.length();
    const m = new Matrix4().lookAt(b, a, Math.abs(d.y) > len * 0.98 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0));
    this.add(new CylinderGeometry(r2, r1, len, this.seg(6), 1, true).rotateX(Math.PI / 2).applyMatrix4(m).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), part, arm);
    if (!this.low) this.add(new SphereGeometry(r2 * 1.03, 6, 4).translate(b.x, b.y, b.z), part, arm);
  }
  ball(x: number, y: number, z: number, r: number, part: number, sx = 1, sy = 1, sz = 1, arm = 0) {
    this.add(new SphereGeometry(r, this.seg(8), this.seg(6)).scale(sx, sy, sz).translate(x, y, z), part, arm);
  }
  body(woman: boolean, arms: 'free' | 'phone' | 'sparkler' | 'hold') {
    const hem = woman ? 0.52 : 0.74;
    const coat: [number, number][] = woman
      ? [[0.26, hem], [0.275, hem + 0.05], [0.215, 0.95], [0.185, 1.06], [0.215, 1.25], [0.2, 1.38], [0.12, 1.46], [0.075, 1.5]]
      : [[0.225, hem], [0.24, hem + 0.05], [0.225, 1.0], [0.245, 1.2], [0.25, 1.33], [0.2, 1.43], [0.1, 1.49], [0.075, 1.52]];
    this.add(new LatheGeometry(coat.map(([r, y]) => new Vector2(r, y)), this.seg(11)).scale(1, 1, 0.68), COAT);
    this.add(new TorusGeometry(woman ? 0.188 : 0.23, 0.018, 3, this.seg(11)).rotateX(Math.PI / 2).scale(1, 1, 0.7).translate(0, woman ? 1.06 : 1.02, 0), DARK);
    for (const s of [-1, 1]) {
      const stance = s * (woman ? 0.085 : 0.11);
      this.limb(new Vector3(s * 0.09, 0.82, 0), new Vector3(stance, 0.45, 0.02), 0.095, 0.072, TROUSERS);
      this.limb(new Vector3(stance, 0.45, 0.02), new Vector3(stance, 0.12, 0), 0.072, 0.055, TROUSERS);
      this.limb(new Vector3(stance, 0.3, 0), new Vector3(stance, 0.07, 0), 0.066, 0.062, DARK);
      this.ball(stance, 0.055, 0.06, 0.065, DARK, 0.85, 0.8, 1.9);
    }
    const W = woman ? 0.205 : 0.245, v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    for (const s of [-1, 1]) {
      const shoulder = v(s * W, 1.38, 0);
      this.ball(shoulder.x, shoulder.y, 0, 0.082, COAT);
      const raised = arms === 'phone' || arms === 'hold' || (arms === 'sparkler' && s > 0);
      const elbow = arms === 'phone' ? v(s * 0.27, 1.22, 0.2) : arms === 'hold' ? v(s * 0.3, 1.32, 0.2) : raised ? v(0.36, 1.45, 0.2) : v(s * (W + 0.055), 1.1, -0.02);
      const hand = arms === 'phone' ? v(s * 0.07, 1.6, 0.34) : arms === 'hold' ? v(s * 0.13, 1.5, 0.2) : raised ? v(0.43, 1.7, 0.33) : v(s * (W + 0.04), 0.84, 0.07);
      const arm = raised ? 0 : s;
      this.limb(shoulder, elbow, 0.075, 0.062, COAT, arm);
      this.limb(elbow, hand, 0.062, 0.05, COAT, arm);
      this.ball(hand.x, hand.y, hand.z, 0.052, DARK, 1, 1.2, 1, arm);
    }
    if (arms === 'phone') { // screen faces the holder
      this.add(new BoxGeometry(0.17, 0.09, 0.012).translate(0, 1.64, 0.37), DARK);
      this.add(new BoxGeometry(0.155, 0.077, 0.004).translate(0, 1.64, 0.362), SCREEN);
    }
    if (arms === 'sparkler') this.limb(v(0.43, 1.7, 0.33), SPARK, 0.006, 0.006, DARK);
    this.head(woman);
  }
  private head(woman: boolean) {
    this.limb(new Vector3(0, 1.46, 0), new Vector3(0, 1.56, 0.01), 0.055, 0.05, SKIN);
    this.ball(0, 1.645, 0.012, 0.1, SKIN, 0.86, 1.15, 0.98);
    this.ball(0, 1.635, 0.112, 0.017, SKIN);
    this.add(new TorusGeometry(0.085, 0.043, this.seg(5), this.seg(10)).rotateX(Math.PI / 2 - 0.12).translate(0, 1.515, 0.005), SCARF);
    this.add(new CapsuleGeometry(0.04, 0.24, 3, 6).scale(1, 1, 0.5).rotateZ(0.1).translate(0.07, 1.36, -0.165), SCARF);
    if (woman) this.ball(0, 1.57, -0.045, 0.12, HAIR, 1, 1.35, 0.72);
    this.add(new SphereGeometry(0.112, this.seg(9), this.seg(5), 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.94, 1.12, 1.02).translate(0, 1.675, 0), HAT);
    this.add(new TorusGeometry(0.102, 0.023, this.seg(4), this.seg(10)).rotateX(Math.PI / 2).translate(0, 1.678, 0.002), HAT);
    this.ball(0, 1.815, 0, 0.036, HAT);
  }
  done() { return this.parts; }
}

function figure(look: Look, low: boolean) {
  const f = new Figure(low);
  f.body(look === 'woman' || look === 'sparkler', look === 'phone' ? 'phone' : look === 'sparkler' ? 'sparkler' : look === 'father' ? 'hold' : 'free');
  const parts = f.done();
  if (look === 'father') { // child riding on the shoulders
    const child = new Figure(low, new Vector3(0, 1.08, -0.06), 0.62);
    child.body(true, 'free');
    parts.push(...child.done());
  }
  return mergeGeometries(parts);
}

export class Crowd {
  readonly group = new Group();
  private readonly uniforms: { uCheer: { value: number } } & FlashLights['uniforms'];
  private readonly meshes: { mesh: InstancedMesh; total: number }[] = [];
  /** Light devices start with fewer people. */
  private readonly base = matchMedia('(pointer: coarse)').matches ? 0.7 : 1;
  private readonly sparkles: Points;
  private readonly sparkShare = { value: 0 };

  constructor(flash: FlashLights, map: CityMap, eye: Vector3, heading: number, pointScale: { value: number }) {
    this.uniforms = { ...flash.uniforms, uCheer: { value: 0 } };
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec2 aPart; attribute vec3 aCoat, aHat; attribute vec2 aMood;
        uniform float uCheer, uTime; varying vec3 vColor, vN, vPos; varying float vGlow;
        void main() {
          vec3 p = position, n = normal; float seed = aMood.x * 6.283;
          if (abs(aPart.y) > 0.5) { // swing the whole arm up from the shoulder
            float lift = aMood.y * uCheer * (2.45 + 0.28 * sin(uTime * 5.0 + seed + aPart.y));
            float c = cos(aPart.y * lift), s = sin(aPart.y * lift); mat2 r = mat2(c, s, -s, c);
            vec2 pivot = vec2(aPart.y * 0.24, 1.38);
            p.xy = r * (p.xy - pivot) + pivot; n.xy = r * n.xy;
          }
          p.x += sin(uTime * 0.8 + seed) * 0.02 * p.y;
          p.y += uCheer * (0.25 + 0.75 * aMood.y) * max(0.0, sin(uTime * 6.0 + seed)) * 0.09;
          float k = aPart.x;
          vColor = k < 0.5 ? aCoat * 0.55 : k < 1.5 ? vec3(0.05, 0.055, 0.075) : k < 2.5 ? vec3(0.62, 0.4, 0.3) : k < 3.5 ? aHat * 0.6
            : k < 4.5 ? mix(vec3(dot(aHat, vec3(0.33))), aHat.yxz, 0.45) * 0.55 : k < 5.5 ? vec3(0.025) : k < 6.5 ? vec3(0.45, 0.6, 0.9) : mix(vec3(0.07, 0.04, 0.025), vec3(0.32, 0.2, 0.09), aMood.x);
          vGlow = step(5.5, k) * step(k, 6.5);
          vec4 w = instanceMatrix * vec4(p, 1.0); vPos = w.xyz; vN = mat3(instanceMatrix) * n;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor, vN, vPos; varying float vGlow; ${FLASH_GLSL}
        void main() {
          vec3 n = normalize(vN), v = normalize(cameraPosition - vPos);
          float rim = pow(1.0 - max(0.0, dot(n, v)), 2.5);
          vec3 lamp = vec3(1.0, 0.62, 0.32) * (0.3 + 0.5 * uLife);
          // Quay lamps from above-left, city glow from across the river, sky from the top.
          vec3 light = vec3(0.05, 0.06, 0.1) * (0.8 + 0.5 * n.y) + lamp * (0.55 * max(0.0, dot(n, normalize(vec3(-0.5, 0.75, 0.45)))) + 0.12);
          light += flashOn(vPos, n) * 1.1;
          vec3 back = lamp * 0.22 + (uFlashColor[0] + uFlashColor[1] + uFlashColor[2] + uFlashColor[3]) * 0.12;
          vec3 col = vColor * light + rim * back * step(0.0, n.y + 0.4) * 0.6;
          gl_FragColor = vec4(mix(col, vColor * 0.9, vGlow), 1.0);
        }`,
    });

    const rand = rng(31), m = new Matrix4(), c = new Color(), sparks: number[] = [], order: number[] = [];
    const spots: { x: number; z: number; look: number; far: boolean }[] = [];
    const wanted = 330;
    for (let tries = 0; spots.length < wanted && tries < 40000; tries++) {
      const a = heading + (rand() - 0.5) * 1.75, d = 8.5 + Math.pow(rand(), 1.6) * 105;
      const x = eye.x + Math.sin(a) * d, z = eye.z - Math.cos(a) * d, inland = z - map.bank('buda', x);
      if (inland < 0.9 || inland > QUAY.width - 2) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 0.62)) continue;
      const r = rand();
      spots.push({ x, z, far: d > 34, look: r < 0.36 ? 0 : r < 0.68 ? 1 : r < 0.82 ? 2 : r < 0.92 ? 3 : 4 });
    }
    for (const far of [false, true]) LOOKS.forEach((look, id) => {
      const own = spots.filter((s) => s.look === id && s.far === far), geo = figure(look, far);
      if (!own.length) return;
      const coat = new Float32Array(own.length * 3), hat = new Float32Array(own.length * 3), mood = new Float32Array(own.length * 2);
      const mesh = new InstancedMesh(geo, material, own.length);
      own.forEach((s, i) => {
        const turn = Math.PI - heading + (rand() - 0.5) * 0.9, size = 0.92 + rand() * 0.16;
        m.makeRotationY(turn).scale(new Vector3(size * (0.95 + rand() * 0.15), size, size)).setPosition(s.x, QUAY.low, s.z);
        mesh.setMatrixAt(i, m);
        c.set(COATS[Math.floor(rand() * COATS.length)]).toArray(coat, i * 3);
        c.set(HATS[Math.floor(rand() * HATS.length)]).toArray(hat, i * 3);
        mood.set([rand(), rand() < 0.55 ? 1 : 0], i * 2);
        if (look === 'sparkler') { sparks.push(...SPARK.clone().applyMatrix4(m).toArray()); order.push((i + 0.5) / own.length); }
      });
      geo.setAttribute('aCoat', new InstancedBufferAttribute(coat, 3));
      geo.setAttribute('aHat', new InstancedBufferAttribute(hat, 3));
      geo.setAttribute('aMood', new InstancedBufferAttribute(mood, 2));
      mesh.frustumCulled = false;
      this.meshes.push({ mesh, total: own.length });
      this.group.add(mesh);
    });

    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(sparks), 3));
    g.setAttribute('aOrder', new BufferAttribute(new Float32Array(order), 1));
    this.sparkles = new Points(g, new ShaderMaterial({
      uniforms: { uTime: flash.uniforms.uTime, uScale: pointScale, uShare: this.sparkShare }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uScale, uShare; attribute float aOrder; varying float vSeed;
        void main() { vSeed = position.x * 7.3; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = step(aOrder, uShare) * 0.62 * uScale / -mv.z; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying float vSeed;
        void main() {
          vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0, a = atan(c.y, c.x), t = floor(uTime * 18.0) + vSeed;
          float ray = pow(abs(sin(a * 5.0 + t * 2.4) * sin(a * 8.0 - t * 4.1)), 5.0);
          float v = (exp(-r * 9.0) * 1.6 + ray * 0.8 * smoothstep(1.0, 0.1, r)) * smoothstep(1.0, 0.7, r);
          gl_FragColor = vec4(vec3(1.0, 0.8, 0.5) * v * 1.6, v);
        }`,
    }));
    this.sparkles.frustumCulled = false;
    this.group.add(this.sparkles);
  }

  /** `life` fills the quay, `share` thins the crowd on slow devices. */
  update(life: number, cheer: number, share: number) {
    this.uniforms.uCheer.value += (cheer - this.uniforms.uCheer.value) * 0.04;
    const k = Math.min(1, 0.3 + 0.7 * life) * share * this.base;
    for (const { mesh, total } of this.meshes) mesh.count = Math.round(total * k);
    this.sparkShare.value = k;
  }
}
