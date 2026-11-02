import type { Line, Segment } from './types';

/** A line as the structure parser sees it: list label (if any) merged in front of the text. */
export interface Combined {
  text: string;
  segments: Segment[];
}

export function segmentsText(segs: Segment[]): string {
  let s = '';
  for (const seg of segs) s += seg.text;
  return s;
}

export function combine(line: Line): Combined {
  const label = line.listLabel;
  if (!label || label.kind === 'bullet') {
    return { text: line.text, segments: line.segments };
  }
  const segments: Segment[] = [{ text: label.text, fmt: label.fmt }];
  if (line.segments.length > 0) {
    segments.push({ text: ' ', fmt: {} }, ...line.segments);
  }
  return { text: segmentsText(segments), segments };
}

/** Returns the part of a segment list between [start, end) (character offsets), keeping formats. */
export function sliceSegments(segs: Segment[], start: number, end: number = Infinity): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  for (const s of segs) {
    const segStart = pos;
    const segEnd = pos + s.text.length;
    pos = segEnd;
    if (segEnd <= start) continue;
    if (segStart >= end) break;
    const from = Math.max(0, start - segStart);
    const to = Math.min(s.text.length, end - segStart);
    if (to > from) out.push({ text: s.text.slice(from, to), fmt: s.fmt });
  }
  return out;
}

/** Trims spaces/tabs at both ends. */
export function trimSegs(segs: Segment[]): Segment[] {
  const out = segs.map((s) => ({ text: s.text, fmt: s.fmt }));
  while (out.length > 0) {
    const t = out[0].text.replace(/^[ \t]+/, '');
    if (t === '') out.shift();
    else {
      out[0] = { text: t, fmt: out[0].fmt };
      break;
    }
  }
  while (out.length > 0) {
    const i = out.length - 1;
    const t = out[i].text.replace(/[ \t]+$/, '');
    if (t === '') out.pop();
    else {
      out[i] = { text: t, fmt: out[i].fmt };
      break;
    }
  }
  return out;
}

export function concatSegs(parts: Segment[][], separator = '\n'): Segment[] {
  const out: Segment[] = [];
  parts.forEach((p, i) => {
    if (i > 0 && separator) out.push({ text: separator, fmt: {} });
    out.push(...p);
  });
  return out;
}

/** Non-space character count helper used for ratios. */
export function nonSpaceChars(text: string): number {
  let n = 0;
  for (const ch of text) if (!/\s/.test(ch)) n++;
  return n;
}
