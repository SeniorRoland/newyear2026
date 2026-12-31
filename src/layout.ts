type Measure = (text: string, size: number) => number;

/** Splits text into lines no wider than `width`, keeping its own line breaks. */
export function wrapText(text: string, measure: (text: string) => number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.trim().split(/\r?\n/)) {
    let line = '';
    for (let word of paragraph.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined) <= width) { line = joined; continue; }
      if (line) lines.push(line);
      while (measure(word) > width) { // a word longer than the whole line
        const chars = Array.from(word);
        let n = chars.length - 1;
        while (n > 1 && measure(chars.slice(0, n).join('')) > width) n--;
        if (n < 1) break;
        lines.push(chars.slice(0, n).join(''));
        word = chars.slice(n).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

export const LINE_HEIGHT = 1.3;
const LARGEST = 72, SMALLEST = 14;
/** Down to this size words are kept whole. */
const KEEP_WORDS = 24;

/** Largest font size at which the text fits the box. */
export function fitText(text: string, measure: Measure, width: number, height: number): { size: number; lines: string[] } {
  const longest = (size: number) => Math.max(...text.split(/\s+/).map((word) => measure(word, size)));
  for (const source of [text, text.replace(/\s+/g, ' ')])
    for (let size = LARGEST; size >= SMALLEST; size--) {
      if (size > KEEP_WORDS && longest(size) > width) continue;
      const lines = wrapText(source, (s) => measure(s, size), width);
      if (lines.length * size * LINE_HEIGHT <= height) return { size, lines };
    }
  return { size: SMALLEST, lines: wrapText(text.replace(/\s+/g, ' '), (s) => measure(s, SMALLEST), width) };
}
