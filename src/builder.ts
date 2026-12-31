import {
  BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, LatheGeometry, Matrix4, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLASH_GLSL, HAZE_GLSL, NOISE_GLSL, type FlashLights } from './light';

/** Surface kinds understood by the shared shader; `seed` picks a variant. */
export const HOUSE = 0;
/** Floodlit stone; seed 1 adds arched windows, 2 is brighter, 3 + openness (0-0.99) is for modelled facades. */
export const STONE = 1;
export const ROOF = 2;
/** Paving and iron: snow gathers on top. */
export const GROUND = 3;
/** Ship cabin with a lit window band. */
export const CABIN = 4;
/** Painted metal; seed 0 rust red, 1 black, 2 grey, 3 white, 4 bridge green-grey. */
export const PAINT = 5;

const UP = new Vector3(0, 1, 0);

export function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

export class Builder {
  private parts: BufferGeometry[] = [];
  /** Applied to everything added afterwards. */
  transform: Matrix4 | null = null;

  add(geo: BufferGeometry, kind: number, seed = 0, base = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const n = g.attributes.position.count, info = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) info.set([kind, seed, base], i * 3);
    g.setAttribute('aInfo', new BufferAttribute(info, 3));
    if (this.transform) g.applyMatrix4(this.transform);
    this.parts.push(g);
  }
  /** Raw triangles collected elsewhere. */
  raw(position: number[], normal: number[], info: number[]) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 3));
    this.parts.push(g);
  }
  /** Box standing on y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, kind: number, seed = 0) {
    this.add(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), kind, seed, y);
  }
  spire(x: number, y: number, z: number, r: number, h: number, kind = ROOF, sides = 4) {
    const g = new ConeGeometry(r, h, sides, 1);
    if (sides === 4) g.rotateY(Math.PI / 4);
    this.add(g.translate(x, y + h / 2, z), kind);
  }
  cylinder(x: number, y: number, z: number, r: number, h: number, kind: number, seed = 0, sides = 12, top = r) {
    this.add(new CylinderGeometry(top, r, h, sides).translate(x, y + h / 2, z), kind, seed, y);
  }
  lathe(x: number, y: number, z: number, profile: [number, number][], kind: number, sides = 16) {
    this.add(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), sides).translate(x, y, z), kind);
  }
  /** Straight bar between two points. */
  bar(a: Vector3, b: Vector3, w: number, h: number, kind: number, seed = 0) {
    const dir = b.clone().sub(a), len = dir.length();
    const g = new BoxGeometry(w, h, len).applyMatrix4(new Matrix4().lookAt(b, a, UP));
    this.add(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), kind, seed);
  }
  merge() { return mergeGeometries(this.parts); }
}

export function surfaceMaterial(flash: FlashLights) {
  return new ShaderMaterial({
    uniforms: flash.uniforms, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aInfo; varying vec3 vInfo; varying vec3 vPos; varying vec3 vN;
      void main() {
        vInfo = aInfo; vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vInfo; varying vec3 vPos; varying vec3 vN;
      ${FLASH_GLSL}${NOISE_GLSL}${HAZE_GLSL}
      void main() {
        vec3 n = normalize(vN);
        float kind = floor(vInfo.x + 0.5), seed = vInfo.y, y = vPos.y - vInfo.z;
        vec2 side = normalize(vec2(-n.z, n.x) + 1e-5);
        float u = dot(vPos.xz, side), wall = step(abs(n.y), 0.35);
        // Detail finer than a pixel is faded out instead of flickering.
        float px = max(fwidth(u), fwidth(vPos.y));
        float grain = 0.82 + 0.36 * noise(vec2(u, vPos.y) * 0.8);
        vec3 albedo, glow = vec3(0.0), light = vec3(0.03, 0.036, 0.062) * (0.75 + 0.45 * n.y);
        float on = smoothstep(0.05, 0.75, uLife);

        if (kind < 0.5) {
          float style = hash(vec2(seed, 1.0)), bay = 2.7 + 1.3 * hash(vec2(seed, 2.0)), storey = 3.6 + 0.8 * hash(vec2(seed, 3.0));
          vec3 plaster = mix(vec3(0.46, 0.38, 0.26), vec3(0.5, 0.48, 0.44), style);
          plaster = mix(plaster, vec3(0.5, 0.33, 0.25), step(0.8, hash(vec2(seed, 4.0))));
          vec2 g = vec2(u / bay, (y - 0.8) / storey), c = floor(g), f = fract(g);
          float keep = smoothstep(1.5, 0.5, px);
          float ground = step(y, storey + 0.8);
          float w = mix(0.19, 0.33, ground), top = mix(0.74, 0.8, ground);
          float ax = abs(f.x - 0.5);
          float arch = top - step(0.6, style) * ax * ax * 3.0;
          float win = step(ax, w) * step(0.2 - 0.12 * ground, f.y) * step(f.y, arch) * wall * step(0.0, y);
          float frame = step(ax, w + 0.07) * step(0.13, f.y) * step(f.y, arch + 0.09) * wall * (1.0 - win);
          float cross_ = max(step(ax, 0.018), step(abs(f.y - 0.56), 0.02));
          float ledge = smoothstep(0.93, 0.95, f.y) * wall;
          float rustic = 1.0 - 0.22 * ground * step(fract(y * 1.6), 0.14) * wall;
          albedo = plaster * grain * rustic * (0.86 + 0.34 * max(frame, ledge) * keep);
          float h = hash(c + floor(seed) * 3.7);
          float lit = smoothstep(h, h + 0.05, uLife * mix(0.5, 0.8, ground) + 0.05);
          vec3 tint = mix(vec3(1.0, 0.5, 0.18), vec3(1.0, 0.82, 0.56), hash(c + 9.0));
          glow = win * lit * (1.0 - cross_ * keep * 0.8) * tint * (0.25 + 0.75 * hash(c + 4.0));
          albedo *= 1.0 - win * 0.75;
          // Street lamps wash the lower floors.
          light += vec3(1.0, 0.56, 0.24) * (0.3 * exp(-max(y, 0.0) / 6.0) + 0.05) * (0.35 + 0.75 * on);
        } else if (kind < 1.5) {
          float course = fract(vPos.y / 1.1), block = fract(u / 2.4 + 0.5 * floor(mod(vPos.y / 1.1, 2.0)));
          float joint = smoothstep(0.3, 0.1, px) * wall * max(step(course, 0.07), step(block, 0.03));
          bool modelled = seed > 2.99;
          albedo = vec3(0.68, 0.57, 0.42) * grain * (1.0 - (modelled ? 0.1 : 0.4) * joint);
          if (seed > 0.5 && seed < 1.5) {
            vec2 g = vec2(u / 4.6, y / 9.0), f = fract(g); float ax = abs(f.x - 0.5);
            float win = step(ax, 0.17) * step(0.2, f.y) * step(f.y, 0.78 - ax * ax * 6.0) * wall;
            albedo *= (1.0 - 0.8 * win) * (0.85 + 0.25 * step(0.4, ax) + 0.2 * step(0.92, f.y));
          }
          float up = 0.28 + 0.8 * exp(-max(y, 0.0) / 17.0) + 0.25 * smoothstep(30.0, 60.0, y);
          up *= seed > 1.5 ? 1.25 : 1.0;
          if (modelled) { // columns catch the floodlights, arcades stay deep with a faint warm light inside
            float open = clamp((seed - 3.0) / 0.99, 0.0, 1.0);
            up *= (0.06 + 1.1 * open * open) * (0.62 + 0.42 * abs(n.z) + 0.16 * n.x);
            glow = vec3(1.0, 0.42, 0.12) * 0.07 * (1.0 - open) * (0.2 + 0.8 * on) * smoothstep(30.0, 5.0, y);
          }
          light += vec3(1.0, 0.62, 0.28) * up * (0.14 + 0.86 * on) * (0.5 + 0.5 * wall) * step(-0.6, n.y);
        } else if (kind < 2.5) {
          float tile = 0.8 + 0.2 * step(0.25, fract(vPos.y * 2.2)) * smoothstep(0.6, 0.2, px);
          float patchy = noise(vPos.xz * 0.16) * 0.7 + noise(vPos.xz * 0.9) * 0.3;
          float snow = smoothstep(0.38, 0.62, patchy * 0.62 + n.y * 0.42 - 0.02);
          albedo = mix(vec3(0.34, 0.13, 0.075) * tile * (0.7 + 0.6 * hash(vec2(seed, 5.0))), vec3(0.55, 0.6, 0.7), snow * 0.85);
          light += vec3(1.0, 0.6, 0.32) * (abs(seed - 9.0) < 0.01 ? 0.26 : 0.075) * (0.4 + on);
        } else if (kind < 3.5) {
          float trodden = 0.62 + 0.38 * smoothstep(0.25, 0.75, fbm(vPos.xz * 0.22));
          float stones = 1.0 - 0.16 * smoothstep(0.08, 0.02, px) * max(step(fract(vPos.x * 1.1), 0.06), step(fract(vPos.z * 1.1), 0.06));
          albedo = mix(vec3(0.16, 0.15, 0.145) * grain, vec3(0.42, 0.46, 0.54) * trodden * stones, smoothstep(0.55, 0.9, n.y));
          light += vec3(1.0, 0.58, 0.28) * 0.13 * (0.3 + on) * (0.6 + 0.4 * noise(vPos.xz * 0.05));
        } else if (kind < 4.5) {
          vec2 g = vec2(u / 1.7, y / 2.7), f = fract(g);
          float win = step(0.12, f.x) * step(f.x, 0.88) * step(0.34, f.y) * step(f.y, 0.8) * wall;
          albedo = vec3(0.62, 0.62, 0.6) * (1.0 - 0.7 * win);
          glow = win * mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.85, 0.6), hash(floor(g))) * (0.35 + 0.65 * hash(floor(g) + 3.0)) * (0.3 + 0.7 * on);
          light += vec3(1.0, 0.7, 0.4) * 0.1;
        } else {
          albedo = seed < 0.5 ? vec3(0.27, 0.07, 0.05) : seed < 1.5 ? vec3(0.035, 0.038, 0.045) : seed < 2.5 ? vec3(0.24, 0.25, 0.26)
            : seed < 3.5 ? vec3(0.62, 0.62, 0.6) : vec3(0.2, 0.235, 0.215);
          albedo *= 0.75 + 0.5 * noise(vec2(u * 0.7, vPos.y * 2.5));
          albedo = mix(albedo, vec3(0.5, 0.54, 0.62), 0.55 * smoothstep(0.7, 0.95, n.y) * smoothstep(0.35, 0.6, noise(vPos.xz * 0.6)));
          light += vec3(1.0, 0.64, 0.34) * 0.16 * (0.3 + on);
        }
        light += flashOn(vPos, n) * 0.6;
        gl_FragColor = vec4(haze(albedo * light + glow, vPos), 1.0);
      }`,
  });
}
