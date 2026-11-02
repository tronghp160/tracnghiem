import { normalizeText } from '../normalize';
import type { Line, ListLabel, RunFormat, Segment, TableCoord } from '../types';
import { NumberingEngine } from './numbering';
import { mergeRPr, readRPr, StyleResolver, toRunFormat } from './styles';
import { attr, children, first, localName, parseXml, type XEl } from './xml';

/** Wingdings code points commonly used for tick marks → text equivalents. */
const SYMBOL_MAP: Record<string, string> = {
  F0FC: '✓',
  F0FE: '✓',
  F0FB: '✗',
  F0FD: '✗',
};

function sameFmt(a: RunFormat, b: RunFormat): boolean {
  return (
    a.highlight === b.highlight &&
    a.shading === b.shading &&
    a.color === b.color &&
    !!a.bold === !!b.bold &&
    !!a.underline === !!b.underline &&
    !!a.italic === !!b.italic
  );
}

function pushSegment(segs: Segment[], text: string, fmt: RunFormat) {
  if (text === '') return;
  const last = segs[segs.length - 1];
  if (last && sameFmt(last.fmt, fmt)) last.text += text;
  else segs.push({ text, fmt: { ...fmt } });
}

/** Trims whitespace at both ends of a segment list (tabs and spaces) without losing formats. */
export function trimSegments(segs: Segment[]): Segment[] {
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

/** Splits a segment list at '\n' characters (soft breaks) into several segment lists. */
function splitAtNewlines(segs: Segment[]): Segment[][] {
  const parts: Segment[][] = [[]];
  for (const s of segs) {
    const pieces = s.text.split('\n');
    pieces.forEach((p, i) => {
      if (i > 0) parts.push([]);
      pushSegment(parts[parts.length - 1], p, s.fmt);
    });
  }
  return parts;
}

interface Ctx {
  styles: StyleResolver;
  numbering: NumberingEngine;
  lines: Line[];
  tableCounter: { n: number };
  pendingBlank: boolean;
}

function fillOf(shd: XEl | null): string | undefined {
  if (!shd) return undefined;
  const fill = attr(shd, 'fill');
  const val = attr(shd, 'val');
  if (!fill || fill.toLowerCase() === 'auto' || fill.toUpperCase() === 'FFFFFF' || val === 'nil') {
    return undefined;
  }
  return fill.toUpperCase();
}

/** Appends the text content of one w:r (or inline wrapper) to the segment list. */
function readRun(run: XEl, base: ReturnType<StyleResolver['paragraphBase']>, ctx: Ctx, segs: Segment[]) {
  const rPr = first(run, 'rPr');
  const rStyle = attr(first(rPr, 'rStyle'), 'val');
  const fmt = ctx.styles.runFormat(base, rStyle, readRPr(rPr));
  for (const child of children(run)) {
    switch (localName(child)) {
      case 't':
        pushSegment(segs, child.textContent ?? '', fmt);
        break;
      case 'tab':
        pushSegment(segs, '\t', fmt);
        break;
      case 'br': {
        const type = attr(child, 'type');
        if (!type || type === 'textWrapping') pushSegment(segs, '\n', fmt);
        break;
      }
      case 'cr':
        pushSegment(segs, '\n', fmt);
        break;
      case 'noBreakHyphen':
        pushSegment(segs, '-', fmt);
        break;
      case 'sym': {
        const code = (attr(child, 'char') ?? '').toUpperCase();
        const mapped = SYMBOL_MAP[code];
        if (mapped) pushSegment(segs, mapped, fmt);
        break;
      }
      default:
        // instrText, drawing, pict, footnoteReference, … are ignored
        break;
    }
  }
}

function readInline(
  parent: XEl,
  base: ReturnType<StyleResolver['paragraphBase']>,
  ctx: Ctx,
  segs: Segment[],
) {
  for (const child of children(parent)) {
    switch (localName(child)) {
      case 'r':
        readRun(child, base, ctx, segs);
        break;
      case 'hyperlink':
      case 'ins':
      case 'smartTag':
      case 'fldSimple':
      case 'customXml':
      case 'dir':
      case 'bdo':
        readInline(child, base, ctx, segs);
        break;
      case 'sdt':
        readInline(first(child, 'sdtContent') ?? child, base, ctx, segs);
        break;
      default:
        // del, bookmarkStart, proofErr, … are skipped
        break;
    }
  }
}

function handleParagraph(p: XEl, ctx: Ctx, cell?: { coord: TableCoord; shading?: string }) {
  const pPr = first(p, 'pPr');
  const styleId = attr(first(pPr, 'pStyle'), 'val');
  const base = ctx.styles.paragraphBase(styleId);

  const raw: Segment[] = [];
  readInline(p, base, ctx, raw);
  const segments = raw.map((s) => ({ text: normalizeText(s.text), fmt: s.fmt }));

  // --- list label (auto numbering) -----------------------------------------------------
  let label: ListLabel | undefined;
  let numPr = first(pPr, 'numPr');
  let numId = attr(first(numPr, 'numId'), 'val');
  let ilvlRaw = attr(first(numPr, 'ilvl'), 'val');
  if (!numPr || numId === undefined) {
    const fromStyle = ctx.styles.styleNumPr(styleId);
    if (fromStyle?.numId !== undefined) {
      numId = fromStyle.numId;
      ilvlRaw = ilvlRaw ?? (fromStyle.ilvl !== undefined ? String(fromStyle.ilvl) : undefined);
      numPr = pPr; // mark as present
    }
  }
  if (numPr && numId !== undefined && numId !== '0') {
    let ilvl = ilvlRaw !== undefined ? Number(ilvlRaw) : undefined;
    if (ilvl === undefined) ilvl = (styleId ? ctx.numbering.levelForStyle(numId, styleId) : undefined) ?? 0;
    const lab = ctx.numbering.next(numId, ilvl);
    if (lab && lab.kind !== 'bullet') {
      // The paragraph mark formatting also colours the label (people often highlight the whole paragraph).
      const markFmt = toRunFormat(mergeRPr(base, readRPr(first(pPr, 'rPr'))));
      label = {
        text: normalizeText(lab.text),
        fmt: { ...markFmt, ...lab.fmt },
        kind: lab.kind,
      };
    }
  }

  const trimmed = trimSegments(segments);
  const parts = splitAtNewlines(trimmed).map((s) => trimSegments(s));
  const hasText = parts.some((s) => s.length > 0);

  if (!hasText && !label) {
    ctx.pendingBlank = true;
    return;
  }

  const paraShading = fillOf(first(pPr, 'shd'));
  const outlineRaw = attr(first(pPr, 'outlineLvl'), 'val');
  const outlineLevel =
    outlineRaw !== undefined && Number(outlineRaw) < 9
      ? Number(outlineRaw)
      : ctx.styles.outlineLevel(styleId);
  const styleName = ctx.styles.styleName(styleId);

  parts.forEach((segs, i) => {
    if (segs.length === 0 && !(i === 0 && label)) {
      ctx.pendingBlank = true;
      return;
    }
    const text = segs.map((s) => s.text).join('');
    const line: Line = {
      index: ctx.lines.length,
      segments: segs,
      text,
    };
    if (i === 0 && label) line.listLabel = label;
    if (paraShading) line.paraShading = paraShading;
    if (cell?.shading) line.cellShading = cell.shading;
    if (cell) line.inTable = cell.coord;
    if (styleName) line.styleName = styleName;
    if (outlineLevel !== undefined) line.outlineLevel = outlineLevel;
    if (ctx.pendingBlank) {
      line.blankBefore = true;
      ctx.pendingBlank = false;
    }
    ctx.lines.push(line);
  });
}

function handleTable(tbl: XEl, ctx: Ctx) {
  const tableIndex = ctx.tableCounter.n++;
  children(tbl, 'tr').forEach((tr, row) => {
    let col = 0;
    for (const tc of children(tr, 'tc')) {
      const shading = fillOf(first(first(tc, 'tcPr'), 'shd'));
      const coord: TableCoord = { tableIndex, row, col };
      for (const child of children(tc)) {
        const name = localName(child);
        if (name === 'p') handleParagraph(child, ctx, { coord, shading });
        else if (name === 'tbl') handleTable(child, ctx);
        else if (name === 'sdt') walkBlocks(first(child, 'sdtContent') ?? child, ctx, { coord, shading });
      }
      col++;
    }
  });
  ctx.pendingBlank = true; // a table is a natural boundary
}

function walkBlocks(container: XEl, ctx: Ctx, cell?: { coord: TableCoord; shading?: string }) {
  for (const child of children(container)) {
    switch (localName(child)) {
      case 'p':
        handleParagraph(child, ctx, cell);
        break;
      case 'tbl':
        handleTable(child, ctx);
        break;
      case 'sdt':
        walkBlocks(first(child, 'sdtContent') ?? child, ctx, cell);
        break;
      case 'customXml':
      case 'ins':
        walkBlocks(child, ctx, cell);
        break;
      default:
        break;
    }
  }
}

/** Walks word/document.xml in reading order and returns the non-empty paragraphs as Lines. */
export function extractLines(
  documentXml: string,
  styles: StyleResolver,
  numbering: NumberingEngine,
): Line[] {
  const doc = parseXml(documentXml);
  const body = doc.documentElement ? first(doc.documentElement, 'body') : null;
  const ctx: Ctx = { styles, numbering, lines: [], tableCounter: { n: 0 }, pendingBlank: false };
  if (body) walkBlocks(body, ctx);
  return ctx.lines;
}
