import { randomBytes, randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { ActionError } from '@/lib/action-error';
import { db } from '@/lib/db';
import {
  account,
  auditLogs,
  chapters,
  decks,
  importLogs,
  questionReports,
  questions,
  session,
  sessionAnswers,
  studySessions,
  user,
  userQuestionStats,
} from '@/lib/db/schema';
import { MANUAL_REASON } from '@/lib/parser';
import { parseUserAgent } from '@/lib/user-agent';
import { finishAttempt } from './attempt-service';
import { recomputeDeckIssues } from './deck-service';
import { regradeQuestion } from './question-service';

const PAGE_SIZE = 20;
const CHUNK = 200;
const idSchema = z.string().min(1).max(100);
const uuid = z.string().uuid();
const pageSchema = z.coerce.number().int().min(1).max(100_000).catch(1);
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export type AuditTargetType = 'user' | 'deck' | 'question' | 'session' | 'report' | 'settings' | 'system';

export interface RecordAuditInput {
  actorId: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: AuditTargetType;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Writes both a structured stdout log and a persistent row in `audit_logs`. */
export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  const payload = {
    event: 'admin',
    at: new Date().toISOString(),
    actor: input.actorId,
    actorEmail: input.actorEmail ?? null,
    action: input.action,
    targetType: input.targetType ?? 'system',
    targetId: input.targetId ?? null,
    ...(input.metadata ?? {}),
  };
  console.info(JSON.stringify(payload));

  try {
    let validActorId: string | null = input.actorId;
    let resolvedEmail = input.actorEmail ?? null;
    if (validActorId) {
      const [actor] = await db
        .select({ id: user.id, email: user.email })
        .from(user)
        .where(eq(user.id, validActorId))
        .limit(1);
      if (!actor) {
        validActorId = null;
      } else if (!resolvedEmail) {
        resolvedEmail = actor.email;
      }
    }
    await db.insert(auditLogs).values({
      actorId: validActorId,
      actorEmail: resolvedEmail,
      action: input.action,
      targetType: input.targetType ?? 'system',
      targetId: input.targetId ?? null,
      metadata: {
        ...(input.metadata ?? {}),
        ...(input.actorId && !validActorId ? { rawActorId: input.actorId } : {}),
      },
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  } catch (err) {
    console.error('[audit] failed to persist audit log', err);
  }
}

export async function listAuditLogs(opts: {
  q?: string;
  targetType?: string;
  actorId?: string;
  page?: unknown;
}) {
  const p = pageSchema.parse(opts.page);
  const conds: SQL[] = [];
  if (opts.targetType && opts.targetType !== 'all') {
    conds.push(eq(auditLogs.targetType, opts.targetType));
  }
  if (opts.actorId) {
    conds.push(eq(auditLogs.actorId, opts.actorId));
  }
  const term = opts.q?.trim();
  if (term) {
    const pat = `%${escapeLike(term)}%`;
    conds.push(
      or(
        ilike(auditLogs.action, pat),
        ilike(auditLogs.actorEmail, pat),
        ilike(auditLogs.targetId, pat),
        sql`${auditLogs.metadata}::text ilike ${pat}`,
      )!,
    );
  }
  const where = conds.length > 0 ? and(...conds) : undefined;
  const [{ n }] = await db.select({ n: count() }).from(auditLogs).where(where);
  const rows = await db
    .select()
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);

  return {
    rows,
    total: Number(n),
    page: p,
    pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)),
  };
}

// ---------------------------------------------------------------------------------------
// Live Activity Feed & Leaderboards (Overview Command Center)
// ---------------------------------------------------------------------------------------

export interface LiveFeedEvent {
  id: string;
  kind: 'register' | 'login' | 'exam_start' | 'exam_finish' | 'import' | 'report' | 'admin';
  at: Date;
  actorName: string;
  actorEmail: string;
  actorId: string | null;
  summary: string;
  detail: string | null;
  href: string | null;
  tone: 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'slate';
}

export async function getLiveActivityFeed(limit = 30): Promise<LiveFeedEvent[]> {
  const [recentUsers, recentLogins, recentAttempts, recentImports, recentReports, recentAudits] =
    await Promise.all([
      db.select().from(user).orderBy(desc(user.createdAt)).limit(10),
      db
        .select({
          id: session.id,
          createdAt: session.createdAt,
          ipAddress: session.ipAddress,
          userAgent: session.userAgent,
          impersonatedBy: session.impersonatedBy,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
        })
        .from(session)
        .innerJoin(user, eq(user.id, session.userId))
        .orderBy(desc(session.createdAt))
        .limit(10),
      db
        .select({
          id: studySessions.id,
          mode: studySessions.mode,
          title: studySessions.title,
          state: studySessions.state,
          startedAt: studySessions.startedAt,
          finishedAt: studySessions.finishedAt,
          correctCount: studySessions.correctCount,
          totalCount: studySessions.totalCount,
          scoreOn10: studySessions.scoreOn10,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          deckTitle: decks.title,
        })
        .from(studySessions)
        .innerJoin(user, eq(user.id, studySessions.userId))
        .innerJoin(decks, eq(decks.id, studySessions.deckId))
        .orderBy(desc(studySessions.startedAt))
        .limit(15),
      db
        .select({
          id: importLogs.id,
          createdAt: importLogs.createdAt,
          fileNames: importLogs.fileNames,
          success: importLogs.success,
          stats: importLogs.stats,
          errorMessage: importLogs.errorMessage,
          deckId: importLogs.deckId,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
        })
        .from(importLogs)
        .innerJoin(user, eq(user.id, importLogs.userId))
        .orderBy(desc(importLogs.createdAt))
        .limit(10),
      db
        .select({
          id: questionReports.id,
          createdAt: questionReports.createdAt,
          reason: questionReports.reason,
          status: questionReports.status,
          deckId: decks.id,
          deckTitle: decks.title,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
        })
        .from(questionReports)
        .innerJoin(user, eq(user.id, questionReports.reporterId))
        .innerJoin(decks, eq(decks.id, questionReports.deckId))
        .orderBy(desc(questionReports.createdAt))
        .limit(10),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(10),
    ]);

  const events: LiveFeedEvent[] = [];

  for (const u of recentUsers) {
    events.push({
      id: `reg-${u.id}`,
      kind: 'register',
      at: u.createdAt,
      actorName: u.name,
      actorEmail: u.email,
      actorId: u.id,
      summary: 'Đăng ký tài khoản mới',
      detail: u.role === 'admin' ? 'Vai trò: Quản trị viên' : 'Vai trò: Người dùng',
      href: `/admin/users/${u.id}`,
      tone: 'blue',
    });
  }

  for (const s of recentLogins) {
    const ua = parseUserAgent(s.userAgent);
    events.push({
      id: `login-${s.id}`,
      kind: 'login',
      at: s.createdAt,
      actorName: s.userName,
      actorEmail: s.userEmail,
      actorId: s.userId,
      summary: s.impersonatedBy ? 'Phiên đóng vai bởi Admin' : `Đăng nhập trên ${ua.label}`,
      detail: s.ipAddress ? `IP: ${s.ipAddress}` : null,
      href: `/admin/users/${s.userId}`,
      tone: s.impersonatedBy ? 'purple' : 'slate',
    });
  }

  for (const a of recentAttempts) {
    const finished = a.state === 'finished' && a.finishedAt;
    const score = a.scoreOn10 ? Number(a.scoreOn10).toFixed(2) : ((a.correctCount / Math.max(1, a.totalCount)) * 10).toFixed(2);
    events.push({
      id: `att-${a.id}`,
      kind: finished ? 'exam_finish' : 'exam_start',
      at: finished && a.finishedAt ? a.finishedAt : a.startedAt,
      actorName: a.userName,
      actorEmail: a.userEmail,
      actorId: a.userId,
      summary: finished
        ? `Nộp bài "${a.deckTitle}" — Đạt ${score}/10 (${a.correctCount}/${a.totalCount})`
        : `Đang làm bài "${a.deckTitle}" (${a.totalCount} câu)`,
      detail: a.title ?? a.mode,
      href: `/admin/sessions/${a.id}`,
      tone: finished ? 'green' : 'amber',
    });
  }

  for (const imp of recentImports) {
    events.push({
      id: `imp-${imp.id}`,
      kind: 'import',
      at: imp.createdAt,
      actorName: imp.userName,
      actorEmail: imp.userEmail,
      actorId: imp.userId,
      summary: imp.success
        ? `Import thành công ${imp.fileNames.join(', ')} (${imp.stats?.questions ?? 0} câu)`
        : `Import thất bại: ${imp.fileNames.join(', ')}`,
      detail: imp.errorMessage ?? imp.stats?.markingMethod ?? null,
      href: imp.deckId ? `/admin/decks/${imp.deckId}` : `/admin/import-logs?filter=failed`,
      tone: imp.success ? 'green' : 'red',
    });
  }

  for (const r of recentReports) {
    events.push({
      id: `rep-${r.id}`,
      kind: 'report',
      at: r.createdAt,
      actorName: r.userName,
      actorEmail: r.userEmail,
      actorId: r.userId,
      summary: `Báo lỗi câu hỏi trong "${r.deckTitle}"`,
      detail: `Trạng thái: ${r.status}`,
      href: '/admin/reports',
      tone: r.status === 'open' ? 'amber' : 'slate',
    });
  }

  for (const al of recentAudits) {
    events.push({
      id: `aud-${al.id}`,
      kind: 'admin',
      at: al.createdAt,
      actorName: 'Quản trị viên',
      actorEmail: al.actorEmail ?? 'admin',
      actorId: al.actorId,
      summary: `Thao tác quản trị: ${al.action}`,
      detail: al.targetId ? `${al.targetType} · ${al.targetId}` : al.targetType,
      href: '/admin/audit-logs',
      tone: 'purple',
    });
  }

  events.sort((a, b) => b.at.getTime() - a.at.getTime());
  return events.slice(0, limit);
}

export async function getAdminLeaderboards() {
  const [topUsers, topDecks] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        sessionCount: sql<number>`(select count(*) from study_sessions s where s.user_id = "user"."id")`,
        deckCount: sql<number>`(select count(*) from decks d where d.owner_id = "user"."id")`,
        avgScore: sql<number | null>`(select round(avg(coalesce(s.score_on_10::numeric, (s.correct_count::numeric / greatest(s.total_count, 1)) * 10)), 2) from study_sessions s where s.user_id = "user"."id" and s.finished_at is not null)`,
      })
      .from(user)
      .orderBy(
        desc(sql`(select count(*) from study_sessions s where s.user_id = "user"."id")`),
        desc(user.createdAt),
      )
      .limit(6),
    db
      .select({
        id: decks.id,
        title: decks.title,
        ownerEmail: user.email,
        questionCount: decks.questionCount,
        visibility: decks.visibility,
        attemptCount: sql<number>`(select count(*) from study_sessions s where s.deck_id = decks.id)`,
        avgScore: sql<number | null>`(select round(avg(coalesce(s.score_on_10::numeric, (s.correct_count::numeric / greatest(s.total_count, 1)) * 10)), 2) from study_sessions s where s.deck_id = decks.id and s.finished_at is not null)`,
      })
      .from(decks)
      .innerJoin(user, eq(user.id, decks.ownerId))
      .orderBy(desc(sql`(select count(*) from study_sessions s where s.deck_id = decks.id)`), desc(decks.createdAt))
      .limit(6),
  ]);

  return {
    topUsers: topUsers.map((u) => ({
      ...u,
      sessionCount: Number(u.sessionCount),
      deckCount: Number(u.deckCount),
      avgScore: u.avgScore === null ? null : Number(u.avgScore),
    })),
    topDecks: topDecks.map((d) => ({
      ...d,
      attemptCount: Number(d.attemptCount),
      avgScore: d.avgScore === null ? null : Number(d.avgScore),
    })),
  };
}

// ---------------------------------------------------------------------------------------
// User 360° Management & Device/Session Control
// ---------------------------------------------------------------------------------------

const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập họ tên.').max(120),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.').max(200),
  password: z.string().min(8, 'Mật khẩu cần ít nhất 8 ký tự.').max(128),
  role: z.enum(['user', 'admin']).default('user'),
  emailVerified: z.boolean().default(true),
});

export async function createUserByAdmin(actorId: string, raw: unknown) {
  const input = createUserSchema.parse(raw);
  const [dup] = await db.select({ id: user.id }).from(user).where(eq(user.email, input.email)).limit(1);
  if (dup) throw new ActionError('Email này đã được sử dụng bởi tài khoản khác.');

  const userId = nanoid(32);
  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: input.name,
      email: input.email,
      emailVerified: input.emailVerified,
      role: input.role,
      banned: false,
      createdAt: now,
      updatedAt: now,
    });
    await tx.insert(account).values({
      id: randomBytes(16).toString('hex'),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  });

  await recordAuditLog({
    actorId,
    action: 'create_user',
    targetType: 'user',
    targetId: userId,
    metadata: { email: input.email, name: input.name, role: input.role },
  });
  return { userId };
}

const updateUserSchema = z.object({
  name: z.string().trim().min(1, 'Họ tên không được để trống.').max(120).optional(),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.').max(200).optional(),
  emailVerified: z.boolean().optional(),
  role: z.enum(['user', 'admin']).optional(),
});

async function countActiveAdminsInternal(): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(user)
    .where(and(eq(user.role, 'admin'), or(eq(user.banned, false), sql`${user.banned} is null`)));
  return Number(n);
}

export async function updateUserByAdmin(actorId: string, userId: string, raw: unknown) {
  const uid = idSchema.parse(userId);
  const input = updateUserSchema.parse(raw);
  const [target] = await db.select().from(user).where(eq(user.id, uid)).limit(1);
  if (!target) throw new ActionError('Không tìm thấy người dùng.');

  if (input.email && input.email !== target.email.toLowerCase()) {
    const [dup] = await db.select({ id: user.id }).from(user).where(eq(user.email, input.email)).limit(1);
    if (dup && dup.id !== target.id) throw new ActionError('Email mới đã thuộc về một tài khoản khác.');
  }
  if (input.role && target.role === 'admin' && input.role !== 'admin') {
    if ((await countActiveAdminsInternal()) <= 1) {
      throw new ActionError('Không thể hạ quyền admin cuối cùng của hệ thống.');
    }
  }

  const patch: Partial<typeof user.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.email !== undefined) patch.email = input.email;
  if (input.emailVerified !== undefined) patch.emailVerified = input.emailVerified;
  if (input.role !== undefined) patch.role = input.role;

  await db.update(user).set(patch).where(eq(user.id, target.id));
  await recordAuditLog({
    actorId,
    action: 'update_user',
    targetType: 'user',
    targetId: target.id,
    metadata: {
      before: { name: target.name, email: target.email, emailVerified: target.emailVerified, role: target.role },
      after: input,
    },
  });
  return { userId: target.id };
}

export async function revokeUserSession(actorId: string, sessionId: string) {
  const sid = idSchema.parse(sessionId);
  const [row] = await db.select().from(session).where(eq(session.id, sid)).limit(1);
  if (!row) throw new ActionError('Phiên đăng nhập không tồn tại hoặc đã hết hạn.');
  await db.delete(session).where(eq(session.id, sid));
  await recordAuditLog({
    actorId,
    action: 'revoke_session',
    targetType: 'user',
    targetId: row.userId,
    metadata: { sessionId: sid, ipAddress: row.ipAddress },
  });
}

export async function revokeAllUserSessions(actorId: string, userId: string) {
  const uid = idSchema.parse(userId);
  const deleted = await db.delete(session).where(eq(session.userId, uid)).returning({ id: session.id });
  await recordAuditLog({
    actorId,
    action: 'revoke_all_sessions',
    targetType: 'user',
    targetId: uid,
    metadata: { revokedCount: deleted.length },
  });
  return { revokedCount: deleted.length };
}

export async function getUser360Detail(userId: string) {
  const uid = idSchema.parse(userId);
  const [profile] = await db.select().from(user).where(eq(user.id, uid)).limit(1);
  if (!profile) return null;

  const [
    accounts,
    sessions,
    ownedDecks,
    attempts,
    statSummaryRows,
    weakQuestions,
    starredQuestions,
    imports,
    reports,
    audits,
  ] = await Promise.all([
    db
      .select({
        id: account.id,
        providerId: account.providerId,
        accountId: account.accountId,
        createdAt: account.createdAt,
        hasPassword: sql<boolean>`${account.password} is not null`,
      })
      .from(account)
      .where(eq(account.userId, uid)),
    db.select().from(session).where(eq(session.userId, uid)).orderBy(desc(session.createdAt)).limit(30),
    db
      .select({
        id: decks.id,
        title: decks.title,
        subject: decks.subject,
        status: decks.status,
        visibility: decks.visibility,
        questionCount: decks.questionCount,
        createdAt: decks.createdAt,
        updatedAt: decks.updatedAt,
        attemptCount: sql<number>`(select count(*) from study_sessions s where s.deck_id = decks.id)`,
      })
      .from(decks)
      .where(eq(decks.ownerId, uid))
      .orderBy(desc(decks.updatedAt)),
    db
      .select({
        id: studySessions.id,
        deckId: studySessions.deckId,
        deckTitle: decks.title,
        mode: studySessions.mode,
        title: studySessions.title,
        state: studySessions.state,
        startedAt: studySessions.startedAt,
        finishedAt: studySessions.finishedAt,
        correctCount: studySessions.correctCount,
        totalCount: studySessions.totalCount,
        scoreOn10: studySessions.scoreOn10,
        currentPage: studySessions.currentPage,
        timeLimitSec: studySessions.timeLimitSec,
      })
      .from(studySessions)
      .innerJoin(decks, eq(decks.id, studySessions.deckId))
      .where(eq(studySessions.userId, uid))
      .orderBy(desc(studySessions.startedAt))
      .limit(50),
    db
      .select({
        uniqueQuestions: count(),
        totalAnswered: sql<number>`coalesce(sum(${userQuestionStats.timesAnswered}), 0)`,
        totalCorrect: sql<number>`coalesce(sum(${userQuestionStats.timesCorrect}), 0)`,
        starredCount: sql<number>`count(*) filter (where ${userQuestionStats.starred})`,
        wrongNowCount: sql<number>`count(*) filter (where ${userQuestionStats.lastResult} = false)`,
      })
      .from(userQuestionStats)
      .where(eq(userQuestionStats.userId, uid)),
    db
      .select({
        questionId: questions.id,
        deckId: decks.id,
        deckTitle: decks.title,
        originalNumber: questions.originalNumber,
        stem: questions.stem,
        timesAnswered: userQuestionStats.timesAnswered,
        timesCorrect: userQuestionStats.timesCorrect,
        lastResult: userQuestionStats.lastResult,
      })
      .from(userQuestionStats)
      .innerJoin(questions, eq(questions.id, userQuestionStats.questionId))
      .innerJoin(decks, eq(decks.id, userQuestionStats.deckId))
      .where(and(eq(userQuestionStats.userId, uid), sql`${userQuestionStats.timesAnswered} > ${userQuestionStats.timesCorrect}`))
      .orderBy(desc(sql`${userQuestionStats.timesAnswered} - ${userQuestionStats.timesCorrect}`))
      .limit(15),
    db
      .select({
        questionId: questions.id,
        deckId: decks.id,
        deckTitle: decks.title,
        originalNumber: questions.originalNumber,
        stem: questions.stem,
      })
      .from(userQuestionStats)
      .innerJoin(questions, eq(questions.id, userQuestionStats.questionId))
      .innerJoin(decks, eq(decks.id, userQuestionStats.deckId))
      .where(and(eq(userQuestionStats.userId, uid), eq(userQuestionStats.starred, true)))
      .limit(20),
    db.select().from(importLogs).where(eq(importLogs.userId, uid)).orderBy(desc(importLogs.createdAt)).limit(30),
    db
      .select({
        id: questionReports.id,
        reason: questionReports.reason,
        note: questionReports.note,
        status: questionReports.status,
        createdAt: questionReports.createdAt,
        deckId: decks.id,
        deckTitle: decks.title,
        questionId: questions.id,
        originalNumber: questions.originalNumber,
        stem: questions.stem,
      })
      .from(questionReports)
      .innerJoin(questions, eq(questions.id, questionReports.questionId))
      .innerJoin(decks, eq(decks.id, questionReports.deckId))
      .where(eq(questionReports.reporterId, uid))
      .orderBy(desc(questionReports.createdAt))
      .limit(30),
    db
      .select()
      .from(auditLogs)
      .where(or(eq(auditLogs.targetId, uid), eq(auditLogs.actorId, uid)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(30),
  ]);

  const st = statSummaryRows[0];
  const nowMs = Date.now();
  return {
    profile: {
      ...profile,
      role: profile.role ?? 'user',
      banned: !!profile.banned,
    },
    accounts: accounts.map((a) => ({ ...a, hasPassword: !!a.hasPassword })),
    sessions: sessions.map((s) => ({
      ...s,
      device: parseUserAgent(s.userAgent),
      isActive: s.expiresAt.getTime() > nowMs,
    })),
    ownedDecks: ownedDecks.map((d) => ({ ...d, attemptCount: Number(d.attemptCount) })),
    attempts: attempts.map((a) => ({
      ...a,
      scoreOn10: a.scoreOn10 ? Number(a.scoreOn10) : null,
    })),
    learningStats: {
      uniqueQuestions: Number(st?.uniqueQuestions ?? 0),
      totalAnswered: Number(st?.totalAnswered ?? 0),
      totalCorrect: Number(st?.totalCorrect ?? 0),
      starredCount: Number(st?.starredCount ?? 0),
      wrongNowCount: Number(st?.wrongNowCount ?? 0),
    },
    weakQuestions,
    starredQuestions,
    imports,
    reports,
    audits,
  };
}

// ---------------------------------------------------------------------------------------
// Global Study / Exam Session Inspector & Admin Interventions
// ---------------------------------------------------------------------------------------

export async function listAdminStudySessions(opts: {
  q?: string;
  state?: string;
  mode?: string;
  page?: unknown;
}) {
  const p = pageSchema.parse(opts.page);
  const conds: SQL[] = [];
  if (opts.state === 'in_progress') {
    conds.push(and(eq(studySessions.state, 'in_progress'), isNull(studySessions.finishedAt))!);
  } else if (opts.state === 'finished') {
    conds.push(or(eq(studySessions.state, 'finished'), sql`${studySessions.finishedAt} is not null`)!);
  } else if (opts.state === 'abandoned') {
    conds.push(eq(studySessions.state, 'abandoned'));
  }

  if (opts.mode && ['practice', 'exam', 'wrong_review', 'starred'].includes(opts.mode)) {
    conds.push(eq(studySessions.mode, opts.mode as 'practice' | 'exam' | 'wrong_review' | 'starred'));
  }

  const term = opts.q?.trim();
  if (term) {
    const pat = `%${escapeLike(term)}%`;
    conds.push(
      or(
        ilike(user.email, pat),
        ilike(user.name, pat),
        ilike(decks.title, pat),
        ilike(studySessions.title, pat),
      )!,
    );
  }
  const where = conds.length > 0 ? and(...conds) : undefined;

  const [{ n }] = await db
    .select({ n: count() })
    .from(studySessions)
    .innerJoin(user, eq(user.id, studySessions.userId))
    .innerJoin(decks, eq(decks.id, studySessions.deckId))
    .where(where);

  const rows = await db
    .select({
      id: studySessions.id,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      deckId: decks.id,
      deckTitle: decks.title,
      mode: studySessions.mode,
      title: studySessions.title,
      state: studySessions.state,
      startedAt: studySessions.startedAt,
      finishedAt: studySessions.finishedAt,
      timeLimitSec: studySessions.timeLimitSec,
      correctCount: studySessions.correctCount,
      totalCount: studySessions.totalCount,
      scoreOn10: studySessions.scoreOn10,
      currentPage: studySessions.currentPage,
      answeredCount: sql<number>`(select count(*) from session_answers sa where sa.session_id = study_sessions.id and sa.chosen_key is not null)`,
    })
    .from(studySessions)
    .innerJoin(user, eq(user.id, studySessions.userId))
    .innerJoin(decks, eq(decks.id, studySessions.deckId))
    .where(where)
    .orderBy(
      sql`(${studySessions.state} = 'in_progress' and ${studySessions.finishedAt} is null) desc`,
      desc(studySessions.startedAt),
    )
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);

  return {
    rows: rows.map((r) => ({
      ...r,
      answeredCount: Number(r.answeredCount),
      scoreOn10: r.scoreOn10 ? Number(r.scoreOn10) : null,
    })),
    total: Number(n),
    page: p,
    pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)),
  };
}

export async function getAdminStudySessionDetail(sessionId: string) {
  if (!uuid.safeParse(sessionId).success) return null;
  const [sess] = await db
    .select({
      id: studySessions.id,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      deckId: decks.id,
      deckTitle: decks.title,
      mode: studySessions.mode,
      title: studySessions.title,
      state: studySessions.state,
      startedAt: studySessions.startedAt,
      finishedAt: studySessions.finishedAt,
      timeLimitSec: studySessions.timeLimitSec,
      correctCount: studySessions.correctCount,
      totalCount: studySessions.totalCount,
      scoreOn10: studySessions.scoreOn10,
      currentPage: studySessions.currentPage,
      questionsPerPage: studySessions.questionsPerPage,
      attemptNumber: studySessions.attemptNumber,
      questionIds: studySessions.questionIds,
    })
    .from(studySessions)
    .innerJoin(user, eq(user.id, studySessions.userId))
    .innerJoin(decks, eq(decks.id, studySessions.deckId))
    .where(eq(studySessions.id, sessionId))
    .limit(1);

  if (!sess) return null;

  const answers = await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, sess.id));
  const ansByQ = new Map(answers.map((a) => [a.questionId, a]));

  const qRows: (typeof questions.$inferSelect)[] = [];
  for (let i = 0; i < sess.questionIds.length; i += CHUNK) {
    const chunk = sess.questionIds.slice(i, i + CHUNK);
    if (chunk.length > 0) {
      qRows.push(...(await db.select().from(questions).where(inArray(questions.id, chunk))));
    }
  }
  const qById = new Map(qRows.map((q) => [q.id, q]));

  const items = sess.questionIds.map((qid, idx) => {
    const q = qById.get(qid);
    const a = ansByQ.get(qid);
    const chosenKey = a?.chosenKey ?? null;
    const correctKeys = q?.correctKeys ?? [];
    const computedCorrect = chosenKey ? correctKeys.includes(chosenKey) : null;
    return {
      slot: a?.slot ?? idx + 1,
      questionId: qid,
      originalNumber: q?.originalNumber ?? idx + 1,
      stem: q?.stem ?? '(Câu hỏi đã bị xoá)',
      options: q?.options ?? [],
      correctKeys,
      chosenKey,
      isCorrect: a?.isCorrect ?? computedCorrect,
      checked: a?.checked ?? false,
      flagged: a?.flagged ?? false,
      answeredAt: a?.answeredAt ?? null,
    };
  });

  return {
    session: {
      ...sess,
      scoreOn10: sess.scoreOn10 ? Number(sess.scoreOn10) : null,
    },
    items,
  };
}

export async function adminForceSubmitSession(actorId: string, sessionId: string) {
  const sid = uuid.parse(sessionId);
  const [s] = await db.select().from(studySessions).where(eq(studySessions.id, sid)).limit(1);
  if (!s) throw new ActionError('Không tìm thấy lượt làm bài.');
  const res = await finishAttempt(s.userId, s.id);
  await recordAuditLog({
    actorId,
    action: 'force_submit_session',
    targetType: 'session',
    targetId: s.id,
    metadata: { userId: s.userId, deckId: s.deckId, scoreOn10: res.scoreOn10 },
  });
  return res;
}

export async function adminExtendSessionTime(actorId: string, sessionId: string, extraMinutes: unknown) {
  const sid = uuid.parse(sessionId);
  const mins = z.number().int().min(1).max(300).parse(extraMinutes);
  const [s] = await db.select().from(studySessions).where(eq(studySessions.id, sid)).limit(1);
  if (!s) throw new ActionError('Không tìm thấy lượt làm bài.');
  if (s.state !== 'in_progress' || s.finishedAt) {
    throw new ActionError('Lượt làm bài đã kết thúc, không thể cộng thêm giờ.');
  }
  const baseSec = s.timeLimitSec ?? Math.ceil((Date.now() - s.startedAt.getTime()) / 1000);
  const nextSec = baseSec + mins * 60;
  await db.update(studySessions).set({ timeLimitSec: nextSec }).where(eq(studySessions.id, s.id));
  await recordAuditLog({
    actorId,
    action: 'extend_session_time',
    targetType: 'session',
    targetId: s.id,
    metadata: { extraMinutes: mins, newTimeLimitSec: nextSec },
  });
  return { timeLimitSec: nextSec };
}

export async function adminDeleteStudySession(actorId: string, sessionId: string) {
  const sid = uuid.parse(sessionId);
  const [s] = await db.select().from(studySessions).where(eq(studySessions.id, sid)).limit(1);
  if (!s) throw new ActionError('Không tìm thấy lượt làm bài.');
  await db.delete(studySessions).where(eq(studySessions.id, s.id));
  await recordAuditLog({
    actorId,
    action: 'delete_study_session',
    targetType: 'session',
    targetId: s.id,
    metadata: { userId: s.userId, deckId: s.deckId, mode: s.mode },
  });
}

// ---------------------------------------------------------------------------------------
// Full Deck, Chapter & Question Administration + DOCX Export
// ---------------------------------------------------------------------------------------

const adminUpdateDeckSchema = z.object({
  title: z.string().trim().min(1, 'Tên bộ đề không được để trống.').max(200).optional(),
  subject: z.string().trim().max(120).nullable().optional(),
  status: z.enum(['draft', 'ready']).optional(),
  visibility: z.enum(['private', 'public']).optional(),
});

export async function adminUpdateDeck(actorId: string, deckId: string, raw: unknown) {
  const did = uuid.parse(deckId);
  const input = adminUpdateDeckSchema.parse(raw);
  const [deck] = await db.select().from(decks).where(eq(decks.id, did)).limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');

  await db
    .update(decks)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.subject !== undefined ? { subject: input.subject || null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      updatedAt: new Date(),
    })
    .where(eq(decks.id, deck.id));

  await recordAuditLog({
    actorId,
    action: 'update_deck',
    targetType: 'deck',
    targetId: deck.id,
    metadata: {
      before: { title: deck.title, subject: deck.subject, status: deck.status, visibility: deck.visibility },
      after: input,
    },
  });
}

export async function adminTransferDeck(actorId: string, deckId: string, newOwnerEmail: unknown) {
  const did = uuid.parse(deckId);
  const email = z.string().trim().toLowerCase().email('Email người nhận không hợp lệ.').parse(newOwnerEmail);
  const [deck] = await db.select().from(decks).where(eq(decks.id, did)).limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');
  const [recipient] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (!recipient) throw new ActionError(`Không tìm thấy tài khoản nào có email "${email}".`);

  await db.update(decks).set({ ownerId: recipient.id, updatedAt: new Date() }).where(eq(decks.id, deck.id));
  await recordAuditLog({
    actorId,
    action: 'transfer_deck',
    targetType: 'deck',
    targetId: deck.id,
    metadata: { previousOwnerId: deck.ownerId, newOwnerId: recipient.id, newOwnerEmail: recipient.email },
  });
  return { ownerId: recipient.id, ownerName: recipient.name, ownerEmail: recipient.email };
}

export async function adminCloneDeck(actorId: string, deckId: string, targetOwnerEmail?: unknown) {
  const did = uuid.parse(deckId);
  const [deck] = await db.select().from(decks).where(eq(decks.id, did)).limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');

  let targetOwnerId = actorId;
  if (typeof targetOwnerEmail === 'string' && targetOwnerEmail.trim()) {
    const email = z.string().trim().toLowerCase().email('Email không hợp lệ.').parse(targetOwnerEmail);
    const [recipient] = await db.select().from(user).where(eq(user.email, email)).limit(1);
    if (!recipient) throw new ActionError(`Không tìm thấy người dùng "${email}".`);
    targetOwnerId = recipient.id;
  }

  const chapterRows = await db
    .select()
    .from(chapters)
    .where(eq(chapters.deckId, deck.id))
    .orderBy(asc(chapters.orderIndex));
  const questionRows = await db
    .select()
    .from(questions)
    .where(eq(questions.deckId, deck.id))
    .orderBy(asc(questions.orderIndex));

  const newDeckId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(decks)
      .values({
        ownerId: targetOwnerId,
        title: `${deck.title} (Bản sao)`,
        subject: deck.subject,
        status: deck.status,
        visibility: 'private',
        sourceFiles: deck.sourceFiles,
        parseSummary: deck.parseSummary,
        questionCount: deck.questionCount,
      })
      .returning({ id: decks.id });

    const chMap = new Map<string, string>();
    for (const ch of chapterRows) {
      const newChId = randomUUID();
      chMap.set(ch.id, newChId);
      await tx.insert(chapters).values({
        id: newChId,
        deckId: created.id,
        title: ch.title,
        orderIndex: ch.orderIndex,
        verified: ch.verified,
        expectedCount: ch.expectedCount,
        detectedFrom: ch.detectedFrom,
      });
    }

    const clonedQs = questionRows
      .filter((q) => chMap.has(q.chapterId))
      .map((q) => ({
        deckId: created.id,
        chapterId: chMap.get(q.chapterId)!,
        orderIndex: q.orderIndex,
        originalNumber: q.originalNumber,
        stem: q.stem,
        options: q.options,
        correctKeys: q.correctKeys,
        noShuffle: q.noShuffle,
        confidence: q.confidence,
        detectionReason: q.detectionReason,
        issues: q.issues,
        source: q.source,
        sourceFile: q.sourceFile,
        editedByUser: q.editedByUser,
        excluded: q.excluded,
      }));

    for (let i = 0; i < clonedQs.length; i += CHUNK) {
      await tx.insert(questions).values(clonedQs.slice(i, i + CHUNK));
    }

    return created.id;
  });

  await recordAuditLog({
    actorId,
    action: 'clone_deck',
    targetType: 'deck',
    targetId: newDeckId,
    metadata: { sourceDeckId: deck.id, targetOwnerId },
  });
  return { deckId: newDeckId };
}

const adminQuestionSchema = z.object({
  stem: z.string().trim().min(1, 'Nội dung câu hỏi không được để trống.').max(10_000),
  options: z
    .array(
      z.object({
        key: z.string().regex(/^[A-H]$/),
        text: z.string().trim().min(1, 'Phương án không được để trống.').max(4000),
      }),
    )
    .min(2, 'Cần ít nhất 2 phương án.')
    .max(8),
  correctKeys: z.array(z.string().regex(/^[A-H]$/)).min(1, 'Chọn ít nhất 1 đáp án đúng.').max(8),
  excluded: z.boolean().optional(),
});

async function refreshDeckQuestionCount(deckId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(questions)
    .where(and(eq(questions.deckId, deckId), eq(questions.excluded, false)));
  await db.update(decks).set({ questionCount: Number(n), updatedAt: new Date() }).where(eq(decks.id, deckId));
}

export async function adminUpdateQuestion(actorId: string, questionId: string, raw: unknown) {
  const qid = uuid.parse(questionId);
  const input = adminQuestionSchema.parse(raw);
  const [existing] = await db.select().from(questions).where(eq(questions.id, qid)).limit(1);
  if (!existing) throw new ActionError('Không tìm thấy câu hỏi.');

  const uniqueKeys = [...new Set(input.correctKeys)].sort();
  if (!uniqueKeys.every((k) => input.options.some((o) => o.key === k))) {
    throw new ActionError('Đáp án đúng phải nằm trong danh sách các phương án.');
  }

  await db
    .update(questions)
    .set({
      stem: input.stem,
      options: input.options,
      correctKeys: uniqueKeys,
      confidence: 'high',
      detectionReason: MANUAL_REASON,
      editedByUser: true,
      ...(input.excluded !== undefined ? { excluded: input.excluded } : {}),
      updatedAt: new Date(),
    })
    .where(eq(questions.id, existing.id));

  await recomputeDeckIssues(existing.deckId);
  await regradeQuestion(existing.id, uniqueKeys);
  await refreshDeckQuestionCount(existing.deckId);

  await recordAuditLog({
    actorId,
    action: 'update_question',
    targetType: 'question',
    targetId: existing.id,
    metadata: { deckId: existing.deckId, originalNumber: existing.originalNumber, correctKeys: uniqueKeys },
  });
}

export async function adminCreateQuestion(actorId: string, deckId: string, chapterId: string, raw: unknown) {
  const did = uuid.parse(deckId);
  const cid = uuid.parse(chapterId);
  const input = adminQuestionSchema.parse(raw);

  const [ch] = await db
    .select()
    .from(chapters)
    .where(and(eq(chapters.id, cid), eq(chapters.deckId, did)))
    .limit(1);
  if (!ch) throw new ActionError('Không tìm thấy chương của bộ đề.');

  const uniqueKeys = [...new Set(input.correctKeys)].sort();
  if (!uniqueKeys.every((k) => input.options.some((o) => o.key === k))) {
    throw new ActionError('Đáp án đúng phải nằm trong danh sách các phương án.');
  }

  const [{ nextOrder, nextNum }] = await db
    .select({
      nextOrder: sql<number>`coalesce(max(${questions.orderIndex}), -1) + 1`,
      nextNum: sql<number>`coalesce(max(${questions.originalNumber}), 0) + 1`,
    })
    .from(questions)
    .where(eq(questions.deckId, did));

  const [created] = await db
    .insert(questions)
    .values({
      deckId: did,
      chapterId: cid,
      orderIndex: Number(nextOrder),
      originalNumber: Number(nextNum),
      stem: input.stem,
      options: input.options,
      correctKeys: uniqueKeys,
      confidence: 'high',
      detectionReason: MANUAL_REASON,
      editedByUser: true,
      excluded: input.excluded ?? false,
    })
    .returning({ id: questions.id });

  await recomputeDeckIssues(did);
  await refreshDeckQuestionCount(did);

  await recordAuditLog({
    actorId,
    action: 'create_question',
    targetType: 'question',
    targetId: created.id,
    metadata: { deckId: did, chapterId: cid },
  });
  return { questionId: created.id };
}

export async function adminDeleteQuestion(actorId: string, questionId: string) {
  const qid = uuid.parse(questionId);
  const [existing] = await db.select().from(questions).where(eq(questions.id, qid)).limit(1);
  if (!existing) throw new ActionError('Không tìm thấy câu hỏi.');

  await db.delete(questions).where(eq(questions.id, existing.id));
  await recomputeDeckIssues(existing.deckId);
  await refreshDeckQuestionCount(existing.deckId);

  await recordAuditLog({
    actorId,
    action: 'delete_question',
    targetType: 'question',
    targetId: existing.id,
    metadata: { deckId: existing.deckId, originalNumber: existing.originalNumber },
  });
}

export async function adminRenameChapter(actorId: string, chapterId: string, title: unknown) {
  const cid = uuid.parse(chapterId);
  const cleanTitle = z.string().trim().min(1, 'Tên chương không được để trống.').max(200).parse(title);
  const [ch] = await db.select().from(chapters).where(eq(chapters.id, cid)).limit(1);
  if (!ch) throw new ActionError('Không tìm thấy chương.');
  await db.update(chapters).set({ title: cleanTitle }).where(eq(chapters.id, ch.id));
  await recordAuditLog({
    actorId,
    action: 'rename_chapter',
    targetType: 'deck',
    targetId: ch.deckId,
    metadata: { chapterId: ch.id, before: ch.title, after: cleanTitle },
  });
}

export async function adminBulkResolveReports(
  actorId: string,
  reportIds: unknown,
  status: 'resolved' | 'dismissed',
) {
  const ids = z.array(uuid).min(1).max(200).parse(reportIds);
  await db
    .update(questionReports)
    .set({ status, resolvedAt: new Date() })
    .where(inArray(questionReports.id, ids));
  await recordAuditLog({
    actorId,
    action: `bulk_${status}_reports`,
    targetType: 'report',
    metadata: { count: ids.length, reportIds: ids },
  });
  return { updated: ids.length };
}

/** Exports any deck as a clean .docx buffer with yellow-highlighted correct answers. */
export async function buildDeckDocxBuffer(deckId: string): Promise<{ buffer: Buffer; filename: string }> {
  const did = uuid.parse(deckId);
  const [deck] = await db.select().from(decks).where(eq(decks.id, did)).limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');

  const chapterRows = await db
    .select()
    .from(chapters)
    .where(eq(chapters.deckId, deck.id))
    .orderBy(asc(chapters.orderIndex));
  const questionRows = await db
    .select()
    .from(questions)
    .where(and(eq(questions.deckId, deck.id), eq(questions.excluded, false)))
    .orderBy(asc(questions.orderIndex));

  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 200 },
      children: [new TextRun({ text: deck.title, bold: true, size: 28, font: 'Times New Roman' })],
    }),
  ];

  const byChapter = new Map<string, typeof questionRows>();
  for (const q of questionRows) {
    const arr = byChapter.get(q.chapterId) ?? [];
    arr.push(q);
    byChapter.set(q.chapterId, arr);
  }

  for (const ch of chapterRows) {
    const qs = byChapter.get(ch.id) ?? [];
    if (qs.length === 0) continue;
    if (chapterRows.length > 1) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 240, after: 120 },
          children: [new TextRun({ text: ch.title, bold: true, size: 26, font: 'Times New Roman' })],
        }),
      );
    }
    for (const q of qs) {
      const num = q.originalNumber ?? q.orderIndex + 1;
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 60 },
          children: [
            new TextRun({ text: `Câu ${num}. `, bold: true, color: 'C00000', size: 24, font: 'Times New Roman' }),
            new TextRun({ text: q.stem, size: 24, font: 'Times New Roman' }),
          ],
        }),
      );
      for (const opt of q.options) {
        const isCorrect = q.correctKeys.includes(opt.key);
        children.push(
          new Paragraph({
            spacing: { before: 20, after: 20 },
            children: [
              new TextRun({
                text: `${opt.key}. ${opt.text}`,
                highlight: isCorrect ? 'yellow' : undefined,
                bold: isCorrect ? true : undefined,
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
        );
      }
    }
  }

  const doc = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(doc);
  const safeSlug =
    deck.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'bo-de';
  return { buffer, filename: `${safeSlug}.docx` };
}
