import { describe, expect, it } from 'vitest';
import { MAX_TILT, tiltFromDevice, tiltFromPointer } from '../src/tilt';

describe('tiltFromPointer', () => {
  it('turns the envelope towards the pointer', () => {
    expect(tiltFromPointer(0.5, 0.5)).toEqual({ x: 0, y: 0 });
    expect(tiltFromPointer(1, 0)).toEqual({ x: MAX_TILT.x, y: MAX_TILT.y });
    expect(tiltFromPointer(0, 1)).toEqual({ x: -MAX_TILT.x, y: -MAX_TILT.y });
  });
});

describe('tiltFromDevice', () => {
  const start = { beta: 45, gamma: 0 };
  it('is flat in the position the phone was first held', () => {
    expect(tiltFromDevice(start, start, 0)).toEqual({ x: 0, y: 0 });
  });
  it('follows the phone, up to the limits', () => {
    expect(tiltFromDevice({ beta: 45, gamma: 10 }, start, 0)).toEqual({ x: 0, y: 10 });
    expect(tiltFromDevice({ beta: 120, gamma: -80 }, start, 0)).toEqual({ x: -MAX_TILT.x, y: -MAX_TILT.y });
  });
  it('swaps the axes when the phone lies on its side', () => {
    expect(tiltFromDevice({ beta: 55, gamma: 0 }, start, 90)).toEqual({ x: 0, y: 10 });
    expect(tiltFromDevice({ beta: 55, gamma: 0 }, start, 270)).toEqual({ x: 0, y: -10 });
  });
});
