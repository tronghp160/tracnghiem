import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Issue, ParseSummary, SourceBlock } from '@/lib/parser/types';
import { user } from './auth-schema';

export * from './auth-schema';

// ---------- enums ----------
export const deckStatus = pgEnum('deck_status', ['draft', 'ready']);
export const deckVisibility = pgEnum('deck_visibility', ['private', 'public']);
export const confidenceEnum = pgEnum('confidence', ['high', 'medium', 'low', 'none']);
export const sessionMode = pgEnum('session_mode', ['practice', 'exam', 'wrong_review', 'starred']);
export const reportReason = pgEnum('report_reason', [
  'wrong_answer',
  'typo',
  'wrong_chapter',
  'duplicate',
  'other',
]);
export const reportStatus = pgEnum('report_status', ['open', 'resolved', 'dismissed']);

// ---------- shared jsonb shapes ----------
export interface DeckSourceFile {
  name: string;
  size: number;
  questionCount: number;
}
export interface StoredOption {
  key: string;
  text: string;
}
export interface ImportStats {
  chapters: number;
  questions: number;
  issueCounts: Record<string, number>;
  markingMethod: string;
  coverage: number;
}

const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

// ---------- business tables ----------
export const decks = pgTable(
  'decks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    subject: text('subject'),
    status: deckStatus('status').notNull().default('draft'),
    visibility: deckVisibility('visibility').notNull().default('private'),
    sourceFiles: jsonb('source_files').$type<DeckSourceFile[]>().notNull().default([]),
    parseSummary: jsonb('parse_summary').$type<ParseSummary>(),
    questionCount: integer('question_count').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('decks_owner_idx').on(t.ownerId)],
);

export const chapters = pgTable(
  'chapters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    orderIndex: integer('order_index').notNull(),
    verified: boolean('verified').notNull().default(false),
    expectedCount: integer('expected_count'),
    detectedFrom: text('detected_from').notNull().default('heading'),
    createdAt: createdAt(),
  },
  (t) => [index('chapters_deck_idx').on(t.deckId, t.orderIndex)],
);

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull(),
    originalNumber: integer('original_number'),
    stem: text('stem').notNull(),
    options: jsonb('options').$type<StoredOption[]>().notNull(),
    correctKeys: text('correct_keys').array().notNull().default([]),
    noShuffle: boolean('no_shuffle').notNull().default(false),
    confidence: confidenceEnum('confidence').notNull().default('none'),
    detectionReason: text('detection_reason'),
    issues: jsonb('issues').$type<Issue[]>().notNull().default([]),
    source: jsonb('source').$type<SourceBlock>(),
    sourceFile: text('source_file'),
    editedByUser: boolean('edited_by_user').notNull().default(false),
    excluded: boolean('excluded').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('questions_deck_idx').on(t.deckId), index('questions_chapter_idx').on(t.chapterId, t.orderIndex)],
);

export const studySessions = pgTable(
  'study_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    mode: sessionMode('mode').notNull(),
    chapterIds: uuid('chapter_ids').array().notNull().default([]),
    questionIds: uuid('question_ids').array().notNull(),
    optionOrders: jsonb('option_orders').$type<Record<string, string[]>>(),
    timeLimitSec: integer('time_limit_sec'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    correctCount: integer('correct_count').notNull().default(0),
    totalCount: integer('total_count').notNull(),
    attemptNumber: integer('attempt_number'),
    title: text('title'),
    questionsPerPage: integer('questions_per_page').notNull().default(1),
    currentPage: integer('current_page').notNull().default(0),
    pointsPerQuestion: numeric('points_per_question', { precision: 6, scale: 2 }).notNull().default('1.00'),
    state: text('state').notNull().default('in_progress'),
    scoreOn10: numeric('score_on_10', { precision: 5, scale: 2 }),
  },
  (t) => [index('sessions_user_deck_idx').on(t.userId, t.deckId)],
);

export const sessionAnswers = pgTable(
  'session_answers',
  {
    sessionId: uuid('session_id')
      .notNull()
      .references(() => studySessions.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    slot: integer('slot'),
    chosenKey: text('chosen_key'),
    flagged: boolean('flagged').notNull().default(false),
    checked: boolean('checked').notNull().default(false),
    isCorrect: boolean('is_correct'),
    answeredAt: timestamp('answered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.questionId] })],
);

export const userQuestionStats = pgTable(
  'user_question_stats',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    timesAnswered: integer('times_answered').notNull().default(0),
    timesCorrect: integer('times_correct').notNull().default(0),
    lastResult: boolean('last_result'),
    lastAnsweredAt: timestamp('last_answered_at', { withTimezone: true }),
    starred: boolean('starred').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.questionId] }),
    index('uqs_user_deck_idx').on(t.userId, t.deckId),
  ],
);

export const questionReports = pgTable(
  'question_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    reason: reportReason('reason').notNull(),
    note: text('note'),
    status: reportStatus('status').notNull().default('open'),
    createdAt: createdAt(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => [index('reports_status_idx').on(t.status)],
);

export const importLogs = pgTable(
  'import_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id'),
    fileNames: text('file_names').array().notNull().default([]),
    success: boolean('success').notNull(),
    durationMs: integer('duration_ms').notNull().default(0),
    stats: jsonb('stats').$type<ImportStats>(),
    errorMessage: text('error_message'),
    createdAt: createdAt(),
  },
  (t) => [index('import_logs_created_idx').on(t.createdAt)],
);

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedAt: updatedAt(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull().default('system'),
    targetId: text('target_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_logs_created_idx').on(t.createdAt),
    index('audit_logs_actor_idx').on(t.actorId),
    index('audit_logs_target_idx').on(t.targetType, t.targetId),
  ],
);
