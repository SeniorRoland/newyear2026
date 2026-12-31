import { Color, Vector3 } from 'three';

const SLOTS = 4;

/** Light of recent bursts, shared by the city, water, sky and smoke shaders. */
export class FlashLights {
  readonly uniforms = {
    uFlashPos: { value: Array.from({ length: SLOTS }, () => new Vector3(0, 200, -200)) },
    uFlashColor: { value: Array.from({ length: SLOTS }, () => new Color(0, 0, 0)) },
  };
  private next = 0;

  add(pos: Vector3, color: Color, strength: number) {
    this.uniforms.uFlashPos.value[this.next].copy(pos);
    this.uniforms.uFlashColor.value[this.next].copy(color).multiplyScalar(strength);
    this.next = (this.next + 1) % SLOTS;
  }
  update(dt: number) {
    for (const c of this.uniforms.uFlashColor.value) c.multiplyScalar(Math.exp(-dt * 1.7));
  }
}

export const FLASH_GLSL = /* glsl */ `
uniform vec3 uFlashPos[${SLOTS}];
uniform vec3 uFlashColor[${SLOTS}];
`;
export const NOISE_GLSL = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
`;
