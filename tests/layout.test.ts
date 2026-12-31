import { describe, expect, it } from 'vitest';
import { fitText, wrapText } from '../src/layout';

/** Every character is half as wide as the font is high. */
const measure = (s: string, size = 2) => Array.from(s).length * size * 0.5;

describe('wrapText', () => {
  it('breaks at spaces and keeps the sender\'s own line breaks', () => {
    expect(wrapText('Boldog új évet\nmindenkinek!', measure, 10)).toEqual(['Boldog új', 'évet', 'mindenkine', 'k!']);
  });
  it('breaks words longer than a line without splitting emoji', () => {
    expect(wrapText('🎆🎆🎆🎆🎆', measure, 2)).toEqual(['🎆🎆', '🎆🎆', '🎆']);
  });
});

describe('fitText', () => {
  it('uses the largest size that fits', () => {
    const { size, lines } = fitText('Boldog új évet!', measure, 600, 300);
    expect(size).toBe(72);
    expect(lines).toEqual(['Boldog új évet!']);
  });
  it('shrinks the text rather than breaking a word', () => {
    expect(fitText('Boldogságot mindenkinek!', measure, 345, 400).lines).toEqual(['Boldogságot', 'mindenkinek!']);
  });
  it('fits the longest message on a phone at a readable size', () => {
    const { size, lines } = fitText('Boldog évet '.repeat(17).slice(0, 200), measure, 345, 340);
    expect(size).toBeGreaterThanOrEqual(18);
    for (const l of lines) expect(measure(l, size)).toBeLessThanOrEqual(345);
  });
  it('gives up line breaks when there are far too many', () => {
    const { lines } = fitText('a\n'.repeat(100).trim(), measure, 345, 340);
    expect(lines.length).toBeLessThan(20);
    expect(lines.join(' ').split(' ')).toHaveLength(100);
  });
});
