// Public API of the parser library (pure TypeScript, usable in Node, Web Workers and the browser).
import { buildKeyLookup } from './answer-key';
import { detectAnswers } from './answer-detect';
import { extractLines } from './docx/extract-lines';
import { NumberingEngine } from './docx/numbering';
import { StyleResolver } from './docx/styles';
import { unzipDocx } from './docx/unzip';
import { documentLooksLegacy } from './normalize';
import { PDF_WARNING, readPdfLines } from './pdf/extract';
import { buildStructure } from './structure';
import { countIssues, revalidate } from './validate';
import {
  ParseError,
  type Issue,
  type Line,
  type MarkingMethod,
  type ParseOptions,
  type ParseResult,
  type ParsedChapter,
} from './types';

export * from './types';
export { MANUAL_REASON } from './constants';
export { PDF_WARNING, readPdfLines };
export { describeHexColor, highlightNameVi, markingLabel } from './marking-labels';
export { countIssues, issueTotals, revalidate } from './validate';

const LEGACY_WARNING =
  'File có vẻ dùng font cũ (TCVN3/VNI), chữ có thể bị lỗi. Hãy mở file trong Word, dùng Unikey → Công cụ chuyển mã sang Unicode rồi import lại.';

/** Pipeline stages reported to the UI (the worker maps them to Vietnamese status text). */
export type ParseStage = 'unzip' | 'format' | 'structure' | 'detect' | 'validate';
export type StageCallback = (stage: ParseStage) => void;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Reads a .docx into formatted lines (the expensive, format-aware step; cache the result for `reparse`). */
export async function readDocxLines(
  file: ArrayBuffer | Uint8Array,
  onStage?: StageCallback,
): Promise<Line[]> {
  onStage?.('unzip');
  const parts = await unzipDocx(file);
  onStage?.('format');
  const styles = new StyleResolver(parts.stylesXml);
  const numbering = new NumberingEngine(parts.numberingXml);
  return extractLines(parts.documentXml, styles, numbering);
}

/** Runs structure detection, answer detection and validation on already-extracted lines. */
export function reparse(lines: Line[], opts: ParseOptions, onStage?: StageCallback): ParseResult {
  const t0 = now();
  onStage?.('structure');
  const structure = buildStructure(lines, opts);
  const lookup = buildKeyLookup(structure.chapters, structure.keyBlocks);
  onStage?.('detect');
  const detected = detectAnswers(structure.chapters, lines, opts.markingHint ?? 'auto', lookup);
  onStage?.('validate');
  const chapters = revalidate(detected.chapters);

  const warnings: string[] = [];
  if (documentLooksLegacy(lines.map((l) => l.text))) warnings.push(LEGACY_WARNING);
  if (opts.chapterMode === 'perFile' && structure.headingCount > 1) {
    warnings.push(
      `File "${opts.fileName}" có ${structure.headingCount} tiêu đề chương nhưng đang được gom thành một chương. Hãy chọn "Tự nhận diện chương trong file" nếu muốn tách.`,
    );
  }
  if (structure.orphans.length > 0) {
    warnings.push(`Có ${structure.orphans.length} đoạn văn không thuộc câu hỏi nào.`);
  }

  const totalQuestions = chapters.reduce((n, c) => n + c.questions.length, 0);
  const result: ParseResult = {
    chapters,
    summary: {
      totalQuestions,
      totalChapters: chapters.length,
      markingMethod: detected.marking,
      issueCounts: countIssues(chapters),
      durationMs: Math.round(now() - t0),
      warnings,
      orphanLines: structure.orphans.length,
      markingStats: detected.markingStats,
    },
    orphans: structure.orphans.slice(0, 200).map((l) => ({ index: l.index, text: l.text })),
  };
  return result;
}

export async function parseDocx(
  file: ArrayBuffer | Uint8Array,
  opts: ParseOptions,
  onStage?: StageCallback,
): Promise<ParseResult> {
  const t0 = now();
  const lines = await readDocxLines(file, onStage);
  if (lines.length === 0) {
    throw new ParseError('EMPTY', 'File không có nội dung văn bản nào để đọc.');
  }
  const result = reparse(lines, opts, onStage);
  result.summary.durationMs = Math.round(now() - t0);
  return result;
}

/** Turns pasted text into Lines (no formatting information). */
export function textToLines(text: string): Line[] {
  const lines: Line[] = [];
  let blank = false;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const t = raw.replace(/[  -​]/g, ' ').normalize('NFC').trim();
    if (t === '') {
      blank = true;
      continue;
    }
    lines.push({
      index: lines.length,
      text: t,
      segments: [{ text: t, fmt: {} }],
      ...(blank ? { blankBefore: true } : {}),
    });
    blank = false;
  }
  return lines;
}

/** Adds the "experimental" notice every PDF result carries. */
export function withPdfWarning(result: ParseResult): ParseResult {
  if (!result.summary.warnings.includes(PDF_WARNING)) result.summary.warnings.unshift(PDF_WARNING);
  return result;
}

/** Experimental: reads a text PDF (not a scan) with the same pipeline as .docx. */
export async function parsePdf(
  file: ArrayBuffer | Uint8Array,
  opts: ParseOptions,
  onStage?: StageCallback,
): Promise<ParseResult> {
  const t0 = now();
  onStage?.('format');
  const { lines } = await readPdfLines(file);
  const result = reparse(lines, opts, onStage);
  result.summary.durationMs = Math.round(now() - t0);
  return withPdfWarning(result);
}

/** Plain text (pasted): no formatting, so only `*` markers, "Đáp án: B" lines and answer keys work. */
export function parsePlainText(text: string, opts: ParseOptions): ParseResult {
  return reparse(textToLines(text), opts);
}

/** Merges the results of several files (one chapter per file, or the chapters detected in each file). */
export function mergeResults(
  results: { fileName: string; result: ParseResult }[],
  chapterMode: 'auto' | 'perFile' | 'none',
  durationMs?: number,
): ParseResult {
  let chapters: ParsedChapter[] = [];
  const warnings: string[] = [];
  const markingStats: Record<string, number> = {};
  let orphanLines = 0;
  const orphans: { index: number; text: string }[] = [];
  const noneQuestions: ParsedChapter['questions'] = [];
  const fileTitle = (n: string) => n.replace(/\.[^.]+$/, '');

  for (const { fileName, result } of results) {
    warnings.push(...result.summary.warnings);
    orphanLines += result.summary.orphanLines ?? 0;
    for (const o of result.orphans ?? []) orphans.push(o);
    for (const [k, n] of Object.entries(result.summary.markingStats ?? {})) {
      markingStats[k] = (markingStats[k] ?? 0) + n;
    }
    if (chapterMode === 'none') {
      noneQuestions.push(...result.chapters.flatMap((c) => c.questions));
    } else if (chapterMode === 'perFile') {
      const all = result.chapters.flatMap((c) => c.questions);
      if (all.length === 0) continue;
      chapters.push({
        tempId: result.chapters[0]?.tempId ?? fileName,
        title: fileTitle(fileName),
        detectedFrom: 'file',
        expectedCount: null,
        questions: all,
        issues: [],
      });
    } else {
      chapters.push(...result.chapters);
    }
  }
  if (chapterMode === 'none' && noneQuestions.length > 0) {
    chapters = [
      {
        tempId: 'all',
        title: 'Tất cả câu hỏi',
        detectedFrom: 'none',
        expectedCount: null,
        questions: noneQuestions,
        issues: [],
      },
    ];
  }
  chapters = revalidate(chapters);

  const answered = chapters.reduce((n, c) => n + c.questions.filter((q) => q.correctKeys.length > 0).length, 0);
  const total = chapters.reduce((n, c) => n + c.questions.length, 0);
  // the marking method of the file with the most questions represents the batch
  const dominant = [...results].sort((a, b) => b.result.summary.totalQuestions - a.result.summary.totalQuestions)[0];
  const marking: MarkingMethod = {
    ...(dominant?.result.summary.markingMethod ?? { feature: 'unknown', coverage: 0 }),
    coverage: total > 0 ? answered / total : 0,
  };

  return {
    chapters,
    summary: {
      totalQuestions: total,
      totalChapters: chapters.length,
      markingMethod: marking,
      issueCounts: countIssues(chapters),
      durationMs: durationMs ?? results.reduce((n, r) => n + r.result.summary.durationMs, 0),
      warnings: [...new Set(warnings)],
      orphanLines,
      markingStats: markingStats,
    },
    orphans: orphans.slice(0, 200),
  };
}

export type { Issue };
