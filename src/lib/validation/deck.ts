import { z } from 'zod';

export const LIMITS = {
  stem: 5000,
  option: 2000,
  optionsPerQuestion: 8,
  batchQuestions: 300,
} as const;

const fmt = z.object({
  highlight: z.string().max(40).optional(),
  shading: z.string().max(20).optional(),
  color: z.string().max(40).optional(),
  bold: z.boolean().optional(),
  underline: z.boolean().optional(),
  italic: z.boolean().optional(),
});

const sourceLine = z.object({
  segments: z.array(z.object({ text: z.string().max(6000), fmt })).max(300),
  listLabel: z.string().max(100).optional(),
  paraShading: z.string().max(20).optional(),
  cellShading: z.string().max(20).optional(),
});

export const sourceSchema = z.object({ lines: z.array(sourceLine).max(80) });

const letter = z.string().regex(/^[A-H]$/);

const ISSUE_CODES = [
    'NO_ANSWER',
    'MULTIPLE_ANSWERS',
    'LOW_CONFIDENCE',
    'TOO_FEW_OPTIONS',
    'UNUSUAL_OPTION_COUNT',
    'MISSING_OPTION_LETTER',
    'DUPLICATE_OPTION_LETTER',
    'EMPTY_STEM',
    'NUMBER_GAP',
    'NUMBER_DUPLICATE',
    'NUMBER_RESTART',
    'LONG_OPTION_SUSPECT',
    'DUPLICATE_QUESTION',
    'ENCODING_SUSPECT',
    'ANSWER_KEY_CONFLICT',
    'COUNT_MISMATCH',
    'AUTO_CHAPTER',
    'MULTI_ANSWER_PICKED',
] as const;

export const issueSchema = z.object({
  code: z.enum(ISSUE_CODES),
  severity: z.enum(['error', 'warning', 'info']),
  message: z.string().max(500),
  data: z.record(z.string(), z.unknown()).optional(),
});

export const questionInputSchema = z.object({
  originalNumber: z.number().int().min(0).max(100000).nullable(),
  stem: z.string().max(LIMITS.stem),
  options: z
    .array(z.object({ key: letter, text: z.string().max(LIMITS.option) }))
    .max(LIMITS.optionsPerQuestion),
  correctKeys: z.array(letter).max(LIMITS.optionsPerQuestion),
  noShuffle: z.boolean().default(false),
  confidence: z.enum(['high', 'medium', 'low', 'none']),
  detectionReason: z.string().max(300).default(''),
  issues: z.array(issueSchema).max(40).default([]),
  source: sourceSchema.optional(),
  sourceFile: z.string().max(300).optional(),
});

export const chapterBatchSchema = z.object({
  chapterIndex: z.number().int().min(0).max(1000),
  title: z.string().trim().min(1).max(300),
  detectedFrom: z.enum(['heading', 'numberRestart', 'file', 'none']),
  expectedCount: z.number().int().min(0).max(100000).nullable(),
  questions: z.array(questionInputSchema).max(LIMITS.batchQuestions + 100),
});

export const appendBatchSchema = z.object({
  chapters: z.array(chapterBatchSchema).min(1).max(1000),
  final: z.boolean().default(false),
});

const summarySchema = z.object({
  totalQuestions: z.number().int().min(0),
  totalChapters: z.number().int().min(0),
  markingMethod: z.object({
    feature: z.enum([
      'highlight',
      'shading',
      'paraShading',
      'cellShading',
      'color',
      'bold',
      'underline',
      'italic',
      'symbol',
      'answerLine',
      'answerKey',
      'mixed',
      'unknown',
    ]),
    value: z.string().max(40).optional(),
    coverage: z.number().min(0).max(1),
    label: z.string().max(200).optional(),
  }),
  issueCounts: z.partialRecord(z.enum(ISSUE_CODES), z.number().int().min(0)),
  durationMs: z.number().min(0),
  warnings: z.array(z.string().max(600)).max(60),
  orphanLines: z.number().int().min(0).optional(),
  markingStats: z.record(z.string(), z.number()).optional(),
});

export const createDraftSchema = z.object({
  title: z.string().trim().min(1, 'Tên bộ đề không được để trống').max(200),
  subject: z.string().trim().max(120).nullish(),
  sourceFiles: z
    .array(z.object({ name: z.string().max(300), size: z.number().min(0), questionCount: z.number().int().min(0) }))
    .max(60),
  parseSummary: summarySchema,
  /** total number of questions that will be sent over all batches */
  totalQuestions: z.number().int().min(0).max(100000),
  chapters: z.array(chapterBatchSchema).min(1).max(1000),
  final: z.boolean().default(false),
  /** the draft is only a temporary holder for "Thay bằng file mới": it may exceed the deck limit by one */
  forReplace: z.boolean().default(false),
});

export const importFailureSchema = z.object({
  fileNames: z.array(z.string().max(300)).max(60),
  errorMessage: z.string().max(500),
  durationMs: z.number().min(0).default(0),
});

export type ChapterBatchInput = z.infer<typeof chapterBatchSchema>;
export type QuestionInput = z.infer<typeof questionInputSchema>;
export type CreateDraftInput = z.infer<typeof createDraftSchema>;
export type AppendBatchInput = z.infer<typeof appendBatchSchema>;
