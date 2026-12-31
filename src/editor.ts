import { LIMITS, encodeCard, textLength, validateCard, type Card } from './card';
import { button, el } from './dom';

const DRAFT = 'ujevi-kepeslap-piszkozat';
const LABELS: Record<keyof Card, string> = { to: 'Kinek küldöd?', message: 'Üzeneted', from: 'Aláírás' };
const HINTS: Record<keyof Card, string> = {
  to: 'Például: Anna',
  message: 'Boldog új évet! Legyen 2027 tele nevetéssel és közös élményekkel.',
  from: 'Például: Peti',
};

function loadDraft(): Partial<Card> {
  try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}') ?? {}; } catch { return {}; }
}

export function showEditor(root: HTMLElement, invalidLink: boolean) {
  document.title = 'Újévi képeslap készítése';
  const draft = loadDraft();
  const inputs = {} as Record<keyof Card, HTMLInputElement | HTMLTextAreaElement>;
  const errors = {} as Record<keyof Card, HTMLElement>;
  const form = el('form', { class: 'editor-form' });
  form.noValidate = true;

  const read = (): Card => ({ to: inputs.to.value.trim(), message: inputs.message.value.trim(), from: inputs.from.value.trim() });

  for (const f of ['to', 'message', 'from'] as const) {
    const input = el(f === 'message' ? 'textarea' : 'input');
    if (input instanceof HTMLTextAreaElement) input.rows = 4;
    input.id = f;
    input.placeholder = HINTS[f];
    input.autocomplete = 'off';
    input.value = typeof draft[f] === 'string' ? draft[f] : '';
    const label = el('label', { text: LABELS[f] });
    label.htmlFor = f;
    const count = el('span', { class: 'count' });
    const error = el('p', { class: 'error' });
    error.id = `${f}-error`;
    input.setAttribute('aria-describedby', error.id);
    const refresh = () => {
      const n = textLength(input.value.trim());
      count.textContent = `${n}/${LIMITS[f]}`;
      count.classList.toggle('over', n > LIMITS[f]);
    };
    input.addEventListener('input', () => {
      refresh();
      error.textContent = '';
      input.removeAttribute('aria-invalid');
      result.hidden = true;
      try { sessionStorage.setItem(DRAFT, JSON.stringify(read())); } catch { /* storage may be blocked */ }
    });
    refresh();
    inputs[f] = input;
    errors[f] = error;
    form.append(el('div', { class: 'field' }, el('div', { class: 'field-head' }, label, count), input, error));
  }

  const status = el('p', { class: 'status' });
  status.setAttribute('role', 'status');
  const linkBox = el('input', { label: 'A képeslap linkje' });
  linkBox.readOnly = true;
  linkBox.addEventListener('focus', () => linkBox.select());
  const result = el('div', { class: 'result' }, status, linkBox);
  result.hidden = true;

  const valid = (): Card | null => {
    const card = read();
    const bad = validateCard(card);
    for (const f of bad) {
      errors[f].textContent = card[f] ? `Legfeljebb ${LIMITS[f]} karakter lehet.` : 'Ezt még töltsd ki.';
      inputs[f].setAttribute('aria-invalid', 'true');
    }
    if (bad.length) inputs[bad[0]].focus();
    return bad.length ? null : card;
  };

  const copy = async () => {
    const card = valid();
    if (!card) return;
    const url = `${location.href.split('#')[0]}#${encodeCard(card)}`;
    linkBox.value = url;
    result.hidden = false;
    let note = 'A linket kimásoltam, már küldheted is.';
    try { await navigator.clipboard.writeText(url); } catch {
      note = 'Jelöld ki és másold ki ezt a linket:';
      linkBox.focus();
    }
    if (/^(localhost|127\.|\[::1\])/.test(location.hostname))
      note += ' Ez a link egyelőre csak ezen a gépen nyílik meg, mert a képeslap még nincs feltéve webtárhelyre.';
    status.textContent = note;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); void copy(); });

  const submit = el('button', { class: 'btn primary', text: 'Link másolása', type: 'submit' });
  form.append(
    el('p', { class: 'hint', text: 'Az üzenet a linkben utazik, ezért bárki elolvashatja, aki megkapja a linket.' }),
    el('div', { class: 'actions' }, submit, button('Előnézet', () => {
      const card = valid();
      if (card) location.hash = encodeCard(card);
    })),
    result,
  );

  const main = el('main', { class: 'editor' },
    el('h1', { text: 'Küldj tűzijátékot Budapestről' }),
    el('p', { class: 'lead', text: 'Írd meg az üzeneted. Akinek elküldöd, öt percig tűzijátékozik a Duna fölött, a végén pedig ezt olvassa az égen.' }));
  if (invalidLink)
    main.append(el('p', { class: 'warning', text: 'Ez a képeslaplink hiányos vagy sérült. Kérd el újra a feladótól, vagy készíts itt egy sajátot.' }));
  main.append(form);
  root.replaceChildren(main);
}
