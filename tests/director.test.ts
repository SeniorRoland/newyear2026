import { describe, expect, it } from 'vitest';
import { Director, type DirectorEvent } from '../src/director';

function setup() {
  const events: DirectorEvent[] = [];
  const d = new Director((e) => events.push(e));
  const run = (s: number) => { for (let i = 0; i < Math.round(s * 20); i++) d.tick(0.05); };
  return { d, events, run };
}

describe('Director', () => {
  it('waits on the envelope until opened', () => {
    const { d, run } = setup();
    run(60);
    expect(d.phase).toBe('envelope');
    d.open();
    expect(d.phase).toBe('arrival');
    run(29.5); expect(d.phase).toBe('arrival');
    run(1); expect(d.phase).toBe('play');
  });
  it('accepts launches only in play and free', () => {
    const { d, run } = setup();
    expect(d.launch()).toBe(false);
    d.open(); expect(d.launch()).toBe(false);
    run(31); expect(d.launch()).toBe(true);
    d.free(); expect(d.phase).toBe('play');
  });
  it('starts the finale after 25 launches', () => {
    const { d, run } = setup();
    d.open(); run(31);
    for (let i = 0; i < 24; i++) d.launch();
    expect(d.phase).toBe('play');
    d.launch(); expect(d.phase).toBe('countdown');
  });
  it('offers skip after 60 seconds', () => {
    const { d, run } = setup();
    d.open(); run(31); d.skip();
    expect(d.canSkip).toBe(false); expect(d.phase).toBe('play');
    run(60); expect(d.canSkip).toBe(true);
    d.skip(); expect(d.phase).toBe('countdown');
  });
  it('fires on its own after 8 idle seconds', () => {
    const { d, events, run } = setup();
    d.open(); run(30.1); d.launch();
    run(7.5); expect(events.filter((e) => e.type === 'auto')).toHaveLength(0);
    run(1); expect(events.filter((e) => e.type === 'auto')).toHaveLength(1);
  });
  it('reaches the message with no input and counts 10 to 1 once', () => {
    const { d, events, run } = setup();
    d.open(); run(30 + 211 + 10 + 20 + 10 + 2);
    expect(d.phase).toBe('message');
    expect(events.flatMap((e) => (e.type === 'count' ? [e.n] : []))).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(events.flatMap((e) => (e.type === 'phase' ? [e.phase] : [])))
      .toEqual(['arrival', 'play', 'countdown', 'show', 'year', 'message']);
    run(120); expect(d.phase).toBe('message');
  });
  it('does not jump ahead after a background pause', () => {
    const { d } = setup();
    d.open(); d.tick(100);
    expect(d.elapsed).toBeCloseTo(0.1);
  });
  it('replays the finale and allows free play', () => {
    const { d, run } = setup();
    d.open(); run(283);
    d.free(); expect(d.phase).toBe('free');
    for (let i = 0; i < 40; i++) expect(d.launch()).toBe(true);
    expect(d.phase).toBe('free');
    d.replay(); expect(d.phase).toBe('countdown');
    run(41); expect(d.phase).toBe('message');
  });
});
