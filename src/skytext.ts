import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, type PerspectiveCamera, PlaneGeometry, Points, Euler, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { Card } from './card';
import { LINE_HEIGHT, fitText } from './layout';

/** Cool colours set the message apart from the golden year. */
const MESSAGE = new Color('#35b8ff');
const SENDER = new Color('#ff62ae');
const WHITE = new Color('#ffffff');
/** Over the middle of the Danube, which is some 400 m wide here. */
const DISTANCE = 200;
/** Further rows of drones behind the front face give the letters depth. */
const BACK_LAYERS = 2;
const UP = new Vector3(0, 1, 0), TURN = new Quaternion(), ANGLES = new Euler();
const font = (size: number, italic = false) => `${italic ? 'italic ' : ''}bold ${size}px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;

/** The message and its sender, written by a swarm of light drones hovering over the Danube until dismissed. */
export class SkyText {
  /** Centred on the text; its position is the pivot the viewpoint circles. */
  readonly group = new Group();
  private readonly uniforms = { uAge: { value: 0 }, uFade: { value: 0 }, uScale: { value: 1 }, uUnit: { value: 1 }, uMove: { value: 1 } };
  private readonly home = new Vector3();
  private readonly facing = new Quaternion();
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly shade: Mesh<PlaneGeometry, ShaderMaterial>;
  private shown = false;

  constructor(private readonly card: Card, private readonly still: boolean, pointScale: { value: number }, nearLayer: number) {
    this.uniforms.uScale = pointScale;
    this.uniforms.uMove.value = still ? 0 : 1;
    this.points = new Points(new BufferGeometry(), new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aFrom, aColor; attribute vec3 aStyle; uniform float uAge, uFade, uScale, uUnit, uMove; varying vec3 vColor;
        void main() {
          float t = uAge - aStyle.x;
          if (t < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
          // Take off from the river first, then glide to the assigned place.
          float lift = smoothstep(0.0, 2.6, t), glide = smoothstep(0.5, 3.4, t);
          vec3 p = vec3(mix(aFrom.x, position.x, glide), mix(aFrom.y, position.y, lift), mix(aFrom.z, position.z, glide));
          // The formation rides slow waves (uUnit is one screen pixel) and every drone corrects its own place a little.
          vec2 q = position.xy / uUnit;
          float own = aStyle.z * 60.0;
          p += uMove * uUnit * vec3(
            1.5 * sin(uAge * 0.5 + q.y * 0.012) + 0.3 * sin(uAge * 1.9 + own),
            4.0 * sin(uAge * 0.8 + q.x * 0.009) + 0.3 * sin(uAge * 2.3 + own * 1.7),
            10.0 * sin(uAge * 0.7 + q.x * 0.011 + q.y * 0.02));
          float shimmer = 0.9 + 0.1 * sin(uAge * (2.0 + 3.0 * aStyle.z) + own);
          vColor = mix(vec3(0.16, 0.18, 0.21), aColor, smoothstep(1.8, 3.4, t)) * shimmer * uFade;
          // Now and then a position light blinks.
          vColor += uMove * uFade * 0.8 * step(0.994, fract(uAge * 0.35 + aStyle.z * 97.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(1.5, aStyle.y * uScale / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.3, d); gl_FragColor = vec4(vColor * a, a); }`,
    }));
    // Darkens the sky behind the text so passing rockets do not drown it.
    this.shade = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAge, uFade; varying vec2 vUv;
        void main() {
          vec2 e = smoothstep(0.0, 0.22, vUv) * smoothstep(1.0, 0.78, vUv);
          gl_FragColor = vec4(0.006, 0.009, 0.02, 0.62 * e.x * e.y * uFade * smoothstep(0.0, 1.5, uAge));
        }`,
    }));
    // The river mirrors the drones only.
    this.shade.layers.set(nearLayer);
    this.shade.renderOrder = 4;
    this.points.renderOrder = 5;
    this.points.frustumCulled = this.shade.frustumCulled = false;
    this.group.add(this.shade, this.points);
    this.group.visible = false;
  }

  show(camera: PerspectiveCamera) {
    this.shown = true;
    this.uniforms.uAge.value = 0;
    this.uniforms.uFade.value = 1;
    this.layout(camera);
  }
  hide() { this.shown = false; }

  /** The swarm itself turns by the part of the view (radians) the camera does not cover, and `back` moves it away along the line of sight. */
  update(dt: number, camera: PerspectiveCamera, turn: { yaw: number; tilt: number; back: number }) {
    this.uniforms.uAge.value += dt;
    const t = this.uniforms.uAge.value, sway = this.still ? 0 : 1 - Math.exp(-t * 0.4);
    this.group.position.copy(this.home).sub(camera.position).multiplyScalar(1 + turn.back).add(camera.position);
    this.group.position.y += sway * 0.008 * DISTANCE * Math.sin(t * 0.62);
    this.group.quaternion.setFromAxisAngle(UP, -turn.yaw).multiply(this.facing).multiply(TURN.setFromEuler(ANGLES.set(turn.tilt + sway * 0.035 * Math.sin(t * 0.47), sway * 0.05 * Math.sin(t * 0.38), sway * 0.012 * Math.sin(t * 0.53))));
    if (!this.shown) this.uniforms.uFade.value = Math.max(0, this.uniforms.uFade.value - dt / 0.9);
    this.group.visible = this.uniforms.uFade.value > 0;
  }

  get pivot() { return this.home; }

  /** Draws the text in front of the camera, one drone per few pixels; run again when the screen changes. */
  layout(camera: PerspectiveCamera) {
    if (!this.shown) return;
    const w = innerWidth, h = innerHeight, portrait = w < h;
    // In landscape the mute button sits beside the first line.
    const width = portrait ? w * 0.94 : Math.min(w - 250, 1080), top = h * (portrait ? 0.1 : 0.05), height = h * (portrait ? 0.48 : 0.58);
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const measure = (italic: boolean) => (s: string, size: number) => { ctx.font = font(size, italic); return ctx.measureText(s).width; };
    const text = fitText(this.card.message, measure(false), width, height * 0.78);
    const from = fitText(this.card.from, measure(true), width, height * 0.2);
    from.size = Math.max(14, Math.min(from.size, Math.round(text.size * 0.9)));

    const rows: { line: string; size: number; y: number; sender: boolean }[] = [];
    let y = 0;
    const add = (lines: string[], size: number, sender: boolean) => {
      for (const line of lines) { rows.push({ line, size, y: y + (size * LINE_HEIGHT) / 2, sender }); y += size * LINE_HEIGHT; }
    };
    add(text.lines, text.size, false);
    y += text.size * 0.35;
    add(from.lines, from.size, true);
    const start = top + Math.max(0, height - y) * 0.5;

    const unit = (2 * DISTANCE * Math.tan((camera.fov * Math.PI) / 360)) / h; // world units per CSS pixel
    const middle = start + y / 2;
    this.uniforms.uUnit.value = unit;
    this.home.set(0, (h / 2 - middle) * unit, -DISTANCE).applyQuaternion(camera.quaternion).add(camera.position);
    this.facing.copy(camera.quaternion);
    const toLocal = this.facing.clone().invert(), ground = new Vector3();
    const S = 2, position: number[] = [], origin: number[] = [], color: number[] = [], style: number[] = [], c = new Color();
    rows.forEach((row, n) => {
      canvas.width = Math.ceil(width + 20) * S;
      canvas.height = Math.ceil(row.size * 1.5) * S;
      ctx.scale(S, S);
      ctx.font = font(row.size, row.sender);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(row.line, canvas.width / S / 2, canvas.height / S / 2);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const gap = Math.max(1.15, row.size / 17), delay = 0.2 + n * 0.25 + (row.sender ? 1 : 0);
      for (let v = 0; v < canvas.height / S; v += gap) for (let u = 0; u < canvas.width / S; u += gap) {
        const i = (Math.floor(v * S) * canvas.width + Math.floor(u * S)) * 4;
        if (px[i + 3] < 130) continue;
        const jitter = () => (Math.random() - 0.5) * gap * 0.12;
        // Emoji keep their own colours.
        const tinted = Math.min(px[i], px[i + 1], px[i + 2]) < 235;
        c.copy(row.sender ? SENDER : MESSAGE).lerp(WHITE, Math.random() ** 3 * 0.6);
        if (tinted) c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, 'srgb');
        for (let layer = 0; layer <= BACK_LAYERS; layer++) {
          const dim = layer ? 0.3 - 0.1 * layer : 1;
          const place: [number, number, number] = [(u - canvas.width / S / 2 + jitter()) * unit, (middle - (start + row.y + v - canvas.height / S / 2) + jitter()) * unit, -layer * row.size * 0.13 * unit];
          position.push(...place);
          // Drones wait on the water below, in a smaller copy of the formation.
          ground.set(place[0] * 0.45, 0, place[1] * 0.45).applyQuaternion(this.facing).setY(1 - this.home.y).applyQuaternion(toLocal);
          origin.push(...(this.still ? place : ground.toArray()));
          color.push(c.r * dim, c.g * dim, c.b * dim);
          style.push(delay + Math.random() * 0.9, gap * 1.25 * unit, Math.random());
        }
      }
    });
    const g = new BufferGeometry();
    for (const [name, data] of Object.entries({ position, aFrom: origin, aColor: color, aStyle: style })) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
    this.points.geometry.dispose();
    this.points.geometry = g;
    this.shade.scale.set((width + 120) * unit, (y + 130) * unit, 1);
    this.shade.position.set(0, 0, -text.size * 0.6 * unit);
  }
}
