export type Phase = 'envelope' | 'arrival' | 'play' | 'countdown' | 'show' | 'year' | 'message' | 'free';
export type DirectorEvent = { type: 'phase'; phase: Phase } | { type: 'count'; n: number } | { type: 'auto' };

export const MAX_LAUNCHES = 25;
const SKIP_AFTER = 60;
const IDLE_LAUNCH = 8;
const TIMED: Partial<Record<Phase, { seconds: number; next: Phase }>> = {
  arrival: { seconds: 30, next: 'play' },
  play: { seconds: 210, next: 'countdown' },
  countdown: { seconds: 10, next: 'show' },
  show: { seconds: 20, next: 'year' },
  year: { seconds: 10, next: 'message' },
};

/** Drives the card from envelope to message; knows nothing about rendering. */
export class Director {
  phase: Phase = 'envelope';
  launches = 0;
  elapsed = 0;
  private idle = 0;
  private lastCount = 0;

  constructor(private readonly on: (e: DirectorEvent) => void) {}

  get canSkip() { return this.phase === 'play' && this.elapsed >= SKIP_AFTER; }

  open() { if (this.phase === 'envelope') this.go('arrival'); }
  skip() { if (this.canSkip) this.go('countdown'); }
  replay() { if (this.phase === 'message' || this.phase === 'free') this.go('countdown'); }
  free() { if (this.phase === 'message') this.go('free'); }

  launch(): boolean {
    if (this.phase !== 'play' && this.phase !== 'free') return false;
    this.idle = 0;
    this.launches++;
    if (this.phase === 'play' && this.launches >= MAX_LAUNCHES) this.go('countdown');
    return true;
  }

  tick(dt: number) {
    // Background tabs deliver one huge step; clamp it so nothing is skipped.
    const step = Math.min(dt, 0.1);
    this.elapsed += step;
    if (this.phase === 'countdown') {
      const n = Math.ceil(10 - this.elapsed);
      if (n > 0 && n !== this.lastCount) { this.lastCount = n; this.on({ type: 'count', n }); }
    }
    if (this.phase === 'play') {
      this.idle += step;
      if (this.idle >= IDLE_LAUNCH) { this.on({ type: 'auto' }); this.launch(); }
    }
    const timed = TIMED[this.phase];
    if (timed && this.elapsed >= timed.seconds) this.go(timed.next);
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.elapsed = 0;
    this.idle = 0;
    this.lastCount = 0;
    this.on({ type: 'phase', phase });
  }
}
