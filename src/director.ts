export type Phase = 'envelope' | 'arrival' | 'countdown' | 'show' | 'year' | 'message' | 'free';
export type DirectorEvent = { type: 'phase'; phase: Phase } | { type: 'count'; n: number };

export const SECONDS = { arrival: 30, countdown: 10, show: 40, year: 9 };
const NEXT: Partial<Record<Phase, Phase>> = { arrival: 'countdown', countdown: 'show', show: 'year', year: 'message' };

/** Drives the card from envelope to message; knows nothing about rendering. */
export class Director {
  phase: Phase = 'envelope';
  elapsed = 0;
  private lastCount = 0;

  constructor(private readonly on: (e: DirectorEvent) => void) {}

  /** The recipient may add rockets of their own. */
  get canLaunch() { return this.phase === 'show' || this.phase === 'free'; }

  open() { if (this.phase === 'envelope') this.go('arrival'); }
  /** Plays the whole card again from the intro. */
  replay() { if (this.phase === 'message' || this.phase === 'free') this.go('arrival'); }
  free() { if (this.phase === 'message') this.go('free'); }

  tick(dt: number) {
    // Background tabs deliver one huge step; clamp it so nothing is skipped.
    this.elapsed += Math.min(dt, 0.1);
    if (this.phase === 'countdown') {
      const n = Math.ceil(SECONDS.countdown - this.elapsed);
      if (n > 0 && n !== this.lastCount) { this.lastCount = n; this.on({ type: 'count', n }); }
    }
    const next = NEXT[this.phase];
    if (next && this.elapsed >= SECONDS[this.phase as keyof typeof SECONDS]) this.go(next);
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.elapsed = 0;
    this.lastCount = 0;
    this.on({ type: 'phase', phase });
  }
}
