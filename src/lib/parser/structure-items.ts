// State machine: Line[] → chapters / questions / options (before answer detection).
import { classifyKeyLine } from './answer-key';
import {
  LEADING_SYMBOL,
  OPTION,
  parseAnswerLetters,
} from './patterns';
import type { RawOption, RawQuestion } from './raw';
import { combine, concatSegs, sliceSegments, trimSegs, type Combined } from './segments';
import { splitLineOfOptions } from './split-inline-options';
import type { Line, Segment } from './types';

export type Item =
  | { type: 'line'; line: Line }
  | { type: 'tableQA'; questions: RawQuestion[]; lines: Line[] }
  | { type: 'keyrow'; text: string; lines: Line[] };

// ------------------------------------------------------------------------------------------
// Tables
// ------------------------------------------------------------------------------------------

function linesByCell(tableLines: Line[]): Map<number, Map<number, Line[]>> {
  const rows = new Map<number, Map<number, Line[]>>();
  for (const l of tableLines) {
    const { row, col } = l.inTable!;
    let r = rows.get(row);
    if (!r) rows.set(row, (r = new Map()));
    const cell = r.get(col);
    if (cell) cell.push(l);
    else r.set(col, [l]);
  }
  return rows;
}

const cellText = (lines: Line[] | undefined) => (lines ?? []).map((l) => combine(l).text).join(' ').trim();

function cellSegments(lines: Line[] | undefined): Segment[] {
  const parts = (lines ?? []).map((l) => trimSegs(combine(l).segments));
  return trimSegs(concatSegs(parts.filter((p) => p.length > 0), '\n'));
}

/** Table whose header row has A / B / C / D columns: every following row is one question. */
function tryTableQA(tableLines: Line[], sourceFile: string): RawQuestion[] | null {
  const rows = linesByCell(tableLines);
  const rowIdx = [...rows.keys()].sort((a, b) => a - b);
  if (rowIdx.length < 2) return null;
  const header = rows.get(rowIdx[0])!;

  const letterCols = new Map<string, number>();
  let stemCol: number | undefined;
  let numberCol: number | undefined;
  let answerCol: number | undefined;
  for (const [col, lines] of header) {
    const t = cellText(lines);
    const lm = /^(?:phương án|lựa chọn|đáp án|ý)?\s*([A-F])\s*[.)]?$/iu.exec(t);
    if (lm && !/^đáp án$/iu.test(t)) letterCols.set(lm[1].toUpperCase(), col);
    else if (/^(đáp án|đ\/a|answer|key)$/iu.test(t)) answerCol = col;
    else if (/câu hỏi|nội dung|đề bài|question|^câu$/iu.test(t) && stemCol === undefined) stemCol = col;
    else if (/^(stt|tt|số|số câu|no\.?|#|số thứ tự)$/iu.test(t)) numberCol = col;
  }
  if (!letterCols.has('A') || !letterCols.has('B')) return null;
  const firstLetterCol = Math.min(...letterCols.values());
  if (stemCol === undefined) {
    // the column right before option A
    const candidate = [...header.keys()].filter((c) => c < firstLetterCol && c !== numberCol && c !== answerCol).pop();
    if (candidate === undefined) return null;
    stemCol = candidate;
  }

  const out: RawQuestion[] = [];
  for (const r of rowIdx.slice(1)) {
    const cells = rows.get(r)!;
    const stemLines = cells.get(stemCol) ?? [];
    const stemSegs = cellSegments(stemLines);
    const options: RawOption[] = [];
    for (const [letter, col] of [...letterCols.entries()].sort((a, b) => a[1] - b[1])) {
      const cl = cells.get(col);
      const content = cellSegments(cl);
      if (content.length === 0) continue;
      const first = cl?.[0];
      options.push({
        key: letter,
        labelSegs: [],
        contentSegs: content,
        paraShading: first?.paraShading,
        cellShading: cl?.find((l) => l.cellShading)?.cellShading,
        leadingSymbol: false,
        lines: cl ?? [],
      });
    }
    if (stemSegs.length === 0 && options.length === 0) continue;
    // repeated header row (tables that break across pages)
    if (stemSegs.length > 0 && cellText(stemLines) === cellText(header.get(stemCol))) continue;

    const numText = numberCol !== undefined ? cellText(cells.get(numberCol)) : '';
    const nm = /\d{1,4}/.exec(numText);
    let answerLetters: string[] | null = null;
    if (answerCol !== undefined) answerLetters = parseAnswerLetters(cellText(cells.get(answerCol)));

    const allLines: Line[] = [];
    for (const col of [...cells.keys()].sort((a, b) => a - b)) allLines.push(...cells.get(col)!);
    out.push({
      number: nm ? Number(nm[0]) : null,
      stemLines: stemSegs.length > 0 ? [stemSegs] : [],
      options,
      answerLetters,
      lines: allLines,
      trailingLines: [],
      issues: [],
      sourceFile,
    });
  }
  return out.length > 0 ? out : null;
}

/** Table that only contains an answer key ("1 | A", "1-A | 2-C", or a horizontal Câu/Đáp án pair of rows). */
function tryKeyTable(tableLines: Line[]): { text: string; lines: Line[] }[] | null {
  const rows = linesByCell(tableLines);
  const rowIdx = [...rows.keys()].sort((a, b) => a - b);
  const rowTexts = rowIdx.map((r) => {
    const cells = rows.get(r)!;
    return [...cells.keys()].sort((a, b) => a - b).map((c) => cellText(cells.get(c)));
  });
  const rowLines = rowIdx.map((r) => {
    const cells = rows.get(r)!;
    return [...cells.keys()].sort((a, b) => a - b).flatMap((c) => cells.get(c)!);
  });

  // horizontal layout: [Câu, 1, 2, 3…] followed by [Đáp án, A, C, B…]
  const horizontal: { text: string; lines: Line[] }[] = [];
  for (let i = 0; i + 1 < rowTexts.length; i++) {
    const nums = rowTexts[i].slice(1);
    const letters = rowTexts[i + 1].slice(1);
    if (
      nums.length >= 2 &&
      nums.length === letters.length &&
      nums.every((x) => /^\d{1,4}$/.test(x)) &&
      letters.every((x) => /^[A-Fa-f]$/.test(x))
    ) {
      horizontal.push({
        text: nums.map((n, k) => `${n}-${letters[k].toUpperCase()}`).join(' '),
        lines: [...rowLines[i], ...rowLines[i + 1]],
      });
      i++;
    }
  }
  if (horizontal.length > 0) return horizontal;

  // vertical / multi-column layout: every row is made of "number letter" pairs
  const pure: { text: string; lines: Line[] }[] = [];
  let nonEmpty = 0;
  let pairCount = 0;
  rowTexts.forEach((cells, i) => {
    const text = cells.join(' ').trim();
    if (text === '') return;
    nonEmpty++;
    const kl = classifyKeyLine(text, true);
    if (kl && kl.kind === 'pairs') {
      pure.push({ text, lines: rowLines[i] });
      pairCount += kl.pairs.length;
    }
  });
  if (pure.length >= 2 && pure.length >= 0.6 * nonEmpty && pairCount >= 3) return pure;
  return null;
}

export function groupItems(lines: Line[], sourceFile: string): Item[] {
  const items: Item[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.inTable) {
      items.push({ type: 'line', line: l });
      i++;
      continue;
    }
    let j = i;
    while (j < lines.length && lines[j].inTable?.tableIndex === l.inTable.tableIndex) j++;
    const tableLines = lines.slice(i, j);
    const qa = tryTableQA(tableLines, sourceFile);
    if (qa) {
      items.push({ type: 'tableQA', questions: qa, lines: tableLines });
    } else {
      const keys = tryKeyTable(tableLines);
      if (keys) for (const k of keys) items.push({ type: 'keyrow', text: k.text, lines: k.lines });
      else for (const tl of tableLines) items.push({ type: 'line', line: tl });
    }
    i = j;
  }
  return items;
}

// ------------------------------------------------------------------------------------------
// Options
// ------------------------------------------------------------------------------------------

export interface OptionMatch {
  options: RawOption[];
}

/** Reads the option(s) written on one line ("A. x", "*B. y", "A. x\tB. y"); null when it isn't an option line. */
export function readOptionLine(line: Line, c: Combined, expectFirstA: boolean): OptionMatch | null {
  // Auto-numbered letter labels: the label text may have no punctuation at all.
  const lab = line.listLabel;
  if (lab && (lab.kind === 'upperLetter' || lab.kind === 'lowerLetter')) {
    const letter = lab.text.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase();
    if (/^[A-F]$/.test(letter)) {
      return {
        options: [
          {
            key: letter,
            labelSegs: [{ text: lab.text, fmt: lab.fmt }],
            contentSegs: trimSegs(line.segments),
            paraShading: line.paraShading,
            cellShading: line.cellShading,
            leadingSymbol: false,
            lines: [line],
          },
        ],
      };
    }
  }

  const lead = LEADING_SYMBOL.exec(c.text);
  const base = lead ? lead[0].length : 0;
  const text = c.text.slice(base);
  const m = OPTION.exec(text);
  if (!m) return null;
  const firstLetter = m[1].toUpperCase();
  if (expectFirstA && firstLetter !== 'A') return null;

  const split = splitLineOfOptions(text);
  if (!split || split.pieces.length === 0) return null;
  const options: RawOption[] = split.pieces.map((p, i) => ({
    key: p.key,
    labelSegs: sliceSegments(c.segments, base + p.labelStart, base + p.contentStart),
    contentSegs: trimSegs(sliceSegments(c.segments, base + p.contentStart, base + p.end)),
    paraShading: line.paraShading,
    cellShading: line.cellShading,
    leadingSymbol: i === 0 && base > 0,
    lines: [line],
  }));
  return { options };
}
