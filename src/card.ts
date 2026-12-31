export interface Card { to: string; message: string; from: string }

/** Maximum lengths in Unicode code points. */
export const LIMITS: Record<keyof Card, number> = { to: 40, message: 200, from: 40 };
const FIELDS = ['to', 'message', 'from'] as const;

export const textLength = (s: string) => Array.from(s).length;

export function validateCard(card: Card): (keyof Card)[] {
  return FIELDS.filter((f) => !card[f].trim() || textLength(card[f]) > LIMITS[f]);
}

export function encodeCard(card: Card): string {
  const bytes = new TextEncoder().encode(JSON.stringify(FIELDS.map((f) => card[f])));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Where recipients open cards; the editor itself only runs locally. */
const PUBLIC_URL = 'https://seniorroland.github.io/newyear2026/';

export const cardUrl = (card: Card) => `${PUBLIC_URL}#${encodeCard(card)}`;

export type Decoded = { kind: 'empty' } | { kind: 'invalid' } | { kind: 'ok'; card: Card };

export function decodeCard(hash: string): Decoded {
  try {
    const code = decodeURIComponent(hash.replace(/^#/, '')).trim();
    if (!code) return { kind: 'empty' };
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const v: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(v) || v.length !== 3 || v.some((x) => typeof x !== 'string')) return { kind: 'invalid' };
    const card: Card = { to: v[0], message: v[1], from: v[2] };
    return validateCard(card).length ? { kind: 'invalid' } : { kind: 'ok', card };
  } catch {
    return { kind: 'invalid' };
  }
}
