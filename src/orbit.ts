const DEG = Math.PI / 180;
/** How far the viewpoint may travel around the message, in radians. */
export const LIMIT = { yaw: 30 * DEG, up: 25 * DEG, down: 15 * DEG };
/** The text is left alone while it is forming. */
const START = 3;
const HOLD = 2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Viewpoint circling the message: a slow drift of its own plus whatever the recipient drags. */
export class Orbit {
  /** Positive moves the viewer to the right. */
  yaw = 0;
  /** Positive lifts the viewer. */
  up = 0;
  private time = 0;
  private driftYaw = 0;
  private driftUp = 0;
  private dragYaw = 0;
  private dragUp = 0;
  private held = false;
  private sinceRelease = 0;

  constructor(private readonly still: boolean) {}

  reset() {
    this.yaw = this.up = this.time = this.driftYaw = this.driftUp = this.dragYaw = this.dragUp = 0;
    this.held = false;
  }

  /** Movement as a share of the screen; the scene follows the finger. */
  drag(x: number, y: number) {
    this.held = true;
    this.dragYaw = clamp(this.dragYaw - x * LIMIT.yaw * 2, -LIMIT.yaw - this.driftYaw, LIMIT.yaw - this.driftYaw);
    this.dragUp = clamp(this.dragUp + y * LIMIT.up * 2, -LIMIT.down - this.driftUp, LIMIT.up - this.driftUp);
  }
  release() { this.held = false; this.sinceRelease = 0; }

  update(dt: number, active: boolean) {
    if (!active) {
      this.time = this.driftYaw = this.driftUp = this.dragYaw = this.dragUp = 0;
      this.held = false;
    } else {
      if (!this.held) {
        this.time += dt;
        this.sinceRelease += dt;
        if (this.sinceRelease > HOLD) {
          const back = Math.exp(-dt * 0.5);
          this.dragYaw *= back;
          this.dragUp *= back;
        }
      }
      const t = this.time - START;
      if (!this.still && t > 0) {
        const ease = 1 - Math.exp(-t * 0.25);
        this.driftYaw = 15 * DEG * ease * Math.sin(t * 0.26);
        this.driftUp = ease * (3 - 5.5 * Math.cos(t * 0.19)) * DEG;
      }
    }
    const follow = 1 - Math.exp(-dt * (this.held ? 9 : 2.5));
    this.yaw += (clamp(this.driftYaw + this.dragYaw, -LIMIT.yaw, LIMIT.yaw) - this.yaw) * follow;
    this.up += (clamp(this.driftUp + this.dragUp, -LIMIT.down, LIMIT.up) - this.up) * follow;
  }
}
