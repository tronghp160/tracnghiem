import { z } from 'zod';
import { LIMITS, sourceSchema } from './deck';

const id = z.string().uuid();
const letter = z.string().regex(/^[A-H]$/);
const MAX_OPS = 5000;

const option = z.object({ key: letter, text: z.string().max(LIMITS.option) });
const confidence = z.enum(['high', 'medium', 'low', 'none']);
const detectedFrom = z.enum(['heading', 'numberRestart', 'file', 'none']);

const questionFields = {
  originalNumber: z.number().int().min(0).max(100000).nullable(),
  stem: z.string().max(LIMITS.stem),
  options: z.array(option).max(LIMITS.optionsPerQuestion),
  correctKeys: z.array(letter).max(LIMITS.optionsPerQuestion),
  noShuffle: z.boolean(),
  confidence,
  detectionReason: z.string().max(300),
  editedByUser: z.boolean(),
  excluded: z.boolean(),
  chapterId: id,
  orderIndex: z.number().int().min(0).max(100000),
};

const createdQuestion = z.object({
  id,
  ...questionFields,
  source: sourceSchema.nullable(),
  sourceFile: z.string().max(300).nullable(),
});

const updatedQuestion = z.object({ id, ...z.object(questionFields).partial().shape });

const createdChapter = z.object({
  id,
  title: z.string().trim().min(1).max(300),
  orderIndex: z.number().int().min(0).max(5000),
  verified: z.boolean(),
  expectedCount: z.number().int().min(0).max(100000).nullable(),
  detectedFrom,
});

const updatedChapter = z.object({
  id,
  title: z.string().trim().min(1).max(300).optional(),
  orderIndex: z.number().int().min(0).max(5000).optional(),
  verified: z.boolean().optional(),
  expectedCount: z.number().int().min(0).max(100000).nullable().optional(),
});

export const reviewPatchSchema = z.object({
  createdChapters: z.array(createdChapter).max(MAX_OPS),
  updatedChapters: z.array(updatedChapter).max(MAX_OPS),
  deletedChapterIds: z.array(id).max(MAX_OPS),
  createdQuestions: z.array(createdQuestion).max(MAX_OPS),
  updatedQuestions: z.array(updatedQuestion).max(MAX_OPS),
  deletedQuestionIds: z.array(id).max(MAX_OPS),
});

export const finalizeSchema = z.object({ excludeErrored: z.boolean().default(false) });

export type ReviewPatchInput = z.infer<typeof reviewPatchSchema>;
