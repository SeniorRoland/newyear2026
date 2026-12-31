export interface Tilt { x: number; y: number }
export interface Held { beta: number; gamma: number }

/** Furthest the envelope turns, in degrees. */
export const MAX_TILT: Tilt = { x: 16, y: 26 };

const limit = (v: number, max: number) => Math.min(max, Math.max(-max, v)) + 0; // + 0 turns -0 into 0

/** Pointer position as a share of the screen, from the top left corner. */
export const tiltFromPointer = (px: number, py: number): Tilt =>
  ({ x: limit((1 - py * 2) * MAX_TILT.x, MAX_TILT.x), y: limit((px * 2 - 1) * MAX_TILT.y, MAX_TILT.y) });

/** Phone movement since `start`, for a screen turned by `angle` degrees. */
export function tiltFromDevice(now: Held, start: Held, angle: number): Tilt {
  const b = now.beta - start.beta, g = now.gamma - start.gamma;
  const [x, y] = angle === 90 ? [g, b] : angle === 270 ? [-g, -b] : [-b, g];
  return { x: limit(x, MAX_TILT.x), y: limit(y, MAX_TILT.y) };
}
