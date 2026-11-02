// Pure geometry + layout helpers for PDF extraction (no pdf.js dependency → unit-testable).
import type { Line, RunFormat, Segment } from '../types';

export type Mat = [number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

/** a × b in PDF convention (apply `a` first, then `b`). */
export function multiply(a: Mat, b: Mat): Mat {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ];
}

export function applyMat(m: Mat, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

export interface PdfGlyph {
  ch: string;
  x0: number;
  x1: number;
  /** baseline (page space, y grows upwards) */
  y: number;
  size: number;
  bold: boolean;
  italic: boolean;
  /** upper-case RRGGBB without '#', undefined for black */
  color?: string;
}

export interface PdfBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
}

export interface PdfHLine {
  x0: number;
  x1: number;
  y: number;
}

export interface PageContent {
  width: number;
  height: number;
  glyphs: PdfGlyph[];
  boxes: PdfBox[];
  hlines: PdfHLine[];
}

export function hexOf(color: string | undefined): string | undefined {
  if (!color) return undefined;
  const m = /^#?([0-9a-f]{6})$/i.exec(color);
  return m ? m[1].toUpperCase() : undefined;
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

export function isNearWhite(hex: string): boolean {
  return rgb(hex).every((c) => c >= 0xf4);
}

export function isNearBlack(hex: string): boolean {
  return rgb(hex).every((c) => c <= 0x30);
}

/** A background box worth reporting as "shading": coloured, not white / black, not page-sized. */
export function isShadingBox(b: PdfBox, page: { width: number; height: number }): boolean {
  if (isNearWhite(b.color) || isNearBlack(b.color)) return false;
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  if (w < 2 || h < 2) return false;
  return !(w > page.width * 0.97 && h > page.height * 0.97);
}

// ---------------------------------------------------------------------------------------
// glyph → formatted run decisions
// ---------------------------------------------------------------------------------------

function sameColour(a?: string, b?: string) {
  return (a ?? '') === (b ?? '');
}

export type GlyphFormat = RunFormat;

/** Decides shading / underline of one glyph from the boxes and lines drawn around it. */
export function formatOf(g: PdfGlyph, boxes: PdfBox[], hlines: PdfHLine[]): GlyphFormat {
  const fmt: GlyphFormat = {};
  if (g.color) fmt.color = g.color;
  if (g.bold) fmt.bold = true;
  if (g.italic) fmt.italic = true;

  const cx = (g.x0 + g.x1) / 2;
  const cy = g.y + g.size * 0.3;
  // topmost (last drawn) box behind the glyph, ignoring boxes much taller than the text (table cells, page art)
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i];
    if (cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1 && b.y1 - b.y0 <= g.size * 3) {
      fmt.shading = b.color;
      break;
    }
  }
  for (const l of hlines) {
    if (cx >= l.x0 && cx <= l.x1 && l.y <= g.y + g.size * 0.02 && l.y >= g.y - g.size * 0.28) {
      fmt.underline = true;
      break;
    }
  }
  return fmt;
}

function sameFmt(a: RunFormat, b: RunFormat): boolean {
  return (
    sameColour(a.color, b.color) &&
    sameColour(a.shading, b.shading) &&
    !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    !!a.underline === !!b.underline
  );
}

function pushSeg(segs: Segment[], text: string, fmt: RunFormat) {
  if (text === '') return;
  const last = segs[segs.length - 1];
  if (last && sameFmt(last.fmt, fmt)) last.text += text;
  else segs.push({ text, fmt: { ...fmt } });
}

// ---------------------------------------------------------------------------------------
// glyphs → lines
// ---------------------------------------------------------------------------------------

export interface DraftLine {
  segments: Segment[];
  text: string;
  /** baseline of the line (page space) */
  y: number;
  size: number;
  bold: boolean;
  page: number;
  pageHeight: number;
}

/** Groups glyphs of one page into visual lines, top to bottom, left to right. */
export function glyphsToLines(page: PageContent, pageNo: number): DraftLine[] {
  const shown = page.glyphs.filter((g) => g.ch !== '' && g.size > 0);
  shown.sort((a, b) => b.y - a.y || a.x0 - b.x0);

  const groups: PdfGlyph[][] = [];
  let ref: { y: number; size: number } | null = null;
  for (const g of shown) {
    if (ref && Math.abs(g.y - ref.y) <= 0.45 * ref.size) {
      groups[groups.length - 1].push(g);
      if (g.size > ref.size) ref = { y: ref.y, size: g.size };
    } else {
      groups.push([g]);
      ref = { y: g.y, size: g.size };
    }
  }

  const lines: DraftLine[] = [];
  for (const group of groups) {
    group.sort((a, b) => a.x0 - b.x0);
    const size = Math.max(...group.map((g) => g.size));
    const segments: Segment[] = [];
    let prev: PdfGlyph | null = null;
    let prevFmt: RunFormat | null = null;
    let lastVisible: PdfGlyph | null = null;
    for (const g of group) {
      const fmt = formatOf(g, page.boxes, page.hlines);
      const visible = g.ch.trim() !== '';
      if (visible && prev && prevFmt && lastVisible) {
        const gapVisible = g.x0 - lastVisible.x1;
        // a separator only inherits shading / underline when both neighbours share it
        const sepFmt = sameFmt(prevFmt, fmt) ? fmt : {};
        if (gapVisible > size * 2) {
          // a wide gap is a tab (several options on one line), even when the text ends with a space glyph
          trimTrailingSpaces(segments);
          pushSeg(segments, '\t', sepFmt);
        } else if (prev.ch.trim() !== '' && g.x0 - prev.x1 > size * 0.12) {
          pushSeg(segments, ' ', sepFmt);
        }
      }
      pushSeg(segments, g.ch, fmt);
      prev = g;
      prevFmt = fmt;
      if (visible) lastVisible = g;
    }
    const trimmed = trimSegs(segments);
    const text = trimmed.map((s) => s.text).join('');
    if (text.trim() === '') continue;
    lines.push({
      segments: trimmed,
      text,
      y: group[0].y,
      size,
      bold: group.filter((g) => g.ch.trim() !== '').every((g) => g.bold),
      page: pageNo,
      pageHeight: page.height,
    });
  }
  return lines;
}

function trimTrailingSpaces(segs: Segment[]) {
  while (segs.length > 0) {
    const last = segs[segs.length - 1];
    const t = last.text.replace(/ +$/, '');
    if (t === '') segs.pop();
    else {
      last.text = t;
      break;
    }
  }
}

function trimSegs(segs: Segment[]): Segment[] {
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

// ---------------------------------------------------------------------------------------
// page furniture (page numbers, repeated headers / footers)
// ---------------------------------------------------------------------------------------

const PAGE_NUMBER = /^(?:trang|page|tr\.?)?\s*\d{1,4}(?:\s*(?:\/|of|trên)\s*\d{1,4})?$/i;

function furnitureKey(text: string): string {
  return text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
}

/** Drops page numbers and headers / footers that repeat on most pages. */
export function removePageFurniture(pages: DraftLine[][]): DraftLine[][] {
  const margin = 0.09;
  const inMargin = (l: DraftLine) => l.y > l.pageHeight * (1 - margin) || l.y < l.pageHeight * margin;

  const seen = new Map<string, Set<number>>();
  for (const [i, lines] of pages.entries()) {
    for (const l of lines) {
      if (!inMargin(l)) continue;
      const key = furnitureKey(l.text);
      let set = seen.get(key);
      if (!set) seen.set(key, (set = new Set()));
      set.add(i);
    }
  }
  const minPages = Math.max(2, Math.ceil(pages.length * 0.6));
  return pages.map((lines) =>
    lines.filter((l) => {
      if (!inMargin(l)) return true;
      if (PAGE_NUMBER.test(l.text.trim())) return false;
      const count = seen.get(furnitureKey(l.text))?.size ?? 0;
      return !(pages.length >= 2 && count >= minPages);
    }),
  );
}

// ---------------------------------------------------------------------------------------
// lines → Line[]
// ---------------------------------------------------------------------------------------

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Turns drafted lines of all pages into parser Lines (blank-line detection, heading hint). */
export function draftsToLines(pages: DraftLine[][]): Line[] {
  const all = pages.flat();
  const gaps: number[] = [];
  for (const lines of pages) {
    for (let i = 1; i < lines.length; i++) {
      const gap = lines[i - 1].y - lines[i].y;
      if (gap > 0 && gap < lines[i].size * 3) gaps.push(gap);
    }
  }
  const medianGap = median(gaps);
  const bodySize = median(all.map((l) => l.size));

  const out: Line[] = [];
  for (const lines of pages) {
    lines.forEach((l, i) => {
      const line: Line = { index: out.length, text: l.text, segments: l.segments };
      if (i > 0) {
        const gap = lines[i - 1].y - l.y;
        if (medianGap > 0 && gap > medianGap * 1.8 && gap > l.size * 1.9) line.blankBefore = true;
      }
      if (bodySize > 0 && l.size >= bodySize * 1.2 && l.text.length <= 160) line.outlineLevel = 0;
      out.push(line);
    });
  }
  return out;
}
