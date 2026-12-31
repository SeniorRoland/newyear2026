import { Color, Vector3 } from 'three';

const SLOTS = 4;

/** Light of recent bursts plus time, shared by every shader in the scene. */
export class FlashLights {
  readonly uniforms = {
    uFlashPos: { value: Array.from({ length: SLOTS }, () => new Vector3(0, 200, 200)) },
    uFlashColor: { value: Array.from({ length: SLOTS }, () => new Color(0, 0, 0)) },
    uLife: { value: 0 },
    uTime: { value: 0 },
  };
  private next = 0;

  add(pos: Vector3, color: Color, strength: number) {
    this.uniforms.uFlashPos.value[this.next].copy(pos);
    this.uniforms.uFlashColor.value[this.next].copy(color).multiplyScalar(strength);
    this.next = (this.next + 1) % SLOTS;
  }
  update(dt: number) {
    this.uniforms.uTime.value += dt;
    for (const c of this.uniforms.uFlashColor.value) c.multiplyScalar(Math.exp(-dt * 1.7));
  }
}

export const FLASH_GLSL = /* glsl */ `
uniform vec3 uFlashPos[${SLOTS}];
uniform vec3 uFlashColor[${SLOTS}];
uniform float uLife, uTime;
vec3 flashOn(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${SLOTS}; i++) {
    vec3 d = uFlashPos[i] - p; float r2 = dot(d, d);
    sum += uFlashColor[i] * (0.25 + 0.75 * max(0.0, dot(n, d) / sqrt(r2))) / (1.0 + r2 / 70000.0);
  }
  return sum;
}
`;
export const NOISE_GLSL = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
`;
/** Humid winter air: thick over the river, thinner above the roofs, glowing with city light and bursts. Needs FLASH_GLSL. */
export const HAZE_GLSL = /* glsl */ `
const vec3 HAZE_HIGH = vec3(0.034, 0.036, 0.058);
float hazeAmount(vec3 p) {
  float low = exp(-max(p.y, 0.0) / 42.0);
  return 1.0 - exp(-max(0.0, distance(p, cameraPosition) - 40.0) * (0.0003 + 0.00062 * low));
}
vec3 hazeColor(vec3 p) {
  float low = exp(-max(p.y, 0.0) / 60.0);
  vec3 c = mix(HAZE_HIGH, vec3(0.115, 0.088, 0.078), low * (0.45 + 0.55 * uLife));
  for (int i = 0; i < ${SLOTS}; i++) { vec3 d = uFlashPos[i] - p; c += uFlashColor[i] * 0.028 / (1.0 + dot(d, d) / 90000.0); }
  return c;
}
vec3 haze(vec3 col, vec3 p) { return mix(col, hazeColor(p), hazeAmount(p)); }
`;
