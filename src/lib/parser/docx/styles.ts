import type { RunFormat } from '../types';
import { attr, children, first, parseXml, type XEl } from './xml';

/** Run properties during merging. `null` = explicitly switched off by a more specific level. */
export interface RPr {
  highlight?: string | null;
  shading?: string | null;
  color?: string | null;
  bold?: boolean;
  underline?: boolean;
  italic?: boolean;
}

const OFF_VALUES = new Set(['0', 'false', 'off']);

function isOn(el: XEl | null): boolean | undefined {
  if (!el) return undefined;
  const v = attr(el, 'val');
  if (v === undefined) return true;
  return !OFF_VALUES.has(v.toLowerCase());
}

/** Reads a w:rPr element into the subset of properties the parser cares about. */
export function readRPr(rPr: XEl | null | undefined): RPr {
  const out: RPr = {};
  if (!rPr) return out;

  const hl = first(rPr, 'highlight');
  if (hl) {
    const v = attr(hl, 'val');
    out.highlight = v && v.toLowerCase() !== 'none' ? v : null;
  }

  const shd = first(rPr, 'shd');
  if (shd) {
    const fill = attr(shd, 'fill');
    const val = attr(shd, 'val');
    if (fill && fill.toLowerCase() !== 'auto' && fill.toUpperCase() !== 'FFFFFF' && val !== 'nil') {
      out.shading = fill.toUpperCase();
    } else {
      out.shading = null;
    }
  }

  const color = first(rPr, 'color');
  if (color) {
    const v = attr(color, 'val');
    const theme = attr(color, 'themeColor');
    if (v && v.toLowerCase() !== 'auto') out.color = v.toUpperCase();
    else if (theme) out.color = 'theme:' + theme;
    else out.color = null;
  }

  const b = isOn(first(rPr, 'b'));
  const bCs = isOn(first(rPr, 'bCs'));
  if (b !== undefined) out.bold = b;
  else if (bCs !== undefined) out.bold = bCs;

  const u = first(rPr, 'u');
  if (u) {
    const v = attr(u, 'val');
    out.underline = v === undefined ? true : v.toLowerCase() !== 'none';
  }

  const i = isOn(first(rPr, 'i'));
  const iCs = isOn(first(rPr, 'iCs'));
  if (i !== undefined) out.italic = i;
  else if (iCs !== undefined) out.italic = iCs;

  return out;
}

/** Later (more specific) values win; explicit `null`/`false` also override. */
export function mergeRPr(base: RPr, over: RPr): RPr {
  const out: RPr = { ...base };
  (Object.keys(over) as (keyof RPr)[]).forEach((k) => {
    if (over[k] !== undefined) (out as Record<string, unknown>)[k] = over[k];
  });
  return out;
}

/** Drops "off" values and returns the compact format stored on segments. */
export function toRunFormat(r: RPr): RunFormat {
  const fmt: RunFormat = {};
  if (r.highlight) fmt.highlight = r.highlight;
  if (r.shading) fmt.shading = r.shading;
  if (r.color) fmt.color = r.color;
  if (r.bold) fmt.bold = true;
  if (r.underline) fmt.underline = true;
  if (r.italic) fmt.italic = true;
  return fmt;
}

export interface NumPrRef {
  numId?: string;
  ilvl?: number;
}

interface StyleDef {
  id: string;
  type: string;
  name: string;
  basedOn?: string;
  isDefault: boolean;
  rPr: RPr;
  outlineLvl?: number;
  numPr?: NumPrRef;
}

const MAX_DEPTH = 10;

function readNumPr(pPr: XEl | null): NumPrRef | undefined {
  const numPr = first(pPr, 'numPr');
  if (!numPr) return undefined;
  const numId = attr(first(numPr, 'numId'), 'val');
  const ilvlRaw = attr(first(numPr, 'ilvl'), 'val');
  return { numId, ilvl: ilvlRaw !== undefined ? Number(ilvlRaw) : undefined };
}

/** Resolves inherited run formatting through docDefaults → styles (basedOn) → direct formatting. */
export class StyleResolver {
  private styles = new Map<string, StyleDef>();
  private docDefaults: RPr = {};
  private defaultParagraphStyle: string | undefined;
  private runCache = new Map<string, RPr>();

  constructor(stylesXml: string | null) {
    if (!stylesXml) return;
    const doc = parseXml(stylesXml);
    const root = doc.documentElement;
    if (!root) return;

    const dd = first(first(first(root, 'docDefaults'), 'rPrDefault'), 'rPr');
    this.docDefaults = readRPr(dd);

    for (const s of children(root, 'style')) {
      const id = attr(s, 'styleId');
      if (!id) continue;
      const pPr = first(s, 'pPr');
      const outline = attr(first(pPr, 'outlineLvl'), 'val');
      const def: StyleDef = {
        id,
        type: attr(s, 'type') ?? 'paragraph',
        name: attr(first(s, 'name'), 'val') ?? id,
        basedOn: attr(first(s, 'basedOn'), 'val'),
        isDefault: attr(s, 'default') === '1' || attr(s, 'default') === 'true',
        rPr: readRPr(first(s, 'rPr')),
        outlineLvl: outline !== undefined ? Number(outline) : undefined,
        numPr: readNumPr(pPr),
      };
      this.styles.set(id, def);
      if (def.type === 'paragraph' && def.isDefault) this.defaultParagraphStyle = id;
    }
  }

  private chain(styleId: string | undefined): StyleDef[] {
    const out: StyleDef[] = [];
    const seen = new Set<string>();
    let cur = styleId ? this.styles.get(styleId) : undefined;
    for (let depth = 0; cur && depth < MAX_DEPTH && !seen.has(cur.id); depth++) {
      out.unshift(cur); // base style first
      seen.add(cur.id);
      cur = cur.basedOn ? this.styles.get(cur.basedOn) : undefined;
    }
    return out;
  }

  private styleRPr(styleId: string | undefined): RPr {
    if (!styleId) return {};
    const cached = this.runCache.get(styleId);
    if (cached) return cached;
    let merged: RPr = {};
    for (const def of this.chain(styleId)) merged = mergeRPr(merged, def.rPr);
    this.runCache.set(styleId, merged);
    return merged;
  }

  /** docDefaults + paragraph style chain (the base every run in the paragraph starts from). */
  paragraphBase(styleId: string | undefined): RPr {
    return mergeRPr(this.docDefaults, this.styleRPr(styleId ?? this.defaultParagraphStyle));
  }

  /** Full run format given the paragraph base, a character style and the run's direct rPr. */
  runFormat(base: RPr, rStyleId: string | undefined, direct: RPr): RunFormat {
    return toRunFormat(mergeRPr(mergeRPr(base, this.styleRPr(rStyleId)), direct));
  }

  styleName(styleId: string | undefined): string | undefined {
    return styleId ? this.styles.get(styleId)?.name : undefined;
  }

  /** Outline level (0 = Heading 1) from explicit w:outlineLvl or from the built-in heading names. */
  outlineLevel(styleId: string | undefined): number | undefined {
    for (const def of this.chain(styleId).reverse()) {
      if (def.outlineLvl !== undefined && def.outlineLvl < 9) return def.outlineLvl;
      const m = /^heading\s*(\d)$/i.exec(def.name);
      if (m) return Number(m[1]) - 1;
      if (/^title$/i.test(def.name)) return 0;
    }
    return undefined;
  }

  /** numPr defined on the paragraph style (searching up the basedOn chain). */
  styleNumPr(styleId: string | undefined): NumPrRef | undefined {
    for (const def of this.chain(styleId).reverse()) {
      if (def.numPr) return def.numPr;
    }
    return undefined;
  }
}
