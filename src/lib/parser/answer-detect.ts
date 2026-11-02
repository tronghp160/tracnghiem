// Answer detection: finds the option whose formatting stands out from the others.
import { nanoid } from 'nanoid';
import type { KeyLookup } from './answer-key';
import { featureReason, markingLabel } from './marking-labels';
import { collapseSpaces } from './normalize';
import { AFTER_LABEL_SYMBOL, NO_SHUFFLE, TRAILING_SYMBOL } from './patterns';
import type { RawChapter, RawOption, RawQuestion } from './raw';
import { nonSpaceChars, segmentsText, sliceSegments, trimSegs } from './segments';
import type {
  Confidence,
  FeatureRates,
  FeatureValues,
  Issue,
  Line,
  MarkFeature,
  MarkingHint,
  MarkingMethod,
  ParsedChapter,
  ParsedOption,
  ParsedQuestion,
  RunFormat,
  Segment,
  SourceBlock,
} from './types';

export const FEATURES: MarkFeature[] = [
  'highlight',
  'shading',
  'paraShading',
  'cellShading',
  'color',
  'symbol',
  'underline',
  'bold',
  'italic',
];

const WEIGHTS: Record<MarkFeature, number> = {
  highlight: 3,
  shading: 3,
  paraShading: 3,
  cellShading: 3,
  color: 3,
  symbol: 3,
  underline: 2,
  bold: 2,
  italic: 1,
};

const CARRY_THRESHOLD = 0.5;
const MAX_BASELINE_RATE = 0.45;

type RunFeature = 'highlight' | 'shading' | 'color' | 'bold' | 'underline' | 'italic';
const RUN_FEATURES: RunFeature[] = ['highlight', 'shading', 'color', 'bold', 'underline', 'italic'];

// ----------------------------------------------------------------------------------------
// Colours
// ----------------------------------------------------------------------------------------

/** The text colour used by most characters of the document (undefined = default/auto). */
export function dominantColor(lines: Line[]): string | undefined {
  const counts = new Map<string | undefined, number>();
  for (const l of lines) {
    for (const s of l.segments) {
      const n = nonSpaceChars(s.text);
      if (n === 0) continue;
      counts.set(s.fmt.color, (counts.get(s.fmt.color) ?? 0) + n);
    }
  }
  let best: string | undefined;
  let bestN = -1;
  for (const [color, n] of counts) {
    if (n > bestN) {
      best = color;
      bestN = n;
    }
  }
  return best;
}

function isDefaultColor(color: string | undefined, dominant: string | undefined): boolean {
  return (
    color === undefined ||
    color === dominant ||
    color === '000000' ||
    color === 'theme:text1' ||
    color === 'theme:dark1' ||
    color === 'theme:tx1'
  );
}

function carries(fmt: RunFormat, f: RunFeature, dominant: string | undefined): boolean {
  switch (f) {
    case 'highlight':
      return !!fmt.highlight;
    case 'shading':
      return !!fmt.shading;
    case 'color':
      return !isDefaultColor(fmt.color, dominant);
    case 'bold':
      return !!fmt.bold;
    case 'underline':
      return !!fmt.underline;
    case 'italic':
      return !!fmt.italic;
  }
}

// ----------------------------------------------------------------------------------------
// Options
// ----------------------------------------------------------------------------------------

interface BuiltOption {
  option: ParsedOption;
}

function ratioOf(segs: Segment[], f: RunFeature, dominant: string | undefined) {
  let total = 0;
  let hit = 0;
  const values = new Map<string, number>();
  for (const s of segs) {
    const n = nonSpaceChars(s.text);
    if (n === 0) continue;
    total += n;
    if (carries(s.fmt, f, dominant)) {
      hit += n;
      const v = f === 'highlight' ? s.fmt.highlight : f === 'shading' ? s.fmt.shading : f === 'color' ? s.fmt.color : undefined;
      if (v) values.set(v, (values.get(v) ?? 0) + n);
    }
  }
  return { total, hit, values };
}

function topValue(values: Map<string, number>): string | undefined {
  let best: string | undefined;
  let bestN = -1;
  for (const [v, n] of values) {
    if (n > bestN) {
      best = v;
      bestN = n;
    }
  }
  return best;
}

function buildOption(raw: RawOption, dominant: string | undefined): BuiltOption {
  // marker symbols: "*" in front of the label (already stripped), right after it, or at the end
  let segs = raw.contentSegs;
  let text = segmentsText(segs);
  let symbol = raw.leadingSymbol;
  let start = 0;
  const after = AFTER_LABEL_SYMBOL.exec(text);
  if (after) {
    start = after[0].length;
    symbol = true;
  }
  let end = text.length;
  const trailing = TRAILING_SYMBOL.exec(text.slice(start));
  if (trailing) {
    end = start + trailing.index;
    symbol = true;
  }
  if (start > 0 || end < text.length) {
    segs = trimSegs(sliceSegments(segs, start, end));
    text = segmentsText(segs);
  }

  const features: FeatureRates = {};
  const featureValues: FeatureValues = {};
  for (const f of RUN_FEATURES) {
    const content = ratioOf(segs, f, dominant);
    const label = ratioOf(raw.labelSegs, f, dominant);
    let ratio = content.total > 0 ? content.hit / content.total : 0;
    // people often only colour the letter "C." — treat a carrying label as a fully marked option
    if (label.total > 0 && label.hit / label.total >= CARRY_THRESHOLD) ratio = 1;
    if (ratio > 0) {
      features[f] = ratio;
      const merged = new Map(content.values);
      for (const [k, n] of label.values) merged.set(k, (merged.get(k) ?? 0) + n);
      const v = topValue(merged);
      if (v) featureValues[f] = v;
    }
  }
  if (raw.paraShading) {
    features.paraShading = 1;
    featureValues.paraShading = raw.paraShading;
  }
  if (raw.cellShading) {
    features.cellShading = 1;
    featureValues.cellShading = raw.cellShading;
  }
  if (symbol) features.symbol = 1;

  return {
    option: { key: raw.key, text: collapseSpaces(text), features, featureValues },
  };
}

// ----------------------------------------------------------------------------------------
// Scoring
// ----------------------------------------------------------------------------------------

interface QuestionWork {
  raw: RawQuestion;
  chapterIndex: number;
  options: ParsedOption[];
}

function carriesFeature(o: ParsedOption, f: MarkFeature): boolean {
  return (o.features[f] ?? 0) >= CARRY_THRESHOLD;
}

function discriminativeFeatures(work: QuestionWork[], hint: MarkingHint): Set<MarkFeature> {
  if (hint === 'answerLine') return new Set();
  if (hint !== 'auto') return new Set([hint]);

  let totalOptions = 0;
  let totalQuestions = 0;
  const hits = new Map<MarkFeature, number>();
  for (const w of work) {
    if (w.options.length === 0) continue;
    totalQuestions++;
    totalOptions += w.options.length;
    for (const f of FEATURES) {
      const n = w.options.filter((o) => carriesFeature(o, f)).length;
      if (n > 0) hits.set(f, (hits.get(f) ?? 0) + n);
    }
  }
  const out = new Set<MarkFeature>();
  if (totalOptions === 0) return out;
  // with only 2 options per question (true/false) one marked option is already 50 %
  const limit = totalOptions / Math.max(1, totalQuestions) < 3 ? 0.55 : MAX_BASELINE_RATE;
  for (const [f, n] of hits) {
    const rate = n / totalOptions;
    if (rate > 0 && rate <= limit) out.add(f);
  }
  return out;
}

interface ScoreResult {
  scores: number[];
  carried: MarkFeature[][];
}

function scoreOptions(options: ParsedOption[], discr: Set<MarkFeature>, forced: boolean): ScoreResult {
  const everyone = new Set<MarkFeature>();
  if (options.length > 0) {
    for (const f of FEATURES) if (options.every((o) => carriesFeature(o, f))) everyone.add(f);
  }
  const carried = options.map((o) =>
    FEATURES.filter((f) => discr.has(f) && carriesFeature(o, f) && !everyone.has(f)),
  );
  const scores = carried.map((fs) => fs.reduce((sum, f) => sum + (forced ? 3 : WEIGHTS[f]), 0));
  return { scores, carried };
}

// ----------------------------------------------------------------------------------------
// Decision
// ----------------------------------------------------------------------------------------

interface Decision {
  correctKeys: string[];
  confidence: Confidence;
  reason: string;
  issues: Issue[];
  /** feature that decided (for the summary) */
  primary?: { feature: MarkFeature | 'answerLine' | 'answerKey'; value?: string };
}

function keysOf(options: ParsedOption[]): string[] {
  return options.map((o) => o.key);
}

function decide(
  w: QuestionWork,
  discr: Set<MarkFeature>,
  hint: MarkingHint,
  keyLookup: KeyLookup,
): Decision {
  const { options, raw } = w;
  const optionKeys = new Set(keysOf(options));
  const issues: Issue[] = [];

  // ---- format-based candidates ------------------------------------------------------
  const { scores, carried } = scoreOptions(options, discr, hint !== 'auto' && hint !== 'answerLine');
  const positive = scores.map((s, i) => ({ s, i })).filter((x) => x.s > 0);
  positive.sort((a, b) => b.s - a.s);

  let formatPick: { keys: string[]; confidence: Confidence; reason: string; issues: Issue[]; primary: Decision['primary'] } | null = null;
  let multiple: Issue | null = null;
  if (positive.length === 1) {
    const { s, i } = positive[0];
    const o = options[i];
    const fs = carried[i];
    const confidence: Confidence = s >= 3 ? 'high' : s === 2 ? 'medium' : 'low';
    const top = [...fs].sort((a, b) => WEIGHTS[b] - WEIGHTS[a])[0];
    formatPick = {
      keys: [o.key],
      confidence,
      reason: featureReason(o.key, fs, o.featureValues),
      issues: [],
      primary: { feature: top, value: o.featureValues[top] },
    };
  } else if (positive.length >= 2) {
    const [a, b] = positive;
    if (a.s > b.s && a.s >= 2 * b.s) {
      const o = options[a.i];
      const fs = carried[a.i];
      const top = [...fs].sort((x, y) => WEIGHTS[y] - WEIGHTS[x])[0];
      formatPick = {
        keys: [o.key],
        confidence: 'medium',
        reason: featureReason(o.key, fs, o.featureValues),
        issues: [
          {
            code: 'MULTI_ANSWER_PICKED',
            severity: 'warning',
            message: `Có nhiều phương án được định dạng khác thường, đã chọn ${o.key}. Hãy kiểm tra lại.`,
            data: { candidates: positive.map((p) => options[p.i].key) },
          },
        ],
        primary: { feature: top, value: o.featureValues[top] },
      };
    } else {
      const cands = positive.map((p) => options[p.i].key);
      multiple = {
        code: 'MULTIPLE_ANSWERS',
        severity: 'error',
        message: `Có nhiều phương án được đánh dấu: ${cands.join(', ')}`,
        data: { candidates: cands },
      };
    }
  }

  // ---- explicit answer line / answer key -------------------------------------------
  const lineLetters = (raw.answerLetters ?? []).filter((l) => optionKeys.has(l));
  const invalidLine = (raw.answerLetters ?? []).filter((l) => !optionKeys.has(l));
  const keyLetter = keyLookup(w.chapterIndex, raw.number);
  const fromKey = keyLetter && optionKeys.has(keyLetter) ? [keyLetter] : [];

  if (invalidLine.length > 0 && lineLetters.length === 0) {
    issues.push({
      code: 'ANSWER_KEY_CONFLICT',
      severity: 'warning',
      message: `Dòng "Đáp án: ${invalidLine.join(', ')}" không khớp phương án nào của câu này`,
    });
  }

  const explicit = lineLetters.length > 0 ? lineLetters : fromKey;
  if (explicit.length > 0) {
    const isLine = lineLetters.length > 0;
    if (formatPick && formatPick.confidence !== 'low' && !explicit.every((k) => formatPick!.keys.includes(k)) && !formatPick.keys.every((k) => explicit.includes(k))) {
      issues.push({
        code: 'ANSWER_KEY_CONFLICT',
        severity: 'error',
        message: isLine
          ? `Dòng "Đáp án: ${explicit.join(', ')}" khác với phương án được tô màu (${formatPick.keys.join(', ')})`
          : `Bảng đáp án ghi ${explicit.join(', ')} nhưng phương án được đánh dấu là ${formatPick.keys.join(', ')}`,
        data: { explicit, formatted: formatPick.keys },
      });
    }
    return {
      correctKeys: explicit,
      confidence: 'high',
      reason: isLine
        ? `Theo dòng "Đáp án: ${explicit.join(', ')}" trong file`
        : 'Theo bảng đáp án trong file',
      issues,
      primary: { feature: isLine ? 'answerLine' : 'answerKey' },
    };
  }

  if (formatPick) {
    issues.push(...formatPick.issues);
    return {
      correctKeys: formatPick.keys,
      confidence: formatPick.confidence,
      reason: formatPick.reason,
      issues,
      primary: formatPick.primary,
    };
  }
  if (multiple) {
    issues.push(multiple);
    return { correctKeys: [], confidence: 'none', reason: 'Có nhiều phương án được đánh dấu', issues };
  }
  return { correctKeys: [], confidence: 'none', reason: 'Không tìm thấy đáp án được đánh dấu', issues };
}

// ----------------------------------------------------------------------------------------
// Public API
// ----------------------------------------------------------------------------------------

function toSource(raw: RawQuestion): SourceBlock {
  const seen = new Set<Line>();
  const lines: SourceBlock['lines'] = [];
  for (const l of [...raw.lines, ...raw.trailingLines]) {
    if (seen.has(l)) continue;
    seen.add(l);
    lines.push({
      segments: l.segments,
      ...(l.listLabel && l.listLabel.kind !== 'bullet' ? { listLabel: l.listLabel.text } : {}),
      ...(l.paraShading ? { paraShading: l.paraShading } : {}),
      ...(l.cellShading ? { cellShading: l.cellShading } : {}),
    });
  }
  return { lines };
}

export interface DetectOutput {
  chapters: ParsedChapter[];
  marking: MarkingMethod;
  markingStats: Record<string, number>;
}

export function detectAnswers(
  rawChapters: RawChapter[],
  allLines: Line[],
  hint: MarkingHint,
  keyLookup: KeyLookup,
): DetectOutput {
  const dominant = dominantColor(allLines);

  const work: QuestionWork[] = [];
  rawChapters.forEach((ch, chapterIndex) => {
    for (const raw of ch.questions) {
      work.push({
        raw,
        chapterIndex,
        options: raw.options.map((o) => buildOption(o, dominant).option),
      });
    }
  });

  const discr = discriminativeFeatures(work, hint);

  const stats = new Map<string, number>();
  const values = new Map<string, Map<string, number>>();
  let answered = 0;
  const decisions = new Map<RawQuestion, Decision>();
  for (const w of work) {
    const d = decide(w, discr, hint, keyLookup);
    decisions.set(w.raw, d);
    if (d.correctKeys.length > 0) {
      answered++;
      const p = d.primary;
      if (p) {
        stats.set(p.feature, (stats.get(p.feature) ?? 0) + 1);
        if (p.value) {
          let m = values.get(p.feature);
          if (!m) values.set(p.feature, (m = new Map()));
          m.set(p.value, (m.get(p.value) ?? 0) + 1);
        }
      }
    }
  }

  const byRaw = new Map(work.map((w) => [w.raw, w]));
  const chapters: ParsedChapter[] = rawChapters.map((ch) => ({
    tempId: nanoid(10),
    title: ch.title,
    detectedFrom: ch.detectedFrom,
    expectedCount: ch.expectedCount,
    issues: [...ch.issues],
    questions: ch.questions.map((raw): ParsedQuestion => {
      const w = byRaw.get(raw)!;
      const d = decisions.get(raw)!;
      return {
        tempId: nanoid(10),
        originalNumber: raw.number,
        stem: collapseSpaces(raw.stemLines.map((l) => segmentsText(l)).join('\n')),
        options: w.options,
        correctKeys: d.correctKeys,
        confidence: d.confidence,
        detectionReason: d.reason,
        issues: [...raw.issues, ...d.issues],
        noShuffle: w.options.some((o) => NO_SHUFFLE.test(o.text)),
        source: toSource(raw),
        sourceFile: raw.sourceFile,
      };
    }),
  }));

  // ---- summary of the marking method -------------------------------------------------
  const total = work.length;
  let topFeature: string | undefined;
  let topN = 0;
  for (const [f, n] of stats) {
    if (n > topN) {
      topFeature = f;
      topN = n;
    }
  }
  const coverage = total > 0 ? answered / total : 0;
  let marking: MarkingMethod;
  if (!topFeature || answered === 0) {
    marking = { feature: 'unknown', coverage, label: markingLabel('unknown') };
  } else if (topN / answered >= 0.75) {
    const v = values.get(topFeature);
    let value: string | undefined;
    if (v) {
      let bn = -1;
      for (const [k, n] of v) {
        if (n > bn) {
          value = k;
          bn = n;
        }
      }
    }
    marking = {
      feature: topFeature as MarkingMethod['feature'],
      value,
      coverage,
      label: markingLabel(topFeature as MarkingMethod['feature'], value),
    };
  } else {
    marking = { feature: 'mixed', coverage, label: markingLabel('mixed') };
  }

  return { chapters, marking, markingStats: Object.fromEntries(stats) };
}
