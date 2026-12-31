import { button, el } from './dom';
import { type Held, type Tilt, tiltFromDevice, tiltFromPointer } from './tilt';

const layers = (cls: string, n: number) => Array.from({ length: n }, (_, i) => {
  const s = el('span', { class: cls });
  s.style.setProperty('--i', String(i));
  return s;
});

/** A paper envelope standing in space: it turns after the pointer or the phone, and opens when tapped. */
export function createEnvelope(to: string, open: () => void): HTMLElement {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stop = new AbortController();
  const flap = el('span', { class: 'env-flap' },
    el('span', { class: 'env-flap-front' }, el('span')), el('span', { class: 'env-flap-back' }),
    el('span', { class: 'env-seal' }, ...layers('env-wax', 7), el('span', { class: 'env-stamp', text: '2027' })));
  const text = el('span', { class: 'env-text', text: `Kedves ${to}, képeslapod érkezett!` });
  if (to.length > 20) text.classList.add('long');
  const letter = el('span', { class: 'env-letter' });
  letter.setAttribute('aria-hidden', 'true');
  const body = el('span', { class: 'env-body' },
    ...layers('env-edge', 10), el('span', { class: 'env-inside' }), letter,
    el('span', { class: 'env-pocket' }, el('span', { class: 'env-folds' }), el('span', { class: 'env-shine' })), text, flap);
  const wrap = el('div', { class: 'envelope-wrap' });
  const tap = button('', () => {
    if (wrap.classList.contains('opened')) return;
    wrap.classList.add('opened');
    stop.abort();
    pose({ x: 6, y: 0 });
    open();
  }, 'envelope');
  tap.append(el('span', { class: 'env-shadow' }), body);
  wrap.append(tap, el('p', { class: 'env-hint', text: 'Koppints a borítékra. Hanggal az igazi.' }));

  const pose = ({ x, y }: Tilt) => {
    wrap.style.setProperty('--rx', `${x.toFixed(2)}deg`);
    wrap.style.setProperty('--ry', `${y.toFixed(2)}deg`);
    wrap.style.setProperty('--shine', `${(50 + y * 2.2 - x).toFixed(1)}%`);
  };
  pose({ x: 9, y: -16 });
  if (still) return wrap;

  const { signal } = stop;
  let wanted: Tilt | undefined, start: Held | undefined;
  const now: Tilt = { x: 9, y: -16 };
  addEventListener('pointermove', (e) => { wanted = tiltFromPointer(e.clientX / innerWidth, e.clientY / innerHeight); }, { signal });
  document.documentElement.addEventListener('pointerleave', () => { wanted = undefined; }, { signal });
  addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    const held = { beta: e.beta, gamma: e.gamma };
    wanted = tiltFromDevice(held, start ??= held, screen.orientation?.angle ?? 0);
  }, { signal });
  let last = performance.now();
  const frame = (t: number) => {
    if (signal.aborted) return;
    const k = 1 - Math.exp(-Math.min(0.1, (t - last) / 1000) * 5), s = t / 1000;
    last = t;
    // Drifts on its own until something steers it, and a little even then.
    const own = wanted ? 0.2 : 1;
    now.x += ((wanted?.x ?? 0) + own * (3 + 6 * Math.sin(s * 0.8)) - now.x) * k;
    now.y += ((wanted?.y ?? 0) - own * 18 * Math.cos(s * 0.6) - now.y) * k;
    pose(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return wrap;
}
