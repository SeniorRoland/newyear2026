import {
  ACESFilmicToneMapping, BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, HalfFloatType, InstancedMesh, Matrix4, Mesh,
  PerspectiveCamera, PlaneGeometry, Points, Quaternion, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { bridgePoint } from './bridge';
import { CityMap } from './budapest';
import { City } from './city';
import type { Card } from './card';
import { SECONDS, type Phase } from './director';
import { Fireworks, type FireworkSounds, type Kind } from './fireworks';
import { FLASH_GLSL, FlashLights, HAZE_GLSL, NOISE_GLSL } from './light';
import { loadParliament } from './parliament';
import { Crowd } from './people';
import { LIMIT, Orbit } from './orbit';
import { SkyText } from './skytext';

const KINDS: Kind[] = ['sphere', 'willow', 'crackle'];
/** Layer seen by the main camera only, so it is not drawn again for the reflection. */
const NEAR_LAYER = 1;
/** Viewpoint on the Buda embankment near Batthyány tér, looking downstream: Parliament left, Chain Bridge right. */
const HOME = new Vector3(-232, 12.6, 518);
/** Viewing direction in radians, turning from Pest (0) towards downstream (pi/2). */
const HEADING = 0.8;
/** Bursts at this distance keep their nominal size. */
const NOMINAL = 330;
/** Eye height above which the quay stays out of the way. */
const LOWEST = 10.5;
const UP = new Vector3(0, 1, 0);

export class World {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(50, 1, 1, 6000);
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly city: City;
  private readonly crowd: Crowd;
  private readonly fireworks: Fireworks;
  private readonly water: Reflector;
  private readonly text: SkyText;
  private readonly orbit: Orbit;
  // Starts from the aerial view over Buda and glides down to the quay.
  private readonly path = new CatmullRomCurve3([
    new Vector3(-640, 400, 800), new Vector3(-520, 270, 690), new Vector3(-390, 130, 590), new Vector3(-285, 42, 535), HOME,
  ]);
  private readonly look = new Vector3();
  /** Part of the view around the message shown by turning the swarm, as houses and the quay limit the camera. */
  private readonly turn = { yaw: 0, tilt: 0, back: 0 };
  private phase: Phase = 'envelope';
  private phaseTime = 0;
  private nextShot = 0;
  private waterfallAt = Infinity;
  private pan = 0;
  private quality = 0;
  private frames = 0;
  private frameTime = 0;
  /** Frame rate before the last quality cut, to tell a slow device from a capped refresh rate. */
  private fpsBefore = 0;
  private settled = false;

  static async create(canvas: HTMLCanvasElement, card: Card, sounds: FireworkSounds, reducedMotion: boolean) {
    // Fails first when WebGL is missing, before anything is downloaded.
    const renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance' });
    const world = new World(renderer, ...await Promise.all([CityMap.load(), loadParliament()]), card, sounds, reducedMotion);
    await renderer.compileAsync(world.scene, world.camera);
    return world;
  }

  private constructor(
    private readonly renderer: WebGLRenderer, map: CityMap, parliament: ArrayBuffer, card: Card, sounds: FireworkSounds, private readonly reducedMotion: boolean,
    private readonly flash = new FlashLights(), private readonly pointScale = { value: 1 },
  ) {
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    this.city = new City(flash, map, parliament, pointScale);
    this.crowd = new Crowd(flash, map, HOME, HEADING, pointScale);
    this.fireworks = new Fireworks(flash, sounds, reducedMotion, pointScale);
    this.water = this.makeWater();
    this.text = new SkyText(card, reducedMotion, pointScale, NEAR_LAYER);
    this.orbit = new Orbit(reducedMotion);
    const near = [this.crowd.group, this.makeSnow(), this.makeMist(map)];
    for (const o of near) o.traverse((c) => c.layers.set(NEAR_LAYER));
    this.scene.add(this.makeSky(), this.city.group, this.water, this.fireworks.group, this.text.group, ...near);
    // Create the mirrored camera before enabling the near layer on the main one.
    (this.water as unknown as { getReflectionCamera(c: PerspectiveCamera): PerspectiveCamera }).getReflectionCamera(this.camera);
    this.camera.layers.enable(NEAR_LAYER);

    this.composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), reducedMotion ? 0.35 : 0.6, 0.7, 0.5);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
    this.moveCamera(0);
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { this.frames = this.frameTime = 0; });
  }

  setPhase(p: Phase) {
    this.phase = p;
    this.phaseTime = 0;
    this.nextShot = 0;
    this.waterfallAt = p === 'show' ? 14 : Infinity;
    if (p === 'arrival') this.orbit.reset();
    if (p === 'message') { this.standHome(); this.text.show(this.camera); } else this.text.hide();
    if (p === 'year') {
      const d = 420;
      this.fireworks.writeText('2027', this.skyPoint(0, 0.38, d), this.camera.quaternion, this.visibleWidth(d) * (this.camera.aspect < 1 ? 0.86 : 0.55), 9.5);
    }
  }
  /** 0 = sleeping city, 1 = every window lit and the quay full; it wakes up on the way in. */
  private get wantedLife() {
    if (this.phase === 'envelope') return 0.06;
    return this.phase === 'arrival' ? 0.06 + 0.7 * Math.min(1, this.phaseTime / SECONDS.arrival) : 1;
  }

  /** Turns the viewpoint around the message; movement is given as a share of the screen. */
  lookAround(x: number, y: number) { this.orbit.drag(x, y); }
  stopLooking() { this.orbit.release(); }

  /** Fires from the barge or bridge below the pointer, bursting where it was tapped (normalised device coordinates). */
  launchAt(x: number, y: number, kind = KINDS[Math.floor(Math.random() * KINDS.length)], size = 1) {
    const sites = this.city.launchSites.map((p) => ({ p, off: Math.abs(p.clone().project(this.camera).x - x) + Math.random() * 0.12 }));
    const { p } = sites.reduce((a, b) => (b.off < a.off ? b : a));
    // Keep bursts above the rooftops when someone taps the water.
    const dir = this.skyPoint(x, Math.max(y, -0.12), 1).sub(this.camera.position);
    dir.y = Math.max(dir.y, 0.12 * Math.hypot(dir.x, dir.z));
    const away = Math.hypot(p.x - this.camera.position.x, p.z - this.camera.position.z);
    const target = dir.multiplyScalar(away / Math.hypot(dir.x, dir.z)).add(this.camera.position);
    this.fireworks.launch(p, target, kind, size * Math.min(2.8, Math.max(0.8, away / NOMINAL)));
  }
  launchRandom(big = false) {
    this.launchAt((Math.random() - 0.5) * 1.7, 0.02 + Math.random() * 0.7, undefined, big ? 0.9 + Math.random() * 0.35 : 0.9);
  }

  update(dt: number) {
    this.phaseTime += dt;
    const life = this.flash.uniforms.uLife;
    life.value += (this.wantedLife - life.value) * Math.min(1, dt * 0.8);
    this.runShow(dt);
    this.moveCamera(dt);
    this.flash.update(dt);
    const party = this.phase === 'show' || this.phase === 'year' || this.phase === 'message';
    this.crowd.update(life.value, party && !this.reducedMotion ? 1 : 0, [1, 0.8, 0.55, 0.4][this.quality]);
    this.fireworks.update(dt);
    this.text.update(dt, this.camera, this.turn);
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
    if (this.phaseTime >= this.waterfallAt) {
      this.waterfallAt = Infinity;
      this.fireworks.waterfall(bridgePoint(0.03, 13, -7.4), bridgePoint(0.97, 13, -7.4), 9);
    }
    // The show builds up slowly and ends in a barrage.
    const progress = this.phaseTime / SECONDS.show;
    const every = { show: progress < 0.72 ? 0.75 - 0.4 * progress : 0.24, year: 2.6, message: 3.2 }[this.phase as string];
    if (!every) return;
    this.nextShot -= dt;
    if (this.nextShot > 0) return;
    this.nextShot = every * (0.6 + Math.random() * 0.8) * (this.reducedMotion ? 2.5 : 1);
    if (this.phase === 'show') this.launchRandom(true);
    // Leave the middle of the sky to the year and the message.
    else this.launchAt((Math.random() < 0.5 ? -1 : 1) * (0.68 + Math.random() * 0.25), Math.random() * 0.5, this.phase === 'year' ? 'willow' : undefined, 0.6);
  }

  private moveCamera(dt: number) {
    const portrait = this.camera.aspect < 1;
    const t = this.reducedMotion || !['envelope', 'arrival'].includes(this.phase) ? 1
      : this.phase === 'envelope' ? 0 : Math.min(1, this.phaseTime / SECONDS.arrival);
    const e = t * t * (3 - 2 * t), time = this.flash.uniforms.uTime.value;
    this.path.getPoint(e, this.camera.position);
    if (!this.reducedMotion) {
      this.camera.position.x += Math.sin(time * 0.11) * 0.8 * e;
      this.camera.position.y += Math.sin(time * 0.17) * 0.25 * e;
    }
    // A phone held upright only fits half the panorama, so it pans slowly to the bridge and back.
    const panning = portrait && !this.reducedMotion && (this.phase === 'free' || (this.phase === 'show' && this.phaseTime < 32));
    const wanted = panning ? 0.5 - 0.5 * Math.cos((this.phaseTime / 32) * Math.PI * 2) : 0;
    this.pan += (wanted - this.pan) * Math.min(1, dt * 0.7);
    this.look.set(130, 0, 130).lerp(this.homeLook(this.pan), e);
    this.camera.lookAt(this.look);
    this.circleText(dt);
    this.camera.updateMatrixWorld();
  }

  private homeLook(pan: number) {
    const portrait = this.camera.aspect < 1;
    const heading = portrait ? 0.46 + 0.7 * pan : HEADING, rise = portrait ? 0.24 : 0.175;
    return new Vector3(Math.sin(heading), rise, -Math.cos(heading)).multiplyScalar(500).add(HOME);
  }

  /** The undisturbed final view, which the message is laid out for. */
  private standHome() {
    this.camera.position.copy(HOME);
    this.camera.lookAt(this.homeLook(0));
    this.camera.updateMatrixWorld();
  }

  /** Shows the message from another side: the camera flies as far as the houses allow, the swarm turns the rest. */
  private circleText(dt: number) {
    const { orbit, turn } = this;
    orbit.update(dt, this.phase === 'message');
    turn.yaw = turn.tilt = turn.back = 0;
    if (Math.abs(orbit.yaw) + Math.abs(orbit.up) < 1e-5) return;
    const { position, quaternion } = this.camera, { pivot } = this.text;
    const right = new Vector3(1, 0, 0).applyQuaternion(quaternion), arm = position.clone().sub(pivot);
    // Up to 4.5 degrees to the right, where the houses stand, and 12.5 to the left, over the river.
    const share = orbit.yaw / LIMIT.yaw, yaw = LIMIT.yaw * (0.283 * share - 0.133 * share * share);
    const swing = (up: number) => new Quaternion().setFromAxisAngle(UP, yaw).multiply(new Quaternion().setFromAxisAngle(right, -up));
    let up = orbit.up * 0.5, view = swing(up);
    // Never sink into the quay.
    while (up < 0 && pivot.y + arm.clone().applyQuaternion(view).y < LOWEST) view = swing(up = Math.min(0, up + 0.001));
    turn.yaw = orbit.yaw - yaw;
    turn.tilt = orbit.up - up;
    // Perspective enlarges the near end of the lines: move away and look a little higher to keep it on screen.
    turn.back = 0.22 * Math.min(1, Math.abs(share));
    position.copy(pivot).add(arm.applyQuaternion(view));
    quaternion.premultiply(view).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.1 * share * share));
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
    if (this.phase === 'message') { this.standHome(); this.text.layout(this.camera); }
  }

  private makeSky() {
    const sky = new Mesh(new SphereGeometry(5000, 32, 24), new ShaderMaterial({
      side: BackSide, depthWrite: false, uniforms: this.flash.uniforms,
      vertexShader: `varying vec3 vPos; void main() { vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vPos; ${FLASH_GLSL}${NOISE_GLSL}${HAZE_GLSL}
        void main() {
          vec3 d = normalize(vPos - cameraPosition); float h = max(d.y, 0.0);
          vec3 col = mix(vec3(0.02, 0.021, 0.038), vec3(0.004, 0.007, 0.018), smoothstep(0.0, 0.55, h));
          vec2 p = d.xz / (h + 0.18);
          float cloud = smoothstep(0.38, 0.8, fbm(p * 1.3 + uTime * 0.006));
          vec2 g = vec2(atan(d.z, d.x) * 160.0, d.y * 160.0), c = floor(g);
          float s = hash(c), r = length(fract(g) - 0.5);
          col += step(0.99, s) * smoothstep(0.3, 0.0, r) * (1.0 - cloud) * smoothstep(0.2, 0.6, h) * 0.3;
          col += cloud * mix(vec3(0.03, 0.022, 0.024), vec3(0.01, 0.011, 0.018), smoothstep(0.0, 0.5, h));
          for (int i = 0; i < 4; i++) {
            float a = max(0.0, dot(d, normalize(uFlashPos[i] - cameraPosition)));
            col += uFlashColor[i] * (0.014 * pow(a, 6.0) + 0.05 * cloud * pow(a, 9.0) + 0.05 * pow(a, 60.0));
          }
          // The haze bank along the horizon matches what hides the distant city.
          col = mix(col, hazeColor(vec3(cameraPosition.x + d.x * 900.0, h * 420.0, cameraPosition.z + d.z * 900.0)), exp(-h * 7.0) * 0.95);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    sky.renderOrder = -1;
    return sky;
  }

  private makeWater() {
    const water = new Reflector(new PlaneGeometry(9000, 9000), {
      textureWidth: 512, textureHeight: 512, clipBias: 0.003,
      shader: {
        name: 'Danube',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: /* glsl */ `
          uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vPos;
          void main() { vUv4 = textureMatrix * vec4(position, 1.0); vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse; varying vec4 vUv4; varying vec3 vPos;
          ${FLASH_GLSL}${NOISE_GLSL}${HAZE_GLSL}
          float surface(vec2 p) { // swell, chop and ripples drifting downstream
            vec2 q = p * vec2(0.055, 0.1) - vec2(uTime * 0.16, uTime * 0.03);
            q += 0.7 * vec2(noise(q * 1.7 + 3.1), noise(q * 1.7 + 8.7));
            return noise(q) * 1.0 + noise(q * 2.9 + uTime * 0.13) * 0.42 + noise(q * 7.3 - uTime * 0.3) * 0.17;
          }
          void main() {
            vec2 uv = vUv4.xy / vUv4.w;
            float dist = distance(cameraPosition, vPos), e = max(0.35, dist * 0.004);
            float h = surface(vPos.xz);
            vec2 slope = vec2(surface(vPos.xz + vec2(e, 0.0)) - h, surface(vPos.xz + vec2(0.0, e)) - h) / e;
            // Fine capillary waves, only where they are larger than a pixel.
            float near = smoothstep(130.0, 25.0, dist);
            slope += near * 0.16 * (vec2(noise(vPos.xz * 1.5 + uTime * 0.7), noise(vPos.zx * 1.5 - uTime * 0.6)) - 0.5);
            // Calm lanes and wind-ruffled patches.
            float ruffle = 0.45 + 0.85 * smoothstep(0.35, 0.65, fbm(vPos.xz * vec2(0.006, 0.016) - uTime * 0.012));
            slope *= ruffle;
            vec3 v = (cameraPosition - vPos) / dist, n = normalize(vec3(-slope.x * 1.6, 1.0, -slope.y * 1.6));
            float squeeze = mix(1.0, 0.3, smoothstep(40.0, 700.0, dist));
            vec3 col = vec3(0.0); float sum = 0.0;
            for (int i = 0; i < 9; i++) { // light smears into long columns towards the viewer
              float s = float(i) / 8.0 - 0.5, w = 1.0 - 1.5 * abs(s);
              vec2 o = vec2(slope.x * 0.13, slope.y * 0.42) * squeeze + vec2(slope.x * s * 0.05, s * 0.11 * ruffle);
              col += w * texture2D(tDiffuse, clamp(uv + o, 0.002, 0.998)).rgb; sum += w;
            }
            col /= sum;
            float fresnel = 0.04 + 0.86 * pow(1.0 - max(dot(n, v), 0.0), 3.2);
            vec3 body = vec3(0.007, 0.012, 0.014) + flashOn(vPos, n) * vec3(0.012, 0.017, 0.017);
            col = mix(body, col, clamp(fresnel, 0.0, 0.92));
            // Sparkle of bursts on the crests.
            for (int i = 0; i < 4; i++) {
              vec3 half_ = normalize(normalize(uFlashPos[i] - vPos) + v);
              col += uFlashColor[i] * pow(max(dot(n, half_), 0.0), 180.0) * 0.35;
            }
            col *= 0.9 + 0.22 * (h - 0.8);
            gl_FragColor = vec4(haze(col, vPos), 1.0);
          }`,
      },
    });
    Object.assign((water.material as ShaderMaterial).uniforms, this.flash.uniforms);
    water.rotateX(-Math.PI / 2);
    water.position.set(700, 0, 0);
    return water;
  }

  /** Banks of mist drifting over the river. */
  private makeMist(map: CityMap) {
    const spots: [number, number, number][] = [];
    for (let i = 0; i < 34; i++) {
      const x = -420 + ((i * 197) % 1500), share = 0.08 + 0.84 * ((i * 0.618) % 1);
      const p = map.bank('pest', x), q = map.bank('buda', x);
      const z = p + (q - p) * share;
      if (Math.hypot(x - HOME.x, z - HOME.z) > 110) spots.push([x, z, 0.7 + ((i * 0.37) % 1) * 0.7]);
    }
    const mist = new InstancedMesh(new PlaneGeometry(330, 46), new ShaderMaterial({
      uniforms: this.flash.uniforms, transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vPos;
        void main() { vUv = uv; vec4 w = instanceMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vPos; ${FLASH_GLSL}${NOISE_GLSL}${HAZE_GLSL}
        void main() {
          float edge = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x) * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          float wisps = smoothstep(0.3, 0.78, fbm(vec2(vPos.x + vPos.z * 0.7 - uTime * 2.2, vPos.y * 2.6 + uTime * 0.5) * 0.021 + vPos.z * 0.013));
          float fade = smoothstep(90.0, 260.0, distance(vPos, cameraPosition)) * smoothstep(190.0, 60.0, cameraPosition.y);
          gl_FragColor = vec4(hazeColor(vPos) * 1.4, edge * wisps * fade * 0.5);
        }`,
    }), spots.length);
    const m = new Matrix4();
    spots.sort((a, b) => Math.hypot(b[0] - HOME.x, b[1] - HOME.z) - Math.hypot(a[0] - HOME.x, a[1] - HOME.z)); // far to near
    spots.forEach(([x, z, s], i) =>
      mist.setMatrixAt(i, m.makeRotationY(Math.atan2(HOME.x - x, HOME.z - z)).scale(new Vector3(s, s, 1)).setPosition(x, 20 * s, z)));
    mist.frustumCulled = false;
    mist.renderOrder = 1;
    return mist;
  }

  private makeSnow() {
    const n = 1100, pos = new Float32Array(n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    const snow = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...this.flash.uniforms, uScale: this.pointScale },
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
          float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vA * 0.5;
          gl_FragColor = vec4(vec3(0.42, 0.42, 0.5) + (uFlashColor[0] + uFlashColor[1] + uFlashColor[2] + uFlashColor[3]) * 0.12, a);
        }`,
    }));
    snow.frustumCulled = false;
    snow.renderOrder = 3;
    return snow;
  }
}
