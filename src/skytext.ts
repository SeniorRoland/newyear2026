import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, type PerspectiveCamera, PlaneGeometry, Points, ShaderMaterial } from 'three';
import type { Card } from './card';
import { LINE_HEIGHT, fitText } from './layout';

/** Cool colours set the message apart from the golden year. */
const MESSAGE = new Color('#35b8ff');
const SENDER = new Color('#ff62ae');
const WHITE = new Color('#ffffff');
const DISTANCE = 420;
const font = (size: number, italic = false) => `${italic ? 'italic ' : ''}bold ${size}px Georgia, "Times New Roman", serif`;

/** The message and its sender, written on the sky with sparks that stay until dismissed. */
export class SkyText {
  /** Lives in camera space, so the text stays put and level on every screen. */
  readonly group = new Group();
  private readonly uniforms = { uAge: { value: 0 }, uFade: { value: 0 }, uScale: { value: 1 } };
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly shade: Mesh<PlaneGeometry, ShaderMaterial>;
  private shown = false;

  constructor(private readonly card: Card, pointScale: { value: number }) {
    this.uniforms.uScale = pointScale;
    this.points = new Points(new BufferGeometry(), new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aFrom, aColor; attribute vec3 aStyle; uniform float uAge, uFade, uScale; varying vec3 vColor;
        void main() {
          float t = uAge - aStyle.x;
          if (t < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
          vec3 p = mix(aFrom, position, 1.0 - exp(-2.6 * t));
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

  update(dt: number) {
    this.uniforms.uAge.value += dt;
    if (!this.shown) this.uniforms.uFade.value = Math.max(0, this.uniforms.uFade.value - dt / 0.9);
    this.group.visible = this.uniforms.uFade.value > 0;
  }

  /** Places one spark per few pixels of the drawn text; run again when the screen changes. */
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
        position.push((u - canvas.width / S / 2 + jitter()) * unit, (h / 2 - (start + row.y + v - canvas.height / S / 2) + jitter()) * unit, -DISTANCE);
        origin.push(0, (h / 2 - start - row.y) * unit, -DISTANCE);
        // Emoji keep their own colours.
        const tinted = Math.min(px[i], px[i + 1], px[i + 2]) < 235;
        c.copy(row.sender ? SENDER : MESSAGE).lerp(WHITE, Math.random() ** 3 * 0.6);
        if (tinted) c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, 'srgb');
        color.push(c.r, c.g, c.b);
        style.push(delay + Math.random() * 0.15, gap * 1.7 * unit, Math.random());
      }
    });
    const g = new BufferGeometry();
    for (const [name, data] of Object.entries({ position, aFrom: origin, aColor: color, aStyle: style })) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
    this.points.geometry.dispose();
    this.points.geometry = g;
    this.shade.scale.set((width + 120) * unit, (y + 130) * unit, 1);
    this.shade.position.set(0, (h / 2 - start - y / 2) * unit, -DISTANCE - 1);
  }
}
