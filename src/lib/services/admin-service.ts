import { randomBytes } from 'node:crypto';
import { and, asc, count, desc, eq, gt, gte, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { ActionError } from '@/lib/action-error';
import { db } from '@/lib/db';
import {
  account,
  chapters,
  decks,
  importLogs,
  questionReports,
  questions,
  session,
  studySessions,
  user,
  userQuestionStats,
} from '@/lib/db/schema';
import { SETTING_DEFAULTS, getAllSettings, setSetting, type AppSettingsShape } from '@/lib/settings';
import { recordAuditLog, type AuditTargetType } from './admin-detail-service';

export * from './admin-detail-service';

export const PAGE_SIZE = 20;

/** Structured + persistent audit record for every admin write. */
export async function auditLog(
  actorId: string,
  action: string,
  target: Record<string, unknown> = {},
  targetType: AuditTargetType = 'system',
  targetId?: string | null,
) {
  await recordAuditLog({
    actorId,
    action,
    targetType,
    targetId: targetId ?? (typeof target.target === 'string' ? target.target : null),
    metadata: target,
  });
}

const id = z.string().min(1).max(100);
const uuid = z.string().uuid();
const page = z.coerce.number().int().min(1).max(100000).catch(1);

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

// ---------------------------------------------------------------------------------------
// overview
// ---------------------------------------------------------------------------------------

export interface DailyTrendRow {
  date: string;
  count: number;
  newUsers: number;
  imports: number;
}

export interface AdminStats {
  users: number;
  newUsers7d: number;
  activeUsers24h: number;
  activeLoginSessions: number;
  activeExamsNow: number;
  decks: number;
  publicDecks: number;
  privateDecks: number;
  draftDecks: number;
  questions: number;
  sessions7d: number;
  totalSessions: number;
  avgScoreOn10: number | null;
  openReports: number;
  importSuccessRate: number | null;
  imports: number;
  failedImports: number;
  sessionsPerDay: { date: string; count: number }[];
  dailyTrends: DailyTrendRow[];
}

export async function adminStats(now = new Date()): Promise<AdminStats> {
  const since1 = new Date(now.getTime() - 86_400_000);
  const since7 = new Date(now.getTime() - 7 * 86_400_000);
  const since14 = new Date(now.getTime() - 14 * 86_400_000);

  const [[u], [nu], [au24], [als], [aex], [dAgg], [q], [s7], [sAll], [repOpen], [imp]] = await Promise.all([
    db.select({ n: count() }).from(user),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, since7)),
    db.select({
      n: sql<number>`(
        select count(distinct uid) from (
          select user_id as uid from study_sessions where started_at >= ${since1}
          union
          select user_id as uid from "session" where updated_at >= ${since1} or created_at >= ${since1}
        ) active_u
      )`,
    }).from(sql`(select 1) as _dummy`),
    db.select({ n: count() }).from(session).where(gt(session.expiresAt, now)),
    db
      .select({ n: count() })
      .from(studySessions)
      .where(and(eq(studySessions.state, 'in_progress'), isNull(studySessions.finishedAt))),
    db
      .select({
        total: count(),
        pub: sql<number>`count(*) filter (where ${decks.visibility} = 'public')`,
        priv: sql<number>`count(*) filter (where ${decks.visibility} = 'private')`,
        draft: sql<number>`count(*) filter (where ${decks.status} = 'draft')`,
      })
      .from(decks),
    db.select({ n: count() }).from(questions),
    db.select({ n: count() }).from(studySessions).where(gte(studySessions.startedAt, since7)),
    db
      .select({
        total: count(),
        avgScore: sql<number | null>`round(avg(coalesce(${studySessions.scoreOn10}::numeric, (${studySessions.correctCount}::numeric / greatest(${studySessions.totalCount}, 1)) * 10)) filter (where ${studySessions.finishedAt} is not null), 2)`,
      })
      .from(studySessions),
    db.select({ n: count() }).from(questionReports).where(eq(questionReports.status, 'open')),
    db
      .select({
        total: count(),
        ok: sql<number>`count(*) filter (where ${importLogs.success})`,
        fail: sql<number>`count(*) filter (where not ${importLogs.success})`,
      })
      .from(importLogs),
  ]);

  const [perDaySessions, perDayUsers, perDayImports] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${studySessions.startedAt} at time zone 'UTC', 'YYYY-MM-DD')`,
        n: count(),
      })
      .from(studySessions)
      .where(gte(studySessions.startedAt, since14))
      .groupBy(sql`1`),
    db
      .select({
        day: sql<string>`to_char(${user.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
        n: count(),
      })
      .from(user)
      .where(gte(user.createdAt, since14))
      .groupBy(sql`1`),
    db
      .select({
        day: sql<string>`to_char(${importLogs.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
        n: count(),
      })
      .from(importLogs)
      .where(gte(importLogs.createdAt, since14))
      .groupBy(sql`1`),
  ]);

  const sMap = new Map(perDaySessions.map((r) => [r.day, Number(r.n)]));
  const uMap = new Map(perDayUsers.map((r) => [r.day, Number(r.n)]));
  const iMap = new Map(perDayImports.map((r) => [r.day, Number(r.n)]));

  const sessionsPerDay: AdminStats['sessionsPerDay'] = [];
  const dailyTrends: DailyTrendRow[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    const countVal = sMap.get(date) ?? 0;
    sessionsPerDay.push({ date, count: countVal });
    dailyTrends.push({
      date,
      count: countVal,
      newUsers: uMap.get(date) ?? 0,
      imports: iMap.get(date) ?? 0,
    });
  }

  const totalImp = Number(imp.total);
  return {
    users: Number(u.n),
    newUsers7d: Number(nu.n),
    activeUsers24h: Number(au24.n),
    activeLoginSessions: Number(als.n),
    activeExamsNow: Number(aex.n),
    decks: Number(dAgg.total),
    publicDecks: Number(dAgg.pub),
    privateDecks: Number(dAgg.priv),
    draftDecks: Number(dAgg.draft),
    questions: Number(q.n),
    sessions7d: Number(s7.n),
    totalSessions: Number(sAll.total),
    avgScoreOn10: sAll.avgScore === null ? null : Number(sAll.avgScore),
    openReports: Number(repOpen.n),
    imports: totalImp,
    failedImports: Number(imp.fail),
    importSuccessRate: totalImp > 0 ? Number(imp.ok) / totalImp : null,
    sessionsPerDay,
    dailyTrends,
  };
}

// ---------------------------------------------------------------------------------------
// users
// ---------------------------------------------------------------------------------------

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
  createdAt: Date;
  deckCount: number;
  sessionCount: number;
  activeDeviceCount: number;
  avgScoreOn10: number | null;
  lastActiveAt: Date | null;
}

export async function listUsers(opts: {
  q?: string;
  role?: string;
  status?: string;
  sort?: string;
  page?: unknown;
}) {
  const p = page.parse(opts.page);
  const conds: SQL[] = [];
  const term = opts.q?.trim();
  if (term) {
    const pat = `%${escapeLike(term)}%`;
    conds.push(or(ilike(user.email, pat), ilike(user.name, pat), ilike(user.id, pat))!);
  }
  if (opts.role === 'admin') conds.push(eq(user.role, 'admin'));
  else if (opts.role === 'user') conds.push(or(eq(user.role, 'user'), isNull(user.role))!);

  if (opts.status === 'banned') conds.push(eq(user.banned, true));
  else if (opts.status === 'active') conds.push(or(eq(user.banned, false), isNull(user.banned))!);

  const where = conds.length > 0 ? and(...conds) : undefined;
  const [{ n }] = await db.select({ n: count() }).from(user).where(where);

  const deckCountExpr = sql<number>`(select count(*) from decks d where d.owner_id = "user"."id")`;
  const sessCountExpr = sql<number>`(select count(*) from study_sessions s where s.user_id = "user"."id")`;
  const lastActiveExpr = sql<Date | null>`greatest(
    (select max(s.started_at) from study_sessions s where s.user_id = "user"."id"),
    (select max(se.updated_at) from "session" se where se.user_id = "user"."id")
  )`;

  let orderClause: SQL = desc(user.createdAt);
  if (opts.sort === 'decks') orderClause = sql`${deckCountExpr} desc, ${user.createdAt} desc`;
  else if (opts.sort === 'sessions') orderClause = sql`${sessCountExpr} desc, ${user.createdAt} desc`;
  else if (opts.sort === 'active') orderClause = sql`${lastActiveExpr} desc nulls last, ${user.createdAt} desc`;

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
      deckCount: deckCountExpr,
      sessionCount: sessCountExpr,
      activeDeviceCount: sql<number>`(select count(*) from "session" se where se.user_id = "user"."id" and se.expires_at > now())`,
      avgScoreOn10: sql<number | null>`(select round(avg(coalesce(s.score_on_10::numeric, (s.correct_count::numeric / greatest(s.total_count, 1)) * 10)), 2) from study_sessions s where s.user_id = "user"."id" and s.finished_at is not null)`,
      lastActiveAt: lastActiveExpr,
    })
    .from(user)
    .where(where)
    .orderBy(orderClause)
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);

  return {
    rows: rows.map(
      (r): AdminUserRow => ({
        ...r,
        role: r.role ?? 'user',
        banned: !!r.banned,
        deckCount: Number(r.deckCount),
        sessionCount: Number(r.sessionCount),
        activeDeviceCount: Number(r.activeDeviceCount),
        avgScoreOn10: r.avgScoreOn10 === null ? null : Number(r.avgScoreOn10),
        lastActiveAt: r.lastActiveAt ? new Date(r.lastActiveAt) : null,
      }),
    ),
    total: Number(n),
    page: p,
    pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)),
  };
}

async function countActiveAdmins(): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(user)
    .where(and(eq(user.role, 'admin'), or(eq(user.banned, false), sql`${user.banned} is null`)));
  return Number(n);
}

async function loadUser(userId: string) {
  const [u] = await db.select().from(user).where(eq(user.id, id.parse(userId))).limit(1);
  if (!u) throw new ActionError('Không tìm thấy người dùng.');
  return u;
}

export async function setUserRole(actorId: string, userId: string, role: unknown) {
  const newRole = z.enum(['user', 'admin']).parse(role);
  const target = await loadUser(userId);
  if (target.role === newRole) return { role: newRole };
  if (target.role === 'admin' && newRole !== 'admin' && (await countActiveAdmins()) <= 1) {
    throw new ActionError('Không thể hạ quyền admin cuối cùng của hệ thống.');
  }
  await db.update(user).set({ role: newRole }).where(eq(user.id, target.id));
  await auditLog(actorId, 'set_role', { target: target.id, email: target.email, role: newRole }, 'user', target.id);
  return { role: newRole };
}

export async function banUser(actorId: string, userId: string, reason: unknown, durationHours?: unknown) {
  const why = z.string().trim().max(300).optional().parse(reason);
  const hours =
    durationHours === undefined || durationHours === null || durationHours === ''
      ? null
      : z.number().positive().max(87_600).parse(Number(durationHours));

  const target = await loadUser(userId);
  if (target.id === actorId) throw new ActionError('Bạn không thể tự khoá tài khoản của mình.');
  if (target.role === 'admin' && (await countActiveAdmins()) <= 1) {
    throw new ActionError('Không thể khoá admin cuối cùng của hệ thống.');
  }
  const banExpires = hours ? new Date(Date.now() + hours * 3_600_000) : null;

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ banned: true, banReason: why || null, banExpires })
      .where(eq(user.id, target.id));
    await tx.delete(session).where(eq(session.userId, target.id)); // sign them out everywhere
  });
  await auditLog(
    actorId,
    'ban_user',
    { target: target.id, email: target.email, reason: why, durationHours: hours },
    'user',
    target.id,
  );
}

export async function unbanUser(actorId: string, userId: string) {
  const target = await loadUser(userId);
  await db.update(user).set({ banned: false, banReason: null, banExpires: null }).where(eq(user.id, target.id));
  await auditLog(actorId, 'unban_user', { target: target.id, email: target.email }, 'user', target.id);
}

/** Sets a random temporary password (or custom password when provided) and signs the user out everywhere. */
export async function resetUserPassword(actorId: string, userId: string, customPassword?: unknown) {
  const target = await loadUser(userId);
  const provided =
    typeof customPassword === 'string' && customPassword.trim().length > 0
      ? z.string().min(8, 'Mật khẩu mới cần ít nhất 8 ký tự.').max(128).parse(customPassword)
      : null;
  const temp = provided ?? randomBytes(9).toString('base64url'); // 12 chars when auto-generated
  const hash = await hashPassword(temp);

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, target.id), eq(account.providerId, 'credential')))
      .returning({ id: account.id });
    if (updated.length === 0) {
      await tx.insert(account).values({
        id: randomBytes(16).toString('hex'),
        accountId: target.id,
        providerId: 'credential',
        userId: target.id,
        password: hash,
      });
    }
    await tx.delete(session).where(eq(session.userId, target.id));
  });
  await auditLog(
    actorId,
    'reset_password',
    { target: target.id, email: target.email, custom: Boolean(provided) },
    'user',
    target.id,
  );
  return { temporaryPassword: temp };
}

export async function deleteUser(actorId: string, userId: string, confirmEmail: unknown) {
  const typed = z.string().trim().toLowerCase().parse(confirmEmail);
  const target = await loadUser(userId);
  if (target.id === actorId) throw new ActionError('Bạn không thể tự xoá tài khoản của mình.');
  if (typed !== target.email.toLowerCase()) throw new ActionError('Email xác nhận không khớp.');
  if (target.role === 'admin' && (await countActiveAdmins()) <= 1) {
    throw new ActionError('Không thể xoá admin cuối cùng của hệ thống.');
  }
  await db.delete(user).where(eq(user.id, target.id)); // cascades decks, sessions, stats…
  await auditLog(actorId, 'delete_user', { target: target.id, email: target.email }, 'user', target.id);
}

// ---------------------------------------------------------------------------------------
// decks
// ---------------------------------------------------------------------------------------

export interface AdminDeckRow {
  id: string;
  title: string;
  subject: string | null;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  questionCount: number;
  attemptCount: number;
  openReportCount: number;
  status: 'draft' | 'ready';
  visibility: 'private' | 'public';
  createdAt: Date;
}

export async function listDecks(opts: {
  q?: string;
  status?: string;
  visibility?: string;
  ownerId?: string;
  page?: unknown;
}) {
  const p = page.parse(opts.page);
  const conds: SQL[] = [];
  const term = opts.q?.trim();
  if (term) {
    const pat = `%${escapeLike(term)}%`;
    conds.push(
      or(ilike(decks.title, pat), ilike(decks.subject, pat), ilike(user.email, pat), ilike(user.name, pat))!,
    );
  }
  if (opts.status === 'draft' || opts.status === 'ready') {
    conds.push(eq(decks.status, opts.status));
  }
  if (opts.visibility === 'public' || opts.visibility === 'private') {
    conds.push(eq(decks.visibility, opts.visibility));
  }
  if (opts.ownerId) {
    conds.push(eq(decks.ownerId, opts.ownerId));
  }
  const where = conds.length > 0 ? and(...conds) : undefined;

  const [{ n }] = await db
    .select({ n: count() })
    .from(decks)
    .innerJoin(user, eq(user.id, decks.ownerId))
    .where(where);
  const rows = await db
    .select({
      id: decks.id,
      title: decks.title,
      subject: decks.subject,
      ownerId: decks.ownerId,
      ownerName: user.name,
      ownerEmail: user.email,
      questionCount: decks.questionCount,
      attemptCount: sql<number>`(select count(*) from study_sessions s where s.deck_id = decks.id)`,
      openReportCount: sql<number>`(select count(*) from question_reports qr where qr.deck_id = decks.id and qr.status = 'open')`,
      status: decks.status,
      visibility: decks.visibility,
      createdAt: decks.createdAt,
    })
    .from(decks)
    .innerJoin(user, eq(user.id, decks.ownerId))
    .where(where)
    .orderBy(desc(decks.createdAt))
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);

  return {
    rows: rows.map(
      (r): AdminDeckRow => ({
        ...r,
        attemptCount: Number(r.attemptCount),
        openReportCount: Number(r.openReportCount),
      }),
    ),
    total: Number(n),
    page: p,
    pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)),
  };
}

export async function getDeckDetail(deckId: string) {
  const [deck] = await db
    .select({
      id: decks.id,
      ownerId: decks.ownerId,
      title: decks.title,
      subject: decks.subject,
      status: decks.status,
      visibility: decks.visibility,
      parseSummary: decks.parseSummary,
      sourceFiles: decks.sourceFiles,
      questionCount: decks.questionCount,
      createdAt: decks.createdAt,
      updatedAt: decks.updatedAt,
      ownerName: user.name,
      ownerEmail: user.email,
    })
    .from(decks)
    .innerJoin(user, eq(user.id, decks.ownerId))
    .where(eq(decks.id, uuid.parse(deckId)))
    .limit(1);
  if (!deck) return null;

  const [chapterRows, [agg], hardest] = await Promise.all([
    db
      .select({
        id: chapters.id,
        title: chapters.title,
        orderIndex: chapters.orderIndex,
        n: sql<number>`(select count(*) from questions q where q.chapter_id = chapters.id)`,
      })
      .from(chapters)
      .where(eq(chapters.deckId, deck.id))
      .orderBy(asc(chapters.orderIndex)),
    db
      .select({
        totalAttempts: count(),
        uniqueStudents: sql<number>`count(distinct ${studySessions.userId})`,
        avgScoreOn10: sql<number | null>`round(avg(coalesce(${studySessions.scoreOn10}::numeric, (${studySessions.correctCount}::numeric / greatest(${studySessions.totalCount}, 1)) * 10)) filter (where ${studySessions.finishedAt} is not null), 2)`,
      })
      .from(studySessions)
      .where(eq(studySessions.deckId, deck.id)),
    db
      .select({
        questionId: questions.id,
        originalNumber: questions.originalNumber,
        stem: questions.stem,
        answered: sql<number>`sum(${userQuestionStats.timesAnswered})`,
        correct: sql<number>`sum(${userQuestionStats.timesCorrect})`,
      })
      .from(userQuestionStats)
      .innerJoin(questions, eq(questions.id, userQuestionStats.questionId))
      .where(eq(userQuestionStats.deckId, deck.id))
      .groupBy(questions.id)
      .having(sql`sum(${userQuestionStats.timesAnswered}) > sum(${userQuestionStats.timesCorrect})`)
      .orderBy(desc(sql`sum(${userQuestionStats.timesAnswered}) - sum(${userQuestionStats.timesCorrect})`))
      .limit(10),
  ]);

  return {
    deck,
    chapters: chapterRows.map((c) => ({ ...c, n: Number(c.n) })),
    analytics: {
      totalAttempts: Number(agg?.totalAttempts ?? 0),
      uniqueStudents: Number(agg?.uniqueStudents ?? 0),
      avgScoreOn10: agg?.avgScoreOn10 === null || agg?.avgScoreOn10 === undefined ? null : Number(agg.avgScoreOn10),
      hardestQuestions: hardest.map((h) => ({
        questionId: h.questionId,
        originalNumber: h.originalNumber,
        stem: h.stem,
        answered: Number(h.answered),
        correct: Number(h.correct),
      })),
    },
  };
}

export async function adminDeleteDeck(actorId: string, deckId: string) {
  const [deck] = await db
    .select({ id: decks.id, title: decks.title, ownerId: decks.ownerId })
    .from(decks)
    .where(eq(decks.id, uuid.parse(deckId)))
    .limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');
  await db.delete(decks).where(eq(decks.id, deck.id));
  await auditLog(actorId, 'delete_deck', { target: deck.id, title: deck.title, ownerId: deck.ownerId }, 'deck', deck.id);
}

// ---------------------------------------------------------------------------------------
// reports / import logs / settings
// ---------------------------------------------------------------------------------------

export async function listAllReports(opts: {
  status?: 'open' | 'resolved' | 'dismissed';
  q?: string;
  page?: unknown;
}) {
  const p = page.parse(opts.page);
  const conds: SQL[] = [];
  if (opts.status) conds.push(eq(questionReports.status, opts.status));
  const term = opts.q?.trim();
  if (term) {
    const pat = `%${escapeLike(term)}%`;
    conds.push(or(ilike(questions.stem, pat), ilike(decks.title, pat), ilike(questionReports.note, pat))!);
  }
  const where = conds.length > 0 ? and(...conds) : undefined;
  const [{ n }] = await db
    .select({ n: count() })
    .from(questionReports)
    .innerJoin(questions, eq(questions.id, questionReports.questionId))
    .innerJoin(decks, eq(decks.id, questionReports.deckId))
    .where(where);
  const rows = await db
    .select({
      id: questionReports.id,
      reason: questionReports.reason,
      note: questionReports.note,
      status: questionReports.status,
      createdAt: questionReports.createdAt,
      reporterId: questionReports.reporterId,
      reporterEmail: sql<string>`(select u.email from "user" u where u.id = question_reports.reporter_id)`,
      ownerEmail: sql<string>`(select u.email from "user" u where u.id = decks.owner_id)`,
      deckId: decks.id,
      deckTitle: decks.title,
      questionId: questions.id,
      originalNumber: questions.originalNumber,
      stem: questions.stem,
      options: questions.options,
      correctKeys: questions.correctKeys,
    })
    .from(questionReports)
    .innerJoin(questions, eq(questions.id, questionReports.questionId))
    .innerJoin(decks, eq(decks.id, questionReports.deckId))
    .where(where)
    .orderBy(sql`(${questionReports.status} = 'open') desc`, desc(questionReports.createdAt))
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);
  return { rows, total: Number(n), page: p, pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)) };
}

export type ImportLogFilter = 'all' | 'failed' | 'many-errors';

export async function listImportLogs(opts: { filter?: ImportLogFilter; q?: string; page?: unknown }) {
  const p = page.parse(opts.page);
  const filter = opts.filter ?? 'all';
  const conds: SQL[] = [];
  if (filter === 'failed') conds.push(eq(importLogs.success, false));
  if (filter === 'many-errors') {
    conds.push(sql`${importLogs.success} and coalesce((${importLogs.stats}->>'questions')::numeric, 0) > 0
      and (
        coalesce((${importLogs.stats}->'issueCounts'->>'NO_ANSWER')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'MULTIPLE_ANSWERS')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'TOO_FEW_OPTIONS')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'DUPLICATE_OPTION_LETTER')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'EMPTY_STEM')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'ANSWER_KEY_CONFLICT')::numeric, 0)
      ) > 0.1 * (${importLogs.stats}->>'questions')::numeric`);
  }
  const term = opts.q?.trim();
  if (term) {
    const pat = `%${escapeLike(term)}%`;
    conds.push(or(ilike(user.email, pat), ilike(user.name, pat), sql`array_to_string(${importLogs.fileNames}, ', ') ilike ${pat}`)!);
  }
  const where = conds.length > 0 ? and(...conds) : undefined;

  const [{ n }] = await db
    .select({ n: count() })
    .from(importLogs)
    .innerJoin(user, eq(user.id, importLogs.userId))
    .where(where);
  const rows = await db
    .select({
      id: importLogs.id,
      deckId: importLogs.deckId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      createdAt: importLogs.createdAt,
      success: importLogs.success,
      durationMs: importLogs.durationMs,
      fileNames: importLogs.fileNames,
      stats: importLogs.stats,
      errorMessage: importLogs.errorMessage,
    })
    .from(importLogs)
    .innerJoin(user, eq(user.id, importLogs.userId))
    .where(where)
    .orderBy(desc(importLogs.createdAt))
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);
  return { rows, total: Number(n), page: p, pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)) };
}

const settingsSchema = z.object({
  registration_open: z.boolean(),
  max_decks_per_user: z.number().int().min(1).max(10_000),
  max_questions_per_deck: z.number().int().min(10).max(50_000),
  max_file_mb: z.number().int().min(1).max(50),
  announcement_banner: z.string().trim().max(500).optional(),
  announcement_tone: z.enum(['info', 'warning', 'success']).optional(),
  maintenance_mode: z.boolean().optional(),
});

export async function updateSettings(actorId: string, raw: unknown): Promise<AppSettingsShape> {
  const input = settingsSchema.parse(raw);
  const current = await getAllSettings();
  const next: AppSettingsShape = {
    registration_open: input.registration_open,
    max_decks_per_user: input.max_decks_per_user,
    max_questions_per_deck: input.max_questions_per_deck,
    max_file_mb: input.max_file_mb,
    announcement_banner: input.announcement_banner ?? current.announcement_banner,
    announcement_tone: input.announcement_tone ?? current.announcement_tone,
    maintenance_mode: input.maintenance_mode ?? current.maintenance_mode,
  };
  for (const key of Object.keys(SETTING_DEFAULTS) as (keyof AppSettingsShape)[]) {
    await setSetting(key, next[key] as never);
  }
  await auditLog(actorId, 'update_settings', { settings: next }, 'settings');
  return getAllSettings();
}
