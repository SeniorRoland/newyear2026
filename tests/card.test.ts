import { describe, expect, it } from 'vitest';
import { cardUrl, decodeCard, encodeCard, validateCard, type Card } from '../src/card';

const card: Card = { to: 'Örsi Őze', message: 'Boldog új évet! 🎆\nÖlel: a család', from: 'Zoli 👨‍👩‍👧' };
const raw = (v: unknown) => btoa(JSON.stringify(v)).replace(/=+$/, '');

describe('card link', () => {
  it('round-trips accents, emoji and line breaks', () => {
    expect(decodeCard('#' + encodeCard(card))).toEqual({ kind: 'ok', card });
  });
  it('uses only URL-safe characters', () => {
    expect(encodeCard(card)).toMatch(/^[A-Za-z0-9_-]+$/);
  });
  it('points to the public site, wherever the editor runs', () => {
    const url = new URL(cardUrl(card));
    expect(url.origin + url.pathname).toBe('https://seniorroland.github.io/newyear2026/');
    expect(decodeCard(url.hash)).toEqual({ kind: 'ok', card });
  });
  it('still opens links sent with v1.0.0', () => {
    expect(decodeCard('#WyJBbm5hIiwiQm9sZG9nIMO6aiDDqXZldCEgTGVneWVuIDIwMjcgdGVsZSBuZXZldMOpc3NlbCwgdXRhesOhc3NhbCDDqXMgc29rIGvDtnrDtnMgdmFjc29yw6F2YWwuIPCfjoYiLCJQZXRpIl0').kind).toBe('ok');
  });
  it('treats a missing hash as empty', () => {
    expect(decodeCard('')).toEqual({ kind: 'empty' });
    expect(decodeCard('#')).toEqual({ kind: 'empty' });
  });
  it('opens links altered by chat apps', () => {
    const code = encodeCard({ to: 'a', message: '???>>>~~~ÿÿÿ', from: 'b' });
    const escaped = code.replace(/-/g, '%2D').replace(/_/g, '%5F');
    expect(decodeCard('#' + escaped + '%20').kind).toBe('ok');
    expect(decodeCard('#' + code + ' ').kind).toBe('ok');
  });
  it('rejects damaged or malformed cards', () => {
    expect(decodeCard('#' + encodeCard(card).slice(0, 20)).kind).toBe('invalid');
    expect(decodeCard('#%E0%A4%A').kind).toBe('invalid');
    for (const v of [null, [], ['a', 'b'], ['a', 1, 'c'], ['a', 'x'.repeat(201), 'c'], ['', 'b', 'c']])
      expect(decodeCard('#' + raw(v)).kind).toBe('invalid');
  });
});

describe('validateCard', () => {
  it('counts emoji as one character', () => {
    expect(validateCard({ to: 'a', message: '🎆'.repeat(200), from: 'b' })).toEqual([]);
    expect(validateCard({ to: 'a', message: '🎆'.repeat(201), from: 'b' })).toEqual(['message']);
  });
  it('reports blank and too long names', () => {
    expect(validateCard({ to: '   ', message: '\n', from: 'x'.repeat(41) })).toEqual(['to', 'message', 'from']);
  });
});
