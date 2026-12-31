import './style.css';
import { Sound } from './audio';
import { decodeCard, type Card } from './card';
import { Director, MAX_LAUNCHES, type DirectorEvent } from './director';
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
  let world: World;
  try {
    world = new World(canvas, sound, matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) {
    console.warn('3D scene unavailable, showing the plain card.', e);
    showFallback(app, card, edit);
    return;
  }

  let kind: Kind = 'sphere';
  const onEvent = (e: DirectorEvent) => {
    if (e.type === 'auto') { world.launchRandom(); return; }
    if (e.type === 'count') { ui.setCount(e.n); sound.tick(e.n); return; }
    ui.setPhase(e.phase);
    world.setPhase(e.phase);
    if (e.phase === 'countdown') sound.setMusic('off');
    if (e.phase === 'show') { sound.finale(); sound.setMusic('finale'); }
    if (e.phase === 'free') sound.setMusic('calm');
  };
  const director = new Director(onEvent);
  const ui = new CardUi(card, {
    open: () => { sound.start(); director.open(); },
    skip: () => director.skip(), replay: () => director.replay(), free: () => director.free(), edit,
    mute: (m) => sound.setMuted(m), kind: (k) => { kind = k; },
  });

  canvas.addEventListener('pointerdown', (e) => {
    const { phase } = director;
    if (phase !== 'play' && phase !== 'free') return;
    world.launchAt((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, kind);
    ui.launched();
    director.launch();
  });
  app.replaceChildren(canvas, ui.root);

  let stopped = false;
  canvas.addEventListener('webglcontextlost', () => { stopped = true; showFallback(app, card, edit); });
  let last = performance.now();
  const frame = (now: number) => {
    if (stopped) return;
    const real = Math.max(0, (now - last) / 1000);
    last = now;
    director.tick(real);
    ui.showSkip(director.canSkip);
    world.setLife(0.06 + director.launches / MAX_LAUNCHES);
    world.update(Math.min(real, 0.1));
    world.watchFrameRate(real);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) Object.assign(window, { __card: { director, world, sound } });
}

const decoded = decodeCard(location.hash);
if (decoded.kind === 'ok') showCard(decoded.card);
else if (import.meta.env.DEV) void import('./editor').then((m) => m.showEditor(app, decoded.kind === 'invalid'));
else showNoCard(app, decoded.kind === 'invalid');
