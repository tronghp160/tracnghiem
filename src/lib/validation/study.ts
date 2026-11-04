import { z } from 'zod';

const uuid = z.string().uuid();

export const startSessionSchema = z.object({
  mode: z.enum(['practice', 'exam', 'wrong_review', 'starred']),
  /** empty = whole deck */
  chapterIds: z.array(uuid).max(1000).default([]),
  /** null = all matching questions */
  count: z.number().int().min(1).max(5000).nullable().default(null),
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  /** exam only; null = no time limit */
  timeLimitMinutes: z.number().int().min(1).max(600).nullable().default(null),
  /** redo the wrong / unanswered questions of a finished session */
  fromSessionId: uuid.optional(),
  /** custom session title, e.g. "Phần 1: Câu 1 – 25" */
  title: z.string().max(255).optional(),
  /** explicit list of question IDs to study (e.g. for batch/part study) */
  questionIds: z.array(uuid).max(5000).optional(),
  /** natural order question range (1-based from and to) */
  range: z
    .object({
      from: z.number().int().min(1),
      to: z.number().int().min(1),
    })
    .optional(),
});

export const submitAnswerSchema = z.object({
  sessionId: uuid,
  questionId: uuid,
  chosenKey: z.string().regex(/^[A-H]$/).nullable(),
});

export type StartSessionInput = z.infer<typeof startSessionSchema>;
export type SessionMode = StartSessionInput['mode'];
