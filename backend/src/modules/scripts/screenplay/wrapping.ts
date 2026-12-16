export type WrappedLine = { text: string; start: number; end: number };

/** Text offsets always point into the original block, including whitespace at wrap boundaries. */
export function wrapSource(text: string, width: number): WrappedLine[] {
  if (width <= 0) return [{ text, start: 0, end: text.length }];
  const out: WrappedLine[] = [];
  let offset = 0;
  for (const paragraph of text.split("\n")) {
    const tokens = [...paragraph.matchAll(/\S+/g)];
    let current = "";
    let start = offset;
    let end = offset;
    if (!tokens.length)
      out.push({ text: "", start: offset, end: offset + paragraph.length });
    for (const token of tokens) {
      let word = token[0];
      let at = offset + token.index!;
      while (word.length > width) {
        if (current) {
          out.push({ text: current, start, end: at });
          current = "";
        }
        out.push({ text: word.slice(0, width), start: at, end: at + width });
        word = word.slice(width);
        at += width;
        start = at;
      }
      if (!current) {
        current = word;
        start = at;
        end = at + word.length;
      } else if (current.length + 1 + word.length <= width) {
        current += " " + word;
        end = at + word.length;
      } else {
        out.push({ text: current, start, end: at });
        current = word;
        start = at;
        end = at + word.length;
      }
    }
    if (tokens.length)
      out.push({ text: current, start, end: offset + paragraph.length });
    offset += paragraph.length + 1;
  }
  // Include skipped whitespace in a contiguous set of source ranges. This makes editing a
  // continuation on another page lossless even when a writer uses repeated spaces or newlines.
  return out.map((line, i) => ({
    ...line,
    start: i === 0 ? 0 : line.start,
    end: out[i + 1]?.start ?? text.length,
  }));
}

export const wrapText = (text: string, width: number): string[] =>
  wrapSource(text, width).map((l) => l.text);
export const wrapLines = (text: string, width: number): number =>
  wrapSource(text, width).length;
