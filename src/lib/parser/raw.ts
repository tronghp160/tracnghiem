import type { Issue, Line, Segment } from './types';

/** Option as read from the document, before answer detection. */
export interface RawOption {
  key: string;
  labelSegs: Segment[];
  contentSegs: Segment[];
  paraShading?: string;
  cellShading?: string;
  /** A marker symbol (* ✓) stood in front of the label. */
  leadingSymbol: boolean;
  lines: Line[];
}

export interface RawQuestion {
  number: number | null;
  stemLines: Segment[][];
  options: RawOption[];
  /** Letters from an explicit "Đáp án: B" line. */
  answerLetters: string[] | null;
  /** Lines that created this question (for "Xem đoạn gốc"). */
  lines: Line[];
  /** Lines after an answer line (explanations) — kept for the source view only. */
  trailingLines: Line[];
  issues: Issue[];
  sourceFile: string;
}

export interface KeyBlock {
  /** Chapter being built when the key was found (null = before any chapter). */
  chapter: RawChapter | null;
  /** How many questions the chapter had when the key block started (to attach it after a split). */
  questionsBefore: number;
  /** Explicit chapter reference in the key header, e.g. "2" in "Đáp án chương 2". */
  hint?: string;
  pairs: { number: number; letter: string }[];
}

export interface RawChapter {
  title: string;
  detectedFrom: 'heading' | 'numberRestart' | 'file' | 'none';
  expectedCount: number | null;
  questions: RawQuestion[];
  issues: Issue[];
}

export interface StructureResult {
  chapters: RawChapter[];
  keyBlocks: KeyBlock[];
  orphans: Line[];
  /** Number of chapter headings seen (even when ignored in none/perFile mode). */
  headingCount: number;
}
