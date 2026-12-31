import { describe, expect, it } from 'vitest';
import { LIMIT, Orbit } from '../src/orbit';

const run = (o: Orbit, seconds: number, active = true) => {
  const seen = { yaw: [0, 0], up: [0, 0] };
  for (let i = 0; i < seconds * 30; i++) {
    o.update(1 / 30, active);
    seen.yaw = [Math.min(seen.yaw[0], o.yaw), Math.max(seen.yaw[1], o.yaw)];
    seen.up = [Math.min(seen.up[0], o.up), Math.max(seen.up[1], o.up)];
  }
  return seen;
};
const deg = Math.PI / 180;

describe('Orbit', () => {
  it('stays still while the text is forming, then drifts to both sides', () => {
    const o = new Orbit(false);
    run(o, 2);
    expect(o.yaw).toBe(0);
    const seen = run(o, 90);
    expect(seen.yaw[0]).toBeLessThan(-12 * deg);
    expect(seen.yaw[1]).toBeGreaterThan(12 * deg);
    expect(Math.max(-seen.yaw[0], seen.yaw[1])).toBeLessThan(18 * deg);
    expect(seen.up[1]).toBeGreaterThan(5 * deg);
  });
  it('follows a drag but never past its limits', () => {
    const o = new Orbit(false);
    run(o, 1);
    o.drag(-5, 5); run(o, 2);
    expect(o.yaw).toBeCloseTo(LIMIT.yaw, 2);
    expect(o.up).toBeCloseTo(LIMIT.up, 2);
    o.drag(20, -20); run(o, 2);
    expect(o.yaw).toBeCloseTo(-LIMIT.yaw, 2);
    expect(o.up).toBeCloseTo(-LIMIT.down, 2);
  });
  it('answers at once when dragged back from the limit', () => {
    const o = new Orbit(false);
    o.drag(-50, 0); run(o, 2);
    o.drag(0.5, 0); run(o, 2);
    expect(o.yaw).toBeLessThan(LIMIT.yaw * 0.7);
  });
  it('holds while the finger is down and returns after release', () => {
    const o = new Orbit(true);
    o.drag(-0.8, 0); run(o, 20);
    expect(o.yaw).toBeGreaterThan(15 * deg);
    o.release(); run(o, 20);
    expect(Math.abs(o.yaw)).toBeLessThan(1 * deg);
  });
  it('does not move on its own with reduced motion', () => {
    const o = new Orbit(true);
    const seen = run(o, 60);
    expect([...seen.yaw, ...seen.up]).toEqual([0, 0, 0, 0]);
  });
  it('comes back to the middle when the message is dismissed', () => {
    const o = new Orbit(false);
    run(o, 20); o.drag(-1, 0.5); run(o, 1);
    run(o, 4, false);
    expect(Math.abs(o.yaw)).toBeLessThan(0.01);
    expect(Math.abs(o.up)).toBeLessThan(0.01);
  });
});
