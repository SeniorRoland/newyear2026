import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, type PerspectiveCamera, PlaneGeometry, Points, Euler, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { Card } from './card';
import { LINE_HEIGHT, fitText } from './layout';

/** Cool colours set the message apart from the golden year. */
const MESSAGE = new Color('#35b8ff');
const SENDER = new Color('#ff62ae');
const WHITE = new Color('#ffffff');
/** Close, so that circling the text keeps the viewer clear of the houses behind. */
const DISTANCE = 28;
/** Extra layers of sparks behind the front face give the letters depth. */
const BACK_LAYERS = 3;
const TURN = new Quaternion(), ANGLES = new Euler();
const font = (size: number, italic = false) => `${italic ? 'italic ' : ''}bold ${size}px Georgia, "Times New Roman", serif`;

/** The message and its sender, written with sparks that hover over the quay until dismissed. */
export class SkyText {
  /** Centred on the text; its position is the pivot the viewpoint circles. */
  readonly group = new Group();
  private readonly uniforms = { uAge: { value: 0 }, uFade: { value: 0 }, uScale: { value: 1 }, uUnit: { value: 0 } };
  private readonly home = new Vector3();
  private readonly facing = new Quaternion();
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly shade: Mesh<PlaneGeometry, ShaderMaterial>;
  private shown = false;

  constructor(private readonly card: Card, private readonly still: boolean, pointScale: { value: number }) {
    this.uniforms.uScale = pointScale;
    this.points = new Points(new BufferGeometry(), new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aFrom, aColor; attribute vec3 aStyle; uniform float uAge, uFade, uScale, uUnit; varying vec3 vColor;
        void main() {
          float t = uAge - aStyle.x;
          if (t < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
          vec3 p = mix(aFrom, position, 1.0 - exp(-2.6 * t));
          // Each line rides its own slow wave; uUnit is one screen pixel, or 0 when motion is reduced.
          float row = aFrom.y * 0.35, wave = uAge * 0.8 + position.x * 0.07;
          p.y += uUnit * (4.0 * sin(uAge * 0.9 + row) + 2.0 * sin(wave * 1.3));
          p.x += uUnit * 3.0 * sin(uAge * 0.55 + row * 1.7);
          p.z += uUnit * (9.0 * sin(wave + row) + 1.5 * sin(uAge * 1.7 + aStyle.z * 40.0));
          float shimmer = 0.86 + 0.14 * sin(uAge * (2.0 + 3.0 * aStyle.z) + aStyle.z * 60.0);
          vColor = mix(vec3(1.0, 0.95, 0.85) * 2.0, aColor * 0.95, smoothstep(0.0, 1.4, t)) * shimmer * uFade;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(1.5, aStyle.y * uScale / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.25, d); gl_FragColor = vec4(vColor * a, a); }`,
    }));
    // Darkens the sky behind the text so passing rockets do not drown it.
    this.shade = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAge, uFade; varying vec2 vUv;
        void main() {
          vec2 e = smoothstep(0.0, 0.22, vUv) * smoothstep(1.0, 0.78, vUv);
          gl_FragColor = vec4(0.006, 0.009, 0.02, 0.62 * e.x * e.y * uFade * smoothstep(0.0, 1.5, uAge));
        }`,
    }));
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

  /** Tilting by hand replaces the part of the downward view the ground does not allow. */
  update(dt: number, tilt = 0) {
    this.uniforms.uAge.value += dt;
    const t = this.uniforms.uAge.value, sway = this.still ? 0 : 1 - Math.exp(-t * 0.4);
    this.group.position.copy(this.home);
    this.group.position.y += sway * 0.01 * DISTANCE * Math.sin(t * 0.62);
    this.group.quaternion.copy(this.facing).multiply(TURN.setFromEuler(ANGLES.set(tilt + sway * 0.035 * Math.sin(t * 0.47), sway * 0.05 * Math.sin(t * 0.38), sway * 0.012 * Math.sin(t * 0.53))));
    if (!this.shown) this.uniforms.uFade.value = Math.max(0, this.uniforms.uFade.value - dt / 0.9);
    this.group.visible = this.uniforms.uFade.value > 0;
  }

  get pivot() { return this.home; }

  /** Draws the text in front of the camera, one spark per few pixels; run again when the screen changes. */
  layout(camera: PerspectiveCamera) {
    if (!this.shown) return;
    const w = innerWidth, h = innerHeight, portrait = w < h;
    // In landscape the mute button sits beside the first line.
    const width = portrait ? w * 0.92 : Math.min(w - 250, 860), top = h * (portrait ? 0.1 : 0.05), height = h * (portrait ? 0.46 : 0.56);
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
    const start = top + Math.max(0, height - y) * (portrait ? 0.35 : 0.3);

    const unit = (2 * DISTANCE * Math.tan((camera.fov * Math.PI) / 360)) / h; // world units per CSS pixel
    const middle = start + y / 2;
    this.uniforms.uUnit.value = this.still ? 0 : unit;
    this.home.set(0, (h / 2 - middle) * unit, -DISTANCE).applyQuaternion(camera.quaternion).add(camera.position);
    this.facing.copy(camera.quaternion);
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
      const gap = Math.min(2.4, Math.max(1.1, row.size / 21)), delay = 0.2 + n * 0.3 + (row.sender ? 1 : 0);
      for (let v = 0; v < canvas.height / S; v += gap) for (let u = 0; u < canvas.width / S; u += gap) {
        const i = (Math.floor(v * S) * canvas.width + Math.floor(u * S)) * 4;
        if (px[i + 3] < 130) continue;
        const jitter = () => (Math.random() - 0.5) * gap * 0.35;
        // Emoji keep their own colours.
        const tinted = Math.min(px[i], px[i + 1], px[i + 2]) < 235;
        c.copy(row.sender ? SENDER : MESSAGE).lerp(WHITE, Math.random() ** 3 * 0.6);
        if (tinted) c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, 'srgb');
        for (let layer = 0; layer <= BACK_LAYERS; layer++) {
          if (layer && Math.random() < 0.35) continue;
          const dim = layer ? 0.3 - 0.05 * layer : 1;
          position.push((u - canvas.width / S / 2 + jitter()) * unit, (middle - (start + row.y + v - canvas.height / S / 2) + jitter()) * unit, -layer * row.size * 0.075 * unit);
          origin.push(0, (middle - start - row.y) * unit, 0);
          color.push(c.r * dim, c.g * dim, c.b * dim);
          style.push(delay + Math.random() * 0.15, gap * 1.7 * unit, Math.random());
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
