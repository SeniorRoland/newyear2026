import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Points, type Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { FLASH_GLSL, NOISE_GLSL, type FlashLights } from './light';

export type Kind = 'sphere' | 'willow' | 'crackle';
export interface FireworkSounds { whistle(): void; boom(size: number, crackle: boolean): void }

interface Spark {
  origin: Vector3; vel: Vector3; color: Color;
  birth: number; life: number; size: number; drag: number; gravity: number; lag: number; twinkle: number;
}

const PALETTE = ['#ff3b30', '#ffb020', '#35e07a', '#3fa7ff', '#b45cff', '#ff5fa8', '#fff0c8'].map((c) => new Color(c));
const GOLD = new Color('#ffb54a');
const RISE = 1.25;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function onSphere(out: Vector3) {
  const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return out.set(r * Math.cos(a), z, r * Math.sin(a));
}

/** Ring buffer of points whose motion is computed entirely on the GPU. */
class SparkBuffer {
  readonly points: Points;
  private readonly geo = new BufferGeometry();
  private readonly attrs: Record<'position' | 'aVel' | 'aColor' | 'aTime' | 'aMotion', BufferAttribute>;
  private cursor = 0;
  private from = 0;
  private written = 0;

  constructor(private readonly capacity: number, material: ShaderMaterial) {
    const make = (n: number) => new BufferAttribute(new Float32Array(capacity * n), n).setUsage(DynamicDrawUsage);
    this.attrs = { position: make(3), aVel: make(3), aColor: make(3), aTime: make(3), aMotion: make(4) };
    (this.attrs.aTime.array as Float32Array).fill(-1000);
    for (const [name, a] of Object.entries(this.attrs)) this.geo.setAttribute(name, a);
    this.points = new Points(this.geo, material);
    this.points.frustumCulled = false;
  }

  push(s: Spark) {
    const i = this.cursor, a = this.attrs;
    a.position.setXYZ(i, s.origin.x, s.origin.y, s.origin.z);
    a.aVel.setXYZ(i, s.vel.x, s.vel.y, s.vel.z);
    a.aColor.setXYZ(i, s.color.r, s.color.g, s.color.b);
    a.aTime.setXYZ(i, s.birth, s.life, s.lag);
    a.aMotion.setXYZW(i, s.size, s.drag, s.gravity, s.twinkle);
    this.cursor = (i + 1) % this.capacity;
    this.written++;
  }

  flush() {
    if (!this.written) return;
    const n = Math.min(this.written, this.capacity);
    const ranges: [number, number][] = n === this.capacity ? [[0, n]]
      : this.from + n <= this.capacity ? [[this.from, n]]
        : [[this.from, this.capacity - this.from], [0, this.from + n - this.capacity]];
    for (const a of Object.values(this.attrs)) {
      a.clearUpdateRanges();
      for (const [s, c] of ranges) a.addUpdateRange(s * a.itemSize, c * a.itemSize);
      a.needsUpdate = true;
    }
    this.from = this.cursor;
    this.written = 0;
  }
}

const MOTION = /* glsl */ `
attribute vec3 aVel, aColor, aTime; attribute vec4 aMotion;
uniform float uScale;
vec3 place(float t) {
  vec3 p = position + aVel * (1.0 - exp(-aMotion.y * t)) / aMotion.y;
  p.y -= aMotion.z * (t - (1.0 - exp(-aMotion.y * t)) / aMotion.y);
  p.x += 1.6 * t * step(0.01, aMotion.z);
  return p;
}`;

export class Fireworks {
  readonly group = new Group();
  /** Share of sparks to emit, lowered on slow devices. */
  density = 1;
  private readonly uniforms: { uTime: { value: number }; uScale: { value: number } };
  private readonly sparks: SparkBuffer;
  private readonly smoke: SparkBuffer;
  private readonly queue: { at: number; run: () => void }[] = [];
  private time = 0;

  constructor(private readonly flash: FlashLights, private readonly sounds: FireworkSounds, private readonly calm: boolean, uScale: { value: number }) {
    this.uniforms = { uTime: { value: 0 }, uScale };
    this.sparks = new SparkBuffer(64000, new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `uniform float uTime; ${MOTION}
        varying vec3 vColor;
        void main() {
          float age = uTime - aTime.x, t = age - aTime.z, k = age / aTime.y;
          if (age < 0.0 || t < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
          vec4 mv = modelViewMatrix * vec4(place(t), 1.0);
          float trail = exp(-aTime.z * 3.2);
          float fade = pow(1.0 - k, 1.4) * trail;
          float rnd = fract(sin(dot(aVel.xy, vec2(12.98, 78.23))) * 43758.5);
          float blink = step(0.55, fract(rnd * 17.0 + uTime * (7.0 + 6.0 * rnd)));
          fade *= mix(1.0, blink * 1.9, aMotion.w * smoothstep(0.35, 0.55, k));
          vColor = mix(vec3(1.0, 0.95, 0.85), aColor, smoothstep(0.0, 0.16, k + aTime.z)) * fade * 2.6;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aMotion.x * (0.55 + 0.45 * trail) * uScale / -mv.z, 1.4, 60.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.8); gl_FragColor = vec4(vColor * a, a); }`,
    }));
    this.smoke = new SparkBuffer(220, new ShaderMaterial({
      uniforms: { ...flash.uniforms, ...this.uniforms }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `${MOTION}${FLASH_GLSL}
        varying vec3 vLight; varying float vAlpha; varying vec2 vSeed;
        void main() {
          float t = uTime - aTime.x, k = t / aTime.y;
          if (t < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
          vec3 p = place(t); vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vLight = vec3(0.03, 0.028, 0.04);
          for (int i = 0; i < 4; i++) { float r = distance(uFlashPos[i], p); vLight += uFlashColor[i] * 0.16 / (1.0 + r * r / 3500.0); }
          vAlpha = smoothstep(0.0, 0.08, k) * pow(1.0 - k, 1.5) * 0.24; vSeed = aVel.xy;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(700.0, aMotion.x * (1.0 + 1.6 * k) * uScale / -mv.z);
        }`,
      fragmentShader: /* glsl */ `${NOISE_GLSL}
        varying vec3 vLight; varying float vAlpha; varying vec2 vSeed;
        void main() {
          vec2 c = gl_PointCoord - 0.5; float soft = smoothstep(0.5, 0.05, length(c));
          float a = soft * smoothstep(0.2, 0.75, fbm(gl_PointCoord * 3.0 + vSeed)) * vAlpha;
          gl_FragColor = vec4(vLight, a);
        }`,
    }));
    this.smoke.points.renderOrder = 1;
    this.sparks.points.renderOrder = 2;
    this.group.add(this.smoke.points, this.sparks.points);
  }

  /** Sends a rocket from a barge or the bridge; `size` 1 suits a burst about 330 m away. */
  launch(start: Vector3, target: Vector3, kind: Kind, size = 1) {
    const drag = 1.5;
    const vel = target.clone().sub(start).multiplyScalar(drag / (1 - Math.exp(-drag * RISE)));
    const jitter = new Vector3();
    for (let i = 0; i < 46; i++) {
      onSphere(jitter).multiplyScalar(i * 0.022 * size);
      this.sparks.push({
        origin: start.clone().add(jitter), vel, color: GOLD, birth: this.time, life: RISE + 0.35,
        size: (i ? 1.5 : 3) * size, drag, gravity: 0, lag: i * 0.011, twinkle: 0,
      });
    }
    // Muzzle flash and smoke on the deck.
    this.puff(start, 26, 2, GOLD);
    this.flash.add(start.clone().setY(start.y + 8), GOLD, this.calm ? 0.05 : 0.2);
    this.sounds.whistle();
    this.at(RISE, () => this.burst(target, kind, size));
  }

  /** Golden curtain of sparks pouring from the bridge into the river. */
  waterfall(from: Vector3, to: Vector3, seconds: number) {
    const n = Math.round(260 * this.density), side = new Vector3();
    for (let t = 0; t < seconds; t += 0.25)
      for (let i = 0; i < n / 4; i++) {
        const vel = onSphere(side).clone().multiplyScalar(2.4).setY(-3 - Math.random() * 3);
        const origin = from.clone().lerp(to, Math.random()), birth = this.time + t + Math.random() * 0.25, life = 1.5 + Math.random() * 0.9;
        for (let j = 0; j < 3; j++)
          this.sparks.push({ origin, vel, color: GOLD, birth, life, size: 3.4, drag: 0.9, gravity: 7, lag: j * 0.07, twinkle: 0.4 });
      }
    for (let t = 0; t < seconds; t += 1.2)
      this.at(t, () => this.flash.add(from.clone().lerp(to, Math.random()), GOLD, this.calm ? 0.1 : 0.45));
  }

  private puff(at: Vector3, size: number, count: number, color: Color) {
    const dir = new Vector3();
    for (let i = 0; i < count; i++)
      this.smoke.push({
        origin: at.clone().add(onSphere(dir).multiplyScalar(size * 0.24)), vel: onSphere(dir).clone().multiplyScalar(size * 0.19), color,
        birth: this.time, life: 7 + Math.random() * 3, size, drag: 0.9, gravity: 0.5, lag: 0, twinkle: 0,
      });
  }

  private burst(at: Vector3, kind: Kind, size: number) {
    const color = kind === 'willow' ? GOLD : pick(PALETTE);
    const second = Math.random() < 0.5 ? color : pick(PALETTE);
    const cfg = {
      sphere: { stars: 240, trail: 9, gap: 0.028, speed: 105, life: 2.7, drag: 1.45, gravity: 9, size: 2.6, twinkle: 0 },
      willow: { stars: 120, trail: 24, gap: 0.05, speed: 78, life: 4.6, drag: 1.15, gravity: 13, size: 2, twinkle: 0.35 },
      crackle: { stars: 300, trail: 4, gap: 0.03, speed: 92, life: 3.3, drag: 1.6, gravity: 7, size: 2.5, twinkle: 1 },
    }[kind];
    const dir = new Vector3();
    const stars = Math.round(cfg.stars * this.density);
    for (let i = 0; i < stars; i++) {
      const inner = kind === 'sphere' && i % 3 === 0;
      const vel = onSphere(dir).clone().multiplyScalar(cfg.speed * size * (inner ? 0.5 : 0.88 + Math.random() * 0.18));
      const life = cfg.life * (0.8 + Math.random() * 0.25);
      for (let j = 0; j < cfg.trail; j++)
        this.sparks.push({
          origin: at, vel, color: inner ? second : color, birth: this.time, life, size: (j ? cfg.size * 0.8 : cfg.size * 1.4) * size,
          drag: cfg.drag, gravity: cfg.gravity * size, lag: j * cfg.gap, twinkle: cfg.twinkle,
        });
    }
    this.puff(at, 75 * size, 4, color);
    this.flash.add(at, color, (this.calm ? 0.35 : 1.5) * Math.min(size, 1.6));
    this.sounds.boom(Math.min(1.3, size), kind === 'crackle');
  }

  /** Writes text on the sky with sparks that fly out from the centre and hover. */
  writeText(text: string, center: Vector3, facing: Quaternion, width: number, seconds: number) {
    const canvas = document.createElement('canvas');
    canvas.width = 400; canvas.height = 150;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.font = 'bold 150px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(text, 200, 82, 390);
    const px = ctx.getImageData(0, 0, 400, 150).data;
    const step = this.density < 0.7 ? 4 : 3, k = width / 400, drag = 2.2;
    for (let y = 0; y < 150; y += step) for (let x = 0; x < 400; x += step) {
      if (px[(y * 400 + x) * 4 + 3] < 128) continue;
      const offset = new Vector3((x - 200 + Math.random() * 1.5) * k, (75 - y + Math.random() * 1.5) * k, (Math.random() - 0.5) * 3).applyQuaternion(facing);
      const color = GOLD.clone().lerp(PALETTE[6], Math.random() * 0.7);
      for (let j = 0; j < 3; j++)
        this.sparks.push({
          origin: center, vel: offset.clone().multiplyScalar(drag), color, birth: this.time, life: seconds * (0.9 + Math.random() * 0.2),
          size: 2.6 * (width / 330), drag, gravity: 0, lag: j * 0.05, twinkle: 0.3,
        });
    }
    this.flash.add(center, GOLD, this.calm ? 0.4 : 2);
    this.sounds.boom(1.6, true);
  }

  update(dt: number) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    for (let i = this.queue.length - 1; i >= 0; i--)
      if (this.queue[i].at <= this.time) this.queue.splice(i, 1)[0].run();
    this.sparks.flush();
    this.smoke.flush();
  }

  private at(delay: number, run: () => void) { this.queue.push({ at: this.time + delay, run }); }
}
