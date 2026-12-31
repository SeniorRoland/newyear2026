import { describe, expect, it } from 'vitest';
import { Director, type DirectorEvent } from '../src/director';

function setup() {
  const events: DirectorEvent[] = [];
  const d = new Director((e) => events.push(e));
  const run = (s: number) => { for (let i = 0; i < Math.round(s * 20); i++) d.tick(0.05); };
  const phases = () => events.flatMap((e) => (e.type === 'phase' ? [e.phase] : []));
  return { d, events, run, phases };
}
const WHOLE = 30 + 10 + 40 + 9 + 1;

describe('Director', () => {
  it('waits on the envelope until opened', () => {
    const { d, run } = setup();
    run(60);
    expect(d.phase).toBe('envelope');
    d.open();
    expect(d.phase).toBe('arrival');
  });
  it('goes from the intro straight to the countdown, then to the fireworks', () => {
    const { d, run } = setup();
    d.open();
    run(29.5); expect(d.phase).toBe('arrival');
    run(1); expect(d.phase).toBe('countdown');
    run(10); expect(d.phase).toBe('show');
  });
  it('reaches the message with no input and counts 10 to 1 once', () => {
    const { d, events, run, phases } = setup();
    d.open(); run(WHOLE);
    expect(phases()).toEqual(['arrival', 'countdown', 'show', 'year', 'message']);
    expect(events.flatMap((e) => (e.type === 'count' ? [e.n] : []))).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    run(120); expect(d.phase).toBe('message');
  });
  it('accepts taps only while fireworks are flying', () => {
    const { d, run } = setup();
    expect(d.canLaunch).toBe(false);
    d.open(); expect(d.canLaunch).toBe(false);
    run(31); expect(d.canLaunch).toBe(false);
    run(10); expect(d.canLaunch).toBe(true);
    run(50); expect(d.phase).toBe('message'); expect(d.canLaunch).toBe(false);
    d.free(); expect(d.canLaunch).toBe(true);
  });
  it('does not jump ahead after a background pause', () => {
    const { d } = setup();
    d.open(); d.tick(100);
    expect(d.elapsed).toBeCloseTo(0.1);
  });
  it('replays everything from the intro, after the message or free play', () => {
    const { d, run, phases } = setup();
    d.replay(); d.free(); expect(d.phase).toBe('envelope');
    d.open(); d.replay(); expect(phases()).toEqual(['arrival']);
    run(WHOLE); d.replay(); expect(d.phase).toBe('arrival');
    run(WHOLE); expect(d.phase).toBe('message');
    d.free(); run(300); expect(d.phase).toBe('free');
    d.replay(); expect(d.phase).toBe('arrival');
  });
});
