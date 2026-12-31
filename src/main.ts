import './style.css';
import { Sound } from './audio';
import { decodeCard, type Card } from './card';
import { Director, type DirectorEvent } from './director';
import type { Kind } from './fireworks';
import { CardUi, showFallback, showNoCard } from './ui';
import { World } from './world';

const app = document.getElementById('app')!;
// A different card may be pasted into the same tab.
addEventListener('hashchange', () => location.reload());

// The editor is left out of the public build; it runs only with `npm run dev`.
const edit = import.meta.env.DEV ? () => { location.hash = ''; } : undefined;

function showCard(card: Card) {
  document.title = 'Újévi képeslapod érkezett';
  const canvas = document.createElement('canvas');
  const sound = new Sound();
  /** Missing until the city has loaded; the envelope is already on screen. */
  let world: World | undefined;
  let stopped = false;
  const plainCard = (reason?: unknown) => {
    if (stopped) return;
    stopped = true;
    console.warn('3D scene unavailable, showing the plain card.', reason);
    showFallback(app, card, edit);
  };
  const ready = World.create(canvas, card, sound, matchMedia('(prefers-reduced-motion: reduce)').matches);

  let kind: Kind = 'sphere';
  const onEvent = (e: DirectorEvent) => {
    if (e.type === 'count') { ui.setCount(e.n); sound.tick(e.n); return; }
    ui.setPhase(e.phase);
    canvas.classList.toggle('draggable', e.phase === 'message');
    world?.setPhase(e.phase);
    if (e.phase === 'arrival') sound.setMusic('calm');
    if (e.phase === 'countdown') sound.setMusic('off');
    if (e.phase === 'show') { sound.finale(); sound.setMusic('finale'); }
    if (e.phase === 'free') sound.setMusic('calm');
  };
  const director = new Director(onEvent);
  const ui = new CardUi(card, {
    open: () => { sound.start(); void ready.then(() => director.open(), () => {}); },
    replay: () => {
      director.replay();
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], 1200); // softens the jump back to the aerial view
    },
    free: () => director.free(), edit,
    mute: (m) => sound.setMuted(m), kind: (k) => { kind = k; },
  });

  // Dragging during the message looks around the floating text.
  let finger: { id: number; x: number; y: number } | undefined;
  canvas.addEventListener('pointerdown', (e) => {
    if (director.phase === 'message' && !finger) {
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (!world || !director.canLaunch) return;
    world.launchAt((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, director.phase === 'free' ? kind : undefined);
    ui.launched();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (finger?.id !== e.pointerId || director.phase !== 'message') return;
    world?.lookAround((e.clientX - finger.x) / innerWidth, (e.clientY - finger.y) / innerHeight);
    finger.x = e.clientX;
    finger.y = e.clientY;
    ui.lookedAround();
  });
  for (const type of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(type, (e) => { if (finger?.id === e.pointerId) { finger = undefined; world?.stopLooking(); } });
  app.replaceChildren(canvas, ui.root);

  canvas.addEventListener('webglcontextlost', () => plainCard('context lost'));
  let last = performance.now();
  const frame = (now: number) => {
    if (stopped || !world) return;
    const real = Math.max(0, (now - last) / 1000);
    last = now;
    director.tick(real);
    world.update(Math.min(real, 0.1));
    world.watchFrameRate(real);
    requestAnimationFrame(frame);
  };
  ready.then((w) => {
    if (stopped) return;
    world = w;
    last = performance.now();
    requestAnimationFrame(frame);
    if (import.meta.env.DEV) Object.assign(window, { __card: { director, world, sound } });
  }).catch(plainCard);
}

const decoded = decodeCard(location.hash);
if (decoded.kind === 'ok') showCard(decoded.card);
else if (import.meta.env.DEV) void import('./editor').then((m) => m.showEditor(app, decoded.kind === 'invalid'));
else showNoCard(app, decoded.kind === 'invalid');
