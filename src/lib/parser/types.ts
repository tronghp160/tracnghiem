// Pure TypeScript types for the docx quiz parser (no React / DOM dependencies).

export type MarkFeature =
  | 'highlight' // w:highlight (marker pen)
  | 'shading' // w:shd on a run
  | 'paraShading' // w:shd on the whole paragraph
  | 'cellShading' // w:shd on a table cell
  | 'color' // font colour different from the dominant colour of the document
  | 'bold'
  | 'underline'
  | 'italic'
  | 'symbol'; // * ✓ ✔ (x) (đ) at the start / end of an option

export interface RunFormat {
  highlight?: string; // value of w:highlight, e.g. 'yellow'
  shading?: string; // hex fill
  color?: string; // upper-case hex, 'auto' removed
  bold?: boolean;
  underline?: boolean;
  italic?: boolean;
}

export interface Segment {
  text: string;
  fmt: RunFormat;
}

export type ListLabelKind =
  | 'decimal'
  | 'upperLetter'
  | 'lowerLetter'
  | 'roman'
  | 'bullet'
  | 'other';

export interface ListLabel {
  text: string;
  fmt: RunFormat;
  kind: ListLabelKind;
}

export interface TableCoord {
  tableIndex: number;
  row: number;
  col: number;
}

export interface Line {
  index: number; // order in the document
  segments: Segment[]; // content split by format
  text: string; // concatenation of segments, normalised
  listLabel?: ListLabel;
  paraShading?: string;
  cellShading?: string;
  styleName?: string; // 'Heading 1', 'Title'...
  outlineLevel?: number; // from style or w:outlineLvl
  inTable?: TableCoord;
  /** true when an empty paragraph was found right before this line (soft boundary). */
  blankBefore?: boolean;
}

export interface SourceLine {
  segments: Segment[];
  listLabel?: string;
  paraShading?: string;
  cellShading?: string;
}

export interface SourceBlock {
  lines: SourceLine[];
}

export type FeatureRates = Partial<Record<MarkFeature, number>>;
export type FeatureValues = Partial<Record<MarkFeature, string>>;

export interface ParsedOption {
  key: string; // A, B, C, D (upper-case)
  text: string; // label and marker symbols removed
  features: FeatureRates; // ratio 0..1 of characters carrying the feature
  featureValues: FeatureValues; // e.g. highlight:'yellow', color:'FF0000'
}

export type IssueCode =
  | 'NO_ANSWER'
  | 'MULTIPLE_ANSWERS'
  | 'LOW_CONFIDENCE'
  | 'TOO_FEW_OPTIONS'
  | 'UNUSUAL_OPTION_COUNT'
  | 'MISSING_OPTION_LETTER'
  | 'DUPLICATE_OPTION_LETTER'
  | 'EMPTY_STEM'
  | 'NUMBER_GAP'
  | 'NUMBER_DUPLICATE'
  | 'NUMBER_RESTART'
  | 'LONG_OPTION_SUSPECT'
  | 'DUPLICATE_QUESTION'
  | 'ENCODING_SUSPECT'
  | 'ANSWER_KEY_CONFLICT'
  | 'COUNT_MISMATCH'
  | 'AUTO_CHAPTER'
  | 'MULTI_ANSWER_PICKED';

export type Severity = 'error' | 'warning' | 'info';

export interface Issue {
  code: IssueCode;
  severity: Severity;
  message: string; // Vietnamese, shown directly to the user
  data?: Record<string, unknown>;
}

export type Confidence = 'high' | 'medium' | 'low' | 'none';

export interface ParsedQuestion {
  tempId: string; // client-side temporary id
  originalNumber: number | null;
  stem: string;
  options: ParsedOption[];
  correctKeys: string[];
  confidence: Confidence;
  detectionReason: string; // e.g. "Phương án C được tô nền vàng"
  issues: Issue[];
  noShuffle: boolean;
  source: SourceBlock;
  sourceFile: string;
}

export interface ParsedChapter {
  tempId: string;
  title: string;
  detectedFrom: 'heading' | 'numberRestart' | 'file' | 'none';
  expectedCount: number | null;
  questions: ParsedQuestion[];
  issues: Issue[]; // e.g. count differs from expectedCount
}

export type MarkingFeature = MarkFeature | 'answerLine' | 'answerKey' | 'mixed' | 'unknown';

export interface MarkingMethod {
  feature: MarkingFeature;
  value?: string;
  coverage: number;
  /** Vietnamese label, e.g. "tô nền (highlight) màu vàng". */
  label?: string;
}

export interface ParseSummary {
  totalQuestions: number;
  totalChapters: number;
  markingMethod: MarkingMethod;
  issueCounts: Partial<Record<IssueCode, number>>;
  durationMs: number;
  warnings: string[]; // file-level warnings
  orphanLines?: number;
  /** number of questions per deciding marking feature (internal, used when merging files) */
  markingStats?: Record<string, number>;
}

export interface ParseResult {
  chapters: ParsedChapter[];
  summary: ParseSummary;
  /** Paragraphs that could not be assigned to any question (first 200). */
  orphans?: { index: number; text: string }[];
}

export type MarkingHint = MarkFeature | 'answerLine' | 'auto';

export interface ParseOptions {
  markingHint?: MarkingHint; // default 'auto'
  chapterMode?: 'auto' | 'perFile' | 'none'; // default 'auto'
  fileName: string;
}

export class ParseError extends Error {
  constructor(
    public readonly code: 'NOT_DOCX' | 'NOT_PDF' | 'EMPTY' | 'CORRUPT' | 'TOO_LARGE',
    message: string,
  ) {
    super(message);
    this.name = 'ParseError';
  }
}
