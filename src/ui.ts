import type { Card } from './card';
import type { Phase } from './director';
import type { Kind } from './fireworks';
import { button, el } from './dom';

export interface UiActions {
  open(): void; replay(): void; free(): void;
  /** Back to the editor; only available where the editor runs. */
  edit?(): void;
  mute(muted: boolean): void; kind(k: Kind): void;
}

const KINDS: [Kind, string][] = [['sphere', 'Gömb'], ['willow', 'Aranyeső'], ['crackle', 'Csillagszóró']];

const DEVELOPER = { name: 'Csuhai Roland', email: 'csuhai.roland@gmail.com' };

function developer() {
  const mail = el('a', { text: DEVELOPER.email });
  mail.href = `mailto:${DEVELOPER.email}`;
  const line = el('span', { class: 'developer' });
  line.append(`Fejlesztette: ${DEVELOPER.name} · `, mail);
  return line;
}

function messageCard(card: Card) {
  return el('div', { class: 'message' },
    el('p', { class: 'message-to', text: `Kedves ${card.to}!` }),
    el('p', { class: 'message-text', text: card.message }),
    el('p', { class: 'message-from', text: card.from }));
}

/** Plain card for devices that cannot show the 3D scene. */
export function showFallback(root: HTMLElement, card: Card, edit?: () => void) {
  root.replaceChildren(el('main', { class: 'fallback' },
    el('p', { class: 'fallback-year', text: '2027' }), messageCard(card),
    ...editButton(edit), el('p', { class: 'credits' }, developer())));
}

const editButton = (edit?: () => void) => (edit ? [button('Vissza a szerkesztőhöz', edit)] : []);

/** Shown on the public site when the address holds no readable card. */
export function showNoCard(root: HTMLElement, damaged: boolean) {
  document.title = 'Újévi képeslap';
  root.replaceChildren(el('main', { class: 'fallback' },
    el('p', { class: 'fallback-year', text: '2027' }),
    el('h1', { text: damaged ? 'Ez a képeslaplink hiányos vagy sérült' : 'Itt most nincs képeslap' }),
    el('p', { class: 'lead', text: damaged ? 'Kérd el újra a teljes linket a feladótól.' : 'Ha képeslapot kaptál, a teljes linket nyisd meg, amit a feladó küldött.' }),
    el('p', { class: 'credits' }, developer())));
}

export class CardUi {
  readonly root = el('div', { class: 'ui' });
  private readonly envelope: HTMLElement;
  private readonly hint = el('p', { class: 'play-hint', text: 'Koppints az égre!' });
  private readonly lookHint = el('p', { class: 'look-hint', text: 'Húzd el a képet, és nézz körül!' });
  private readonly count = el('div', { class: 'countdown' });
  private readonly kinds = el('div', { class: 'kinds' });
  private readonly message: HTMLElement;
  private readonly after: HTMLElement;
  private readonly freeButton: HTMLButtonElement;
  private readonly credits = el('p', { class: 'credits' });

  constructor(card: Card, act: UiActions) {
    const flap = button('', () => { this.envelope.classList.add('opened'); act.open(); }, 'envelope');
    flap.append(
      el('span', { class: 'env-flap' }), el('span', { class: 'env-seal', text: '2027' }),
      el('span', { class: 'env-text', text: `Kedves ${card.to}, képeslapod érkezett!` }));
    this.envelope = el('div', { class: 'envelope-wrap' }, flap, el('p', { class: 'env-hint', text: 'Koppints a borítékra. Hanggal az igazi.' }));

    this.kinds.setAttribute('role', 'group');
    this.kinds.setAttribute('aria-label', 'Rakéta típusa');
    const kindButtons = KINDS.map(([k, name], i) => {
      const b = button(name, () => {
        kindButtons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        act.kind(k);
      }, 'btn kind');
      b.setAttribute('aria-pressed', String(i === 0));
      return b;
    });
    this.kinds.append(...kindButtons);

    // Sparks draw the visible message; this copy is for screen readers.
    this.message = messageCard(card);
    this.message.classList.add('unseen');
    this.message.setAttribute('aria-live', 'polite');
    this.freeButton = button('Szabad tűzijáték', act.free);
    this.after = el('div', { class: 'after' },
      this.freeButton, button('Újra lejátszás', act.replay), ...editButton(act.edit));

    const link = (text: string, href: string) => {
      const a = el('a', { text });
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      return a;
    };
    // Both licences require these credits to stay visible.
    this.credits.append(
      developer(),
      'Országház: ', link('Ákos modellje', 'https://sketchfab.com/3d-models/hungarian-parliament-building-wip-ec4f9f1cc8b1433498009fc7df151ecc'),
      ' átalakítva, ', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/deed.hu'),
      ' · Térkép: ', link('© OpenStreetMap közreműködői', 'https://www.openstreetmap.org/copyright'),
    );

    let muted = false;
    const mute = button('Hang ki', () => {
      muted = !muted;
      mute.textContent = muted ? 'Hang be' : 'Hang ki';
      act.mute(muted);
    }, 'btn mute');

    this.root.append(this.envelope, this.hint, this.count, this.message,
      el('div', { class: 'bottom' }, this.lookHint, this.kinds, this.after, this.credits), mute);
    this.setPhase('envelope');
  }

  setPhase(p: Phase) {
    this.envelope.inert = p !== 'envelope';
    this.hint.hidden = p !== 'free';
    this.lookHint.hidden = p !== 'message';
    this.kinds.hidden = p !== 'free';
    this.count.hidden = p !== 'countdown';
    this.message.hidden = p !== 'message';
    this.after.hidden = p !== 'message' && p !== 'free';
    this.freeButton.hidden = p === 'free';
    this.credits.hidden = p !== 'envelope' && p !== 'message';
  }

  setCount(n: number) {
    this.count.replaceChildren(el('span', { text: String(n) }));
  }
  lookedAround() { this.lookHint.hidden = true; }
  launched() { this.hint.hidden = true; }
}
