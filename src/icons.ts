import { button } from './dom';

const NS = 'http://www.w3.org/2000/svg';
const ray = (deg: number, from: number, to: number, cx = 12, cy = 12) => {
  const a = (deg * Math.PI) / 180, p = (r: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(from)}L${p(to)}`;
};
const burst = (n: number, from: number, to: number, cx?: number, cy?: number) =>
  Array.from({ length: n }, (_, i) => ray((i * 360) / n - 90, from, to, cx, cy)).join('');
const star = (x: number, y: number, r: number) => {
  const q = r * 0.24;
  return `M${x} ${y - r}L${x + q} ${y - q}L${x + r} ${y}L${x + q} ${y + q}L${x} ${y + r}L${x - q} ${y + q}L${x - r} ${y}L${x - q} ${y - q}Z`;
};
const SPEAKER = 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z';

/** Line drawings on a 24 by 24 grid; `fill` marks the solid ones. */
const ICONS = {
  soundOn: { d: `${SPEAKER}M15.5 9a4.2 4.2 0 0 1 0 6M18 6.3a8 8 0 0 1 0 11.4` },
  soundOff: { d: `${SPEAKER}M16 9.5l5 5M21 9.5l-5 5` },
  // A rocket's trail and its burst.
  fireworks: { d: `${burst(8, 2.6, 6.6, 12, 8.6)}M12 17.5v4` },
  replay: { d: 'M5.2 8.2A8 8 0 1 1 4 12.6M4.6 3.6v4.9h4.9' },
  sphere: { d: `${burst(12, 6.6, 9.4)}${burst(6, 2, 3.8)}` },
  willow: { d: 'M12 5v15M12 5C9 4.5 7.5 7 7.5 17M12 5c3-.5 4.5 2 4.5 12M12 5C7 2.5 3.5 5.5 3.5 13M12 5c5-2.5 8.5.5 8.5 8' },
  crackle: { d: `${star(9, 10, 6)}${star(18, 5.5, 3.2)}${star(17, 17.5, 4)}`, fill: true },
} as const;
export type Icon = keyof typeof ICONS;

function draw(name: Icon) {
  const icon = ICONS[name], svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', icon.d);
  if ('fill' in icon) path.setAttribute('class', 'solid');
  svg.append(path);
  return svg;
}

/** Shows the icon; its name stays available as a tooltip and to screen readers. */
export function setIcon(b: HTMLButtonElement, name: Icon, label: string) {
  b.replaceChildren(draw(name));
  b.title = label;
  b.setAttribute('aria-label', label);
}

export function iconButton(name: Icon, label: string, onClick: () => void, cls = '') {
  const b = button('', onClick, `btn icon ${cls}`.trim());
  setIcon(b, name, label);
  return b;
}
