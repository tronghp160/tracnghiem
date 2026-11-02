import type { ListLabelKind, RunFormat } from '../types';
import { readRPr, toRunFormat, type RPr } from './styles';
import { attr, children, first, parseXml } from './xml';

interface LvlDef {
  ilvl: number;
  start: number;
  numFmt: string;
  lvlText: string;
  rPr: RPr;
  pStyle?: string;
  isLgl: boolean;
}

interface AbstractNum {
  id: string;
  lvls: Map<number, LvlDef>;
}

interface NumDef {
  numId: string;
  abstractNumId: string;
  startOverrides: Map<number, number>;
  lvlOverrides: Map<number, LvlDef>;
}

export interface NumberingLabel {
  text: string;
  fmt: RunFormat;
  kind: ListLabelKind;
}

function readLvl(lvl: Element): LvlDef {
  const ilvl = Number(attr(lvl, 'ilvl') ?? 0);
  return {
    ilvl,
    start: Number(attr(first(lvl, 'start'), 'val') ?? 1),
    numFmt: attr(first(lvl, 'numFmt'), 'val') ?? 'decimal',
    lvlText: attr(first(lvl, 'lvlText'), 'val') ?? '',
    rPr: readRPr(first(lvl, 'rPr')),
    pStyle: attr(first(lvl, 'pStyle'), 'val'),
    isLgl: first(lvl, 'isLgl') !== null,
  };
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function toLetters(n: number, upper: boolean): string {
  // 1→A … 26→Z, 27→AA (Word repeats the letter)
  if (n < 1) return String(n);
  const idx = (n - 1) % 26;
  const times = Math.floor((n - 1) / 26) + 1;
  const ch = LETTERS[idx].repeat(times);
  return upper ? ch : ch.toLowerCase();
}

export function toRoman(n: number, upper: boolean): string {
  if (n < 1 || n > 3999) return String(n);
  const table: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rest = n;
  let out = '';
  for (const [v, s] of table) {
    while (rest >= v) {
      out += s;
      rest -= v;
    }
  }
  return upper ? out : out.toLowerCase();
}

function kindOf(numFmt: string): ListLabelKind {
  switch (numFmt) {
    case 'decimal':
    case 'decimalZero':
      return 'decimal';
    case 'upperLetter':
      return 'upperLetter';
    case 'lowerLetter':
      return 'lowerLetter';
    case 'upperRoman':
    case 'lowerRoman':
      return 'roman';
    case 'bullet':
      return 'bullet';
    default:
      return 'other';
  }
}

export function formatNumber(value: number, numFmt: string): string {
  switch (numFmt) {
    case 'upperLetter':
      return toLetters(value, true);
    case 'lowerLetter':
      return toLetters(value, false);
    case 'upperRoman':
      return toRoman(value, true);
    case 'lowerRoman':
      return toRoman(value, false);
    case 'decimalZero':
      return value < 10 ? `0${value}` : String(value);
    case 'none':
      return '';
    default:
      return String(value);
  }
}

/**
 * Computes the visible list label ("Câu 3.", "B)") for numbered paragraphs, following
 * Word's counting rules. Call `next()` for every numbered paragraph in document order.
 */
export class NumberingEngine {
  private abstracts = new Map<string, AbstractNum>();
  private nums = new Map<string, NumDef>();
  /** counters per list instance: index = ilvl, undefined = level not started */
  private counters = new Map<string, (number | undefined)[]>();

  constructor(numberingXml: string | null) {
    if (!numberingXml) return;
    const root = parseXml(numberingXml).documentElement;
    if (!root) return;

    for (const an of children(root, 'abstractNum')) {
      const id = attr(an, 'abstractNumId');
      if (id === undefined) continue;
      const lvls = new Map<number, LvlDef>();
      for (const l of children(an, 'lvl')) {
        const def = readLvl(l);
        lvls.set(def.ilvl, def);
      }
      this.abstracts.set(id, { id, lvls });
    }

    for (const n of children(root, 'num')) {
      const numId = attr(n, 'numId');
      const abstractNumId = attr(first(n, 'abstractNumId'), 'val');
      if (numId === undefined || abstractNumId === undefined) continue;
      const startOverrides = new Map<number, number>();
      const lvlOverrides = new Map<number, LvlDef>();
      for (const o of children(n, 'lvlOverride')) {
        const ilvl = Number(attr(o, 'ilvl') ?? 0);
        const so = first(o, 'startOverride');
        if (so) startOverrides.set(ilvl, Number(attr(so, 'val') ?? 1));
        const lvl = first(o, 'lvl');
        if (lvl) lvlOverrides.set(ilvl, readLvl(lvl));
      }
      this.nums.set(numId, { numId, abstractNumId, startOverrides, lvlOverrides });
    }
  }

  hasNum(numId: string): boolean {
    return this.nums.has(numId);
  }

  /** Finds the level whose w:pStyle matches (used when numbering comes from a paragraph style). */
  levelForStyle(numId: string, styleId: string): number | undefined {
    const num = this.nums.get(numId);
    const abs = num ? this.abstracts.get(num.abstractNumId) : undefined;
    if (!abs) return undefined;
    for (const [ilvl, def] of abs.lvls) if (def.pStyle === styleId) return ilvl;
    return undefined;
  }

  private levelDef(num: NumDef, abs: AbstractNum, ilvl: number): LvlDef | undefined {
    return num.lvlOverrides.get(ilvl) ?? abs.lvls.get(ilvl);
  }

  /** Advances the counter for (numId, ilvl) and returns the label; null when numbering is off. */
  next(numId: string, ilvl: number): NumberingLabel | null {
    if (numId === '0') return null;
    const num = this.nums.get(numId);
    const abs = num ? this.abstracts.get(num.abstractNumId) : undefined;
    if (!num || !abs) return null;
    const def = this.levelDef(num, abs, ilvl);
    if (!def) return null;

    // Word continues one sequence per abstractNum; a startOverride makes the w:num its own sequence.
    const key = num.startOverrides.size > 0 ? `num:${num.numId}` : `abs:${abs.id}`;
    let counters = this.counters.get(key);
    if (!counters) {
      counters = new Array<number | undefined>(9).fill(undefined);
      this.counters.set(key, counters);
    }

    const startFor = (lvl: number) => {
      const o = num.startOverrides.get(lvl);
      if (o !== undefined) return o;
      return this.levelDef(num, abs, lvl)?.start ?? 1;
    };

    const prev = counters[ilvl];
    counters[ilvl] = prev === undefined ? startFor(ilvl) : prev + 1;
    for (let l = ilvl + 1; l < counters.length; l++) counters[l] = undefined;

    if (def.numFmt === 'bullet') {
      return { text: def.lvlText, fmt: toRunFormat(def.rPr), kind: 'bullet' };
    }

    const text = def.lvlText.replace(/%([1-9])/g, (_m, d: string) => {
      const lvl = Number(d) - 1;
      const value = counters[lvl] ?? startFor(lvl);
      const lvlDef = this.levelDef(num, abs, lvl);
      // w:isLgl forces Arabic numerals for the levels it embeds from higher levels.
      const fmt = def.isLgl && lvl !== ilvl ? 'decimal' : (lvlDef?.numFmt ?? 'decimal');
      return formatNumber(value, fmt);
    });

    return { text, fmt: toRunFormat(def.rPr), kind: kindOf(def.numFmt) };
  }
}
