import { randomBytes } from 'node:crypto';
import { and, count, desc, eq, gte, ilike, or, sql, type SQL } from 'drizzle-orm';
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
} from '@/lib/db/schema';
import { SETTING_DEFAULTS, getAllSettings, setSetting, type AppSettingsShape } from '@/lib/settings';

export const PAGE_SIZE = 20;

/** Structured audit line for every admin write (kept in the server logs). */
export function auditLog(actorId: string, action: string, target: Record<string, unknown> = {}) {
  console.info(JSON.stringify({ event: 'admin', at: new Date().toISOString(), actor: actorId, action, ...target }));
}

const id = z.string().min(1).max(100);
const uuid = z.string().uuid();
const page = z.coerce.number().int().min(1).max(100000).catch(1);

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

// ---------------------------------------------------------------------------------------
// overview
// ---------------------------------------------------------------------------------------

export interface AdminStats {
  users: number;
  newUsers7d: number;
  decks: number;
  questions: number;
  sessions7d: number;
  importSuccessRate: number | null;
  imports: number;
  sessionsPerDay: { date: string; count: number }[];
}

export async function adminStats(now = new Date()): Promise<AdminStats> {
  const since7 = new Date(now.getTime() - 7 * 86_400_000);
  const since14 = new Date(now.getTime() - 14 * 86_400_000);
  const [[u], [nu], [d], [q], [s7], [imp]] = await Promise.all([
    db.select({ n: count() }).from(user),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, since7)),
    db.select({ n: count() }).from(decks),
    db.select({ n: count() }).from(questions),
    db.select({ n: count() }).from(studySessions).where(gte(studySessions.startedAt, since7)),
    db
      .select({ total: count(), ok: sql<number>`count(*) filter (where ${importLogs.success})` })
      .from(importLogs),
  ]);

  const perDay = await db
    .select({
      day: sql<string>`to_char(${studySessions.startedAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      n: count(),
    })
    .from(studySessions)
    .where(gte(studySessions.startedAt, since14))
    .groupBy(sql`1`);
  const byDay = new Map(perDay.map((r) => [r.day, Number(r.n)]));
  const sessionsPerDay: AdminStats['sessionsPerDay'] = [];
  for (let i = 13; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    sessionsPerDay.push({ date, count: byDay.get(date) ?? 0 });
  }

  const total = Number(imp.total);
  return {
    users: Number(u.n),
    newUsers7d: Number(nu.n),
    decks: Number(d.n),
    questions: Number(q.n),
    sessions7d: Number(s7.n),
    imports: total,
    importSuccessRate: total > 0 ? Number(imp.ok) / total : null,
    sessionsPerDay,
  };
}

// ---------------------------------------------------------------------------------------
// users
// ---------------------------------------------------------------------------------------

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
  createdAt: Date;
  deckCount: number;
}

export async function listUsers(opts: { q?: string; page?: unknown }) {
  const p = page.parse(opts.page);
  const term = opts.q?.trim();
  const where: SQL | undefined = term
    ? or(ilike(user.email, `%${escapeLike(term)}%`), ilike(user.name, `%${escapeLike(term)}%`))
    : undefined;

  const [{ n }] = await db.select({ n: count() }).from(user).where(where);
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
      deckCount: sql<number>`(select count(*) from decks d where d.owner_id = "user"."id")`,
    })
    .from(user)
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(PAGE_SIZE)
    .offset((p - 1) * PAGE_SIZE);

  return {
    rows: rows.map(
      (r): AdminUserRow => ({
        ...r,
        role: r.role ?? 'user',
        banned: !!r.banned,
        deckCount: Number(r.deckCount),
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
  auditLog(actorId, 'set_role', { target: target.id, role: newRole });
  return { role: newRole };
}

export async function banUser(actorId: string, userId: string, reason: unknown) {
  const why = z.string().trim().max(300).optional().parse(reason);
  const target = await loadUser(userId);
  if (target.id === actorId) throw new ActionError('Bạn không thể tự khoá tài khoản của mình.');
  if (target.role === 'admin' && (await countActiveAdmins()) <= 1) {
    throw new ActionError('Không thể khoá admin cuối cùng của hệ thống.');
  }
  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ banned: true, banReason: why || null, banExpires: null })
      .where(eq(user.id, target.id));
    await tx.delete(session).where(eq(session.userId, target.id)); // sign them out everywhere
  });
  auditLog(actorId, 'ban_user', { target: target.id, reason: why });
}

export async function unbanUser(actorId: string, userId: string) {
  const target = await loadUser(userId);
  await db.update(user).set({ banned: false, banReason: null, banExpires: null }).where(eq(user.id, target.id));
  auditLog(actorId, 'unban_user', { target: target.id });
}

/** Sets a random temporary password (shown once to the admin) and signs the user out everywhere. */
export async function resetUserPassword(actorId: string, userId: string) {
  const target = await loadUser(userId);
  const temp = randomBytes(9).toString('base64url'); // 12 chars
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
  auditLog(actorId, 'reset_password', { target: target.id });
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
  auditLog(actorId, 'delete_user', { target: target.id, email: target.email });
}

// ---------------------------------------------------------------------------------------
// decks
// ---------------------------------------------------------------------------------------

export interface AdminDeckRow {
  id: string;
  title: string;
  ownerName: string;
  ownerEmail: string;
  questionCount: number;
  status: 'draft' | 'ready';
  visibility: 'private' | 'public';
  createdAt: Date;
}

export async function listDecks(opts: { q?: string; page?: unknown }) {
  const p = page.parse(opts.page);
  const term = opts.q?.trim();
  const where = term
    ? or(
        ilike(decks.title, `%${escapeLike(term)}%`),
        ilike(user.email, `%${escapeLike(term)}%`),
        ilike(user.name, `%${escapeLike(term)}%`),
      )
    : undefined;
  const [{ n }] = await db
    .select({ n: count() })
    .from(decks)
    .innerJoin(user, eq(user.id, decks.ownerId))
    .where(where);
  const rows = await db
    .select({
      id: decks.id,
      title: decks.title,
      ownerName: user.name,
      ownerEmail: user.email,
      questionCount: decks.questionCount,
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
  return { rows: rows as AdminDeckRow[], total: Number(n), page: p, pageCount: Math.max(1, Math.ceil(Number(n) / PAGE_SIZE)) };
}

export async function getDeckDetail(deckId: string) {
  const [deck] = await db
    .select({
      id: decks.id,
      title: decks.title,
      subject: decks.subject,
      status: decks.status,
      visibility: decks.visibility,
      parseSummary: decks.parseSummary,
      sourceFiles: decks.sourceFiles,
      questionCount: decks.questionCount,
      createdAt: decks.createdAt,
      ownerName: user.name,
      ownerEmail: user.email,
    })
    .from(decks)
    .innerJoin(user, eq(user.id, decks.ownerId))
    .where(eq(decks.id, uuid.parse(deckId)))
    .limit(1);
  if (!deck) return null;
  const chapterRows = await db
    .select({
      id: chapters.id,
      title: chapters.title,
      n: sql<number>`(select count(*) from questions q where q.chapter_id = chapters.id)`,
    })
    .from(chapters)
    .where(eq(chapters.deckId, deck.id))
    .orderBy(chapters.orderIndex);
  return { deck, chapters: chapterRows.map((c) => ({ ...c, n: Number(c.n) })) };
}

export async function adminDeleteDeck(actorId: string, deckId: string) {
  const [deck] = await db.select({ id: decks.id, title: decks.title }).from(decks).where(eq(decks.id, uuid.parse(deckId))).limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');
  await db.delete(decks).where(eq(decks.id, deck.id));
  auditLog(actorId, 'delete_deck', { target: deck.id, title: deck.title });
}

// ---------------------------------------------------------------------------------------
// reports / import logs / settings
// ---------------------------------------------------------------------------------------

export async function listAllReports(opts: { status?: 'open' | 'resolved' | 'dismissed'; page?: unknown }) {
  const p = page.parse(opts.page);
  const where = opts.status ? eq(questionReports.status, opts.status) : undefined;
  const [{ n }] = await db.select({ n: count() }).from(questionReports).where(where);
  const rows = await db
    .select({
      id: questionReports.id,
      reason: questionReports.reason,
      note: questionReports.note,
      status: questionReports.status,
      createdAt: questionReports.createdAt,
      reporterEmail: sql<string>`(select u.email from "user" u where u.id = question_reports.reporter_id)`,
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

export async function listImportLogs(opts: { filter?: ImportLogFilter; page?: unknown }) {
  const p = page.parse(opts.page);
  const filter = opts.filter ?? 'all';
  let where: SQL | undefined;
  if (filter === 'failed') where = eq(importLogs.success, false);
  if (filter === 'many-errors') {
    // more than 10 % of the questions have an error-level problem (counted from the stored issue counts)
    where = sql`${importLogs.success} and coalesce((${importLogs.stats}->>'questions')::numeric, 0) > 0
      and (
        coalesce((${importLogs.stats}->'issueCounts'->>'NO_ANSWER')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'MULTIPLE_ANSWERS')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'TOO_FEW_OPTIONS')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'DUPLICATE_OPTION_LETTER')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'EMPTY_STEM')::numeric, 0)
        + coalesce((${importLogs.stats}->'issueCounts'->>'ANSWER_KEY_CONFLICT')::numeric, 0)
      ) > 0.1 * (${importLogs.stats}->>'questions')::numeric`;
  }
  const [{ n }] = await db.select({ n: count() }).from(importLogs).where(where);
  const rows = await db
    .select({
      id: importLogs.id,
      createdAt: importLogs.createdAt,
      success: importLogs.success,
      durationMs: importLogs.durationMs,
      fileNames: importLogs.fileNames,
      stats: importLogs.stats,
      errorMessage: importLogs.errorMessage,
      userEmail: user.email,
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
});

export async function updateSettings(actorId: string, raw: unknown): Promise<AppSettingsShape> {
  const input = settingsSchema.parse(raw);
  for (const key of Object.keys(SETTING_DEFAULTS) as (keyof AppSettingsShape)[]) {
    await setSetting(key, input[key] as never);
  }
  auditLog(actorId, 'update_settings', { settings: input });
  return getAllSettings();
}

