import {
  BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, HalfFloatType, Mesh, PerspectiveCamera, PlaneGeometry, Points,
  Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, ACESFilmicToneMapping,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { City } from './city';
import type { Phase } from './director';
import { Fireworks, type FireworkSounds, type Kind } from './fireworks';
import { FLASH_GLSL, FlashLights, NOISE_GLSL } from './light';

const KINDS: Kind[] = ['sphere', 'willow', 'crackle'];
/** Layer seen by the main camera only, so it is not drawn again for the reflection. */
const NEAR_LAYER = 1;
const ARRIVAL_SECONDS = 30;

export class World {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(50, 1, 0.5, 4000);
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly flash = new FlashLights();
  private readonly city: City;
  private readonly fireworks: Fireworks;
  private readonly water: Reflector & { material: ShaderMaterial };
  private readonly time = { value: 0 };
  private readonly pointScale = { value: 1 };
  private readonly path = new CatmullRomCurve3([
    new Vector3(-560, 190, 40), new Vector3(-330, 105, -110), new Vector3(-120, 42, -120), new Vector3(-10, 16, -20), new Vector3(0, 11, 58),
  ]);
  private readonly look = new Vector3();
  private phase: Phase = 'envelope';
  private phaseTime = 0;
  private life = 0;
  private lifeTarget = 0;
  private nextShot = 0;
  private quality = 0;
  private frames = 0;
  private frameTime = 0;
  /** Frame rate before the last quality cut, to tell a slow device from a capped refresh rate. */
  private fpsBefore = 0;
  private settled = false;

  constructor(canvas: HTMLCanvasElement, sounds: FireworkSounds, private readonly reducedMotion: boolean) {
    this.renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.city = new City(this.flash);
    this.fireworks = new Fireworks(this.flash, sounds, reducedMotion);
    this.water = this.makeWater();
    this.city.crowd.traverse((o) => o.layers.set(NEAR_LAYER));
    const snow = this.makeSnow();
    snow.layers.set(NEAR_LAYER);
    this.scene.add(this.makeSky(), this.city.group, this.city.crowd, this.water, this.fireworks.group, snow);
    // Create the mirrored camera before enabling the near layer on the main one.
    (this.water as unknown as { getReflectionCamera(c: PerspectiveCamera): PerspectiveCamera }).getReflectionCamera(this.camera);
    this.camera.layers.enable(NEAR_LAYER);

    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), reducedMotion ? 0.35 : 0.6, 0.65, 0.55);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { this.frames = this.frameTime = 0; });
  }

  setPhase(p: Phase) {
    this.phase = p;
    this.phaseTime = 0;
    this.nextShot = 0;
    if (p === 'countdown' || p === 'free') this.lifeTarget = 1;
    if (p === 'year') this.fireworks.writeText('2027', this.skyPoint(0, 0.38, 330), this.camera.quaternion, this.visibleWidth(330) * (this.camera.aspect < 1 ? 0.86 : 0.55), 11);
  }
  /** 0 = sleeping city, 1 = every window lit and the quay full. */
  setLife(v: number) { this.lifeTarget = Math.max(this.lifeTarget, Math.min(1, v)); }

  /** Fires a rocket that bursts exactly where the pointer hit (normalised device coordinates). */
  launchAt(x: number, y: number, kind: Kind, size = 1) {
    // Keep bursts above the rooftops when someone taps the water.
    this.fireworks.launch(this.skyPoint(x, Math.max(y, -0.12), 260 + Math.random() * 60), kind, size);
  }
  launchRandom(big = false) {
    const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
    this.launchAt((Math.random() - 0.5) * 1.5, Math.random() * 0.75, kind, big ? 0.95 + Math.random() * 0.4 : 0.9);
  }

  update(dt: number) {
    this.phaseTime += dt;
    this.time.value += dt;
    this.life += (this.lifeTarget - this.life) * Math.min(1, dt * 0.8);
    this.runShow(dt);
    this.moveCamera();
    this.flash.update(dt);
    const party = this.phase === 'show' || this.phase === 'year' || this.phase === 'message';
    this.city.setCheer(party ? 1 : 0.25);
    this.city.update(this.time.value, this.life, this.pointScale.value, this.reducedMotion);
    this.fireworks.update(dt, this.pointScale.value);
    this.water.material.uniforms.uTime.value = this.time.value;
    this.composer.render(dt);
  }

  /** Lowers quality below 40 fps, and undoes it if that did not help (e.g. battery saver caps at 30). */
  watchFrameRate(realDt: number) {
    if (this.settled) return;
    this.frames++;
    this.frameTime += realDt;
    if (this.frameTime < 3) return;
    const fps = this.frames / this.frameTime;
    this.frames = this.frameTime = 0;
    if (this.fpsBefore && fps < this.fpsBefore * 1.1) {
      this.quality--;
      this.settled = true;
      this.resize();
    } else if (fps < 40 && this.quality < 3) {
      this.fpsBefore = fps;
      this.quality++;
      this.resize();
    } else this.fpsBefore = 0;
  }

  private runShow(dt: number) {
    const every = { show: 0.3, year: 2.6, message: 2.4 }[this.phase as string];
    if (!every) return;
    this.nextShot -= dt;
    if (this.nextShot > 0) return;
    this.nextShot = every * (0.6 + Math.random() * 0.8) * (this.reducedMotion ? 2.5 : 1);
    if (this.phase === 'year') this.launchAt(Math.random() < 0.5 ? -0.85 : 0.85, Math.random() * 0.4, 'willow', 0.7);
    else if (this.phase === 'show') this.launchRandom(true);
    // Leave the middle of the sky to the message.
    else this.launchAt((Math.random() < 0.5 ? -1 : 1) * (0.68 + Math.random() * 0.25), Math.random() * 0.5, KINDS[Math.floor(Math.random() * 3)], 0.6);
  }

  private moveCamera() {
    const portrait = this.camera.aspect < 1;
    const t = this.reducedMotion || !['envelope', 'arrival'].includes(this.phase) ? 1
      : this.phase === 'envelope' ? 0 : Math.min(1, this.phaseTime / ARRIVAL_SECONDS);
    const e = t * t * (3 - 2 * t);
    this.path.getPoint(e, this.camera.position);
    if (!this.reducedMotion) {
      this.camera.position.x += Math.sin(this.time.value * 0.11) * 1.5 * e;
      this.camera.position.y += Math.sin(this.time.value * 0.17) * 0.4 * e;
    }
    const endX = portrait ? -98 : -10, endY = portrait ? 120 : 92;
    this.look.set(-115 + (endX + 115) * e, 35 + (endY - 35) * e, -340);
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
  }

  private skyPoint(x: number, y: number, distance: number) {
    const dir = new Vector3(x, y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return dir.multiplyScalar(distance).add(this.camera.position);
  }
  private visibleWidth(distance: number) {
    return 2 * distance * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    const ratio = Math.min(devicePixelRatio, 1.75) * [1, 0.8, 0.62, 0.5][this.quality];
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 66 : 50;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
    const mirror = ratio * [0.6, 0.5, 0.4, 0.3][this.quality];
    this.water.getRenderTarget().setSize(Math.max(64, Math.round(w * mirror)), Math.max(64, Math.round(h * mirror)));
    this.fireworks.density = [1, 0.8, 0.6, 0.45][this.quality];
    this.pointScale.value = (h * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  private makeSky() {
    const sky = new Mesh(new SphereGeometry(3000, 32, 24), new ShaderMaterial({
      side: BackSide, depthWrite: false, uniforms: { ...this.flash.uniforms, uTime: this.time },
      vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform float uTime; ${FLASH_GLSL}${NOISE_GLSL}
        void main() {
          vec3 d = normalize(vDir); float h = max(d.y, 0.0);
          vec3 col = mix(vec3(0.034, 0.027, 0.045), vec3(0.004, 0.007, 0.02), smoothstep(0.0, 0.5, h));
          col += vec3(0.02, 0.01, 0.002) * exp(-h * 11.0);
          vec2 p = d.xz / (h + 0.18);
          float cloud = smoothstep(0.42, 0.8, fbm(p * 1.3 + uTime * 0.006));
          vec2 g = vec2(atan(d.z, d.x) * 160.0, d.y * 160.0), c = floor(g);
          float s = hash(c), r = length(fract(g) - 0.5);
          col += step(0.988, s) * smoothstep(0.3, 0.0, r) * (1.0 - cloud) * smoothstep(0.08, 0.4, h) * 0.45;
          col += cloud * vec3(0.012, 0.012, 0.02);
          for (int i = 0; i < 4; i++) {
            float a = max(0.0, dot(d, normalize(uFlashPos[i] - cameraPosition)));
            col += uFlashColor[i] * (0.012 + 0.07 * cloud) * pow(a, 7.0);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    sky.renderOrder = -1;
    return sky;
  }

  private makeWater() {
    const water = new Reflector(new PlaneGeometry(7000, 352), {
      textureWidth: 512, textureHeight: 512, clipBias: 0.003,
      shader: {
        name: 'Danube',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vPos;
          void main() { vUv4 = textureMatrix * vec4(position, 1.0); vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse; uniform float uTime; varying vec4 vUv4; varying vec3 vPos; ${NOISE_GLSL}
          void main() {
            vec2 uv = vUv4.xy / vUv4.w;
            float dist = distance(cameraPosition, vPos);
            vec2 q = vPos.xz * vec2(0.1, 0.24);
            float a = noise(q + vec2(uTime * 0.35, uTime * 0.2)) - 0.5;
            float b = noise(q * 2.7 - vec2(uTime * 0.5, uTime * 0.31)) - 0.5;
            vec2 wave = vec2(a * 0.5 + b * 0.5, a + b * 0.7) * mix(1.0, 0.35, smoothstep(60.0, 420.0, dist));
            vec3 col = vec3(0.0); float sum = 0.0;
            for (int i = 0; i < 7; i++) { // stretch highlights towards the viewer
              float s = float(i) / 6.0 - 0.5, w = 1.0 - abs(s);
              col += w * texture2D(tDiffuse, clamp(uv + wave * vec2(0.014, 0.05) + vec2(wave.x * 0.01, s * 0.075), 0.002, 0.998)).rgb; sum += w;
            }
            vec3 v = normalize(cameraPosition - vPos);
            float fresnel = 0.22 + 0.68 * pow(1.0 - max(v.y, 0.0), 3.0);
            col = col / sum * fresnel * (0.85 + 0.6 * a) + vec3(0.002, 0.005, 0.011);
            col = mix(col, vec3(0.03, 0.024, 0.034), 1.0 - exp(-max(0.0, dist - 400.0) / 900.0));
            gl_FragColor = vec4(col, 1.0);
          }`,
      },
    });
    water.rotateX(-Math.PI / 2);
    water.position.set(0, 0, -161);
    return water as Reflector & { material: ShaderMaterial };
  }

  private makeSnow() {
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    const snow = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: this.time, uScale: this.pointScale, ...this.flash.uniforms },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale; varying float vA;
        void main() {
          vec3 box = vec3(90.0, 60.0, 90.0), p = position * box;
          p.y -= uTime * (1.6 + position.x * 1.4);
          p.x += sin(uTime * 0.6 + position.z * 40.0) * 1.2 + uTime * 0.5;
          p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition; // endless box around the viewer
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vA = smoothstep(1.5, 6.0, -mv.z) * smoothstep(45.0, 25.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.05 + 0.06 * position.y) * uScale / max(0.5, -mv.z), 1.0, 14.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; ${FLASH_GLSL}
        void main() {
          float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vA * 0.55;
          gl_FragColor = vec4(vec3(0.42, 0.45, 0.55) + (uFlashColor[0] + uFlashColor[1] + uFlashColor[2] + uFlashColor[3]) * 0.12, a);
        }`,
    }));
    snow.frustumCulled = false;
    snow.renderOrder = 3;
    return snow;
  }
}
