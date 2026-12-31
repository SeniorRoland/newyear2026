import type { FireworkSounds } from './fireworks';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
type Note = [pitch: number, beats: number];

// "Auld Lang Syne", traditional (public domain), for the finale.
const AULD: Note[] = [
  [60, 1], [65, 1.5], [65, 0.5], [65, 1], [69, 1], [67, 1.5], [65, 0.5], [67, 1], [69, 1],
  [65, 1.5], [65, 0.5], [69, 1], [72, 1], [74, 3], [74, 1], [72, 1.5], [69, 0.5], [69, 1], [65, 1],
  [67, 1.5], [65, 0.5], [67, 1], [69, 1], [65, 1.5], [62, 0.5], [62, 1], [60, 1], [65, 4],
];
const AULD_CHORDS = [[53, 57, 60], [52, 55, 60], [53, 57, 60], [53, 58, 62], [53, 57, 60], [52, 55, 60], [53, 58, 62], [53, 57, 60]];
const CALM_CHORDS = [[53, 60, 64, 69], [50, 57, 60, 65], [46, 53, 57, 62], [48, 55, 58, 64]];

/** All music and effects are synthesised, so there is nothing to download or license. */
export class Sound implements FireworkSounds {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private muted = false;
  private mode: 'calm' | 'off' | 'finale' = 'calm';
  private nextBar = 0;
  private bar = 0;

  /** Must run inside a user gesture. */
  start() {
    if (this.ctx) return;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      const limiter = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 8 });
      this.master = new GainNode(ctx, { gain: this.muted ? 0 : 0.8 });
      this.master.connect(limiter).connect(ctx.destination);
      this.music = new GainNode(ctx, { gain: 1.3 });
      this.music.connect(this.master);
      const echo = new DelayNode(ctx, { delayTime: 0.38, maxDelayTime: 1 });
      const feedback = new GainNode(ctx, { gain: 0.36 });
      this.music.connect(echo).connect(feedback).connect(echo);
      feedback.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.nextBar = ctx.currentTime + 0.2;
      setInterval(() => this.schedule(), 250);
      document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
    } catch { this.ctx = null; } // the card works without sound
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  /** Quiet music for the intro and free play, silence for the countdown, the song for the finale. */
  setMusic(mode: 'calm' | 'off' | 'finale') {
    if (mode === this.mode) return;
    this.mode = mode;
    this.bar = 0;
    if (this.ctx) this.nextBar = this.ctx.currentTime + 0.4;
  }

  whistle() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = new OscillatorNode(this.ctx, { type: 'sine', frequency: 700 + Math.random() * 300 });
    osc.frequency.exponentialRampToValueAtTime(1900, t + 1.1);
    this.play(osc, t, 1.2, 0.022, 0.25);
  }

  boom(size: number, crackle: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.12; // sound trails light a little
    const lp = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 900 });
    lp.frequency.exponentialRampToValueAtTime(70, t + 1.3);
    this.play(this.hiss(), t, 1.6, 0.5 * size, 0.004, lp);
    const thump = new OscillatorNode(this.ctx, { frequency: 105 });
    thump.frequency.exponentialRampToValueAtTime(32, t + 0.5);
    this.play(thump, t, 0.7, 0.5 * size, 0.004);
    if (crackle)
      for (let i = 0; i < 22; i++)
        this.play(this.hiss(), t + 0.8 + Math.random() * 1.6, 0.03, 0.09, 0.001, new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: 3000 }));
  }

  tick(n: number) {
    if (this.ctx) this.bell(this.ctx.currentTime, n > 3 ? 72 : 77, 0.3, 1.2, this.master);
  }

  finale() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) this.bell(t + i * 1.5, i % 2 ? 53 : 48, 0.28, 4, this.master);
    // Crowd cheer: noise through two vowel-like bands.
    for (const f of [750, 1250])
      this.play(this.hiss(), t, 7, 0.16, 0.5, new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: f, Q: 2.2 }));
  }

  private hiss() { return new AudioBufferSourceNode(this.ctx!, { buffer: this.noise, loop: true, loopStart: Math.random() }); }

  private play(src: AudioScheduledSourceNode, t: number, length: number, volume: number, attack: number, filter?: AudioNode, out: AudioNode = this.master) {
    const g = new GainNode(this.ctx!, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    (filter ? src.connect(filter) : src).connect(g).connect(out);
    src.start(t);
    src.stop(t + length + 0.05);
  }

  private bell(t: number, pitch: number, volume: number, length: number, out: AudioNode) {
    [[1, 1], [2.01, 0.35], [3.9, 0.12]].forEach(([ratio, level]) =>
      this.play(new OscillatorNode(this.ctx!, { frequency: midi(pitch) * ratio }), t, length / Math.sqrt(ratio), volume * level, 0.006, undefined, out));
  }

  private pad(t: number, pitch: number, length: number) {
    const lp = new BiquadFilterNode(this.ctx!, { type: 'lowpass', frequency: 620 });
    this.play(new OscillatorNode(this.ctx!, { type: 'sawtooth', frequency: midi(pitch), detune: Math.random() * 10 - 5 }), t, length * 1.35, 0.055, length * 0.35, lp, this.music);
  }

  private schedule() {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') return;
    while (this.mode !== 'off' && this.nextBar < ctx.currentTime + 0.6) {
      if (this.mode === 'calm') this.calmBar(this.nextBar); else this.finaleSong(this.nextBar);
    }
  }

  private calmBar(t: number) {
    const beat = 0.62, chord = CALM_CHORDS[this.bar % CALM_CHORDS.length];
    chord.forEach((p) => this.pad(t, p, beat * 6));
    for (let i = 0; i < 6; i++)
      if (Math.random() < 0.72) this.bell(t + i * beat, chord[Math.floor(Math.random() * chord.length)] + 12 * (Math.random() < 0.4 ? 2 : 1), 0.085, 1.8, this.music);
    this.bar++;
    this.nextBar = t + beat * 6;
  }

  private finaleSong(t: number) {
    const beat = 0.62;
    let at = t;
    for (const [p, beats] of AULD) {
      this.bell(at, p + 12, 0.2, 1.6, this.music);
      this.bell(at, p, 0.12, 1.8, this.music);
      at += beats * beat;
    }
    AULD_CHORDS.forEach((c, i) => c.forEach((p) => this.pad(t + (1 + i * 4) * beat, p, beat * 4)));
    this.nextBar = at + beat;
  }
}
