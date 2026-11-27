import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  FileUp,
  Flag,
  HelpCircle,
  MonitorSmartphone,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { adminStats, getAdminLeaderboards, getLiveActivityFeed } from '@/lib/services/admin-service';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Tổng quan 360°' };
export const dynamic = 'force-dynamic';

function Stat({
  label,
  value,
  hint,
  testId,
  href,
  icon: Icon,
  highlight = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  testId?: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex h-full flex-col justify-between rounded-2xl border bg-white p-4 transition-shadow',
        highlight && 'border-amber-300 bg-amber-50/40',
      )}
      data-testid={testId}
    >
      <div className="flex items-center justify-between gap-2 text-slate-600">
        <p className="text-sm font-medium">{label}</p>
        <Icon className={cn('size-4 shrink-0', highlight ? 'text-amber-600' : 'text-slate-400')} aria-hidden />
      </div>
      <div className="mt-2">
        <p className="text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          {hint ? <p className="text-xs text-slate-600">{hint}</p> : <span />}
          {href ? (
            <Link href={href} className="shrink-0 text-xs font-medium text-blue-700 hover:underline">
              Mở →
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const TONE_BADGE = {
  blue: 'bg-blue-100 text-blue-800',
  green: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  purple: 'bg-purple-100 text-purple-800',
  slate: 'bg-slate-100 text-slate-700',
} as const;

const KIND_LABEL = {
  register: 'Đăng ký',
  login: 'Đăng nhập',
  exam_start: 'Đang làm bài',
  exam_finish: 'Nộp bài',
  import: 'Import đề',
  report: 'Báo lỗi',
  admin: 'Admin',
} as const;

export default async function AdminHomePage() {
  const [s, feed, boards] = await Promise.all([
    adminStats(),
    getLiveActivityFeed(25),
    getAdminLeaderboards(),
  ]);
  const max = Math.max(1, ...s.sessionsPerDay.map((d) => d.count));
  const rate = s.importSuccessRate === null ? '—' : `${Math.round(s.importSuccessRate * 100)}%`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Tổng quan</h1>
          <p className="text-sm text-slate-600">
             Trung tâm giám sát thời gian thực toàn bộ người dùng, phòng thi, bộ đề và hoạt động hệ thống.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href="/admin/sessions?state=in_progress"
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
            {s.activeExamsNow} bài đang làm trực tiếp
          </Link>
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            <MonitorSmartphone className="size-3.5" aria-hidden />
            {s.activeLoginSessions} phiên thiết bị đang mở
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat
          testId="stat-users"
          label="Tổng người dùng"
          value={s.users}
          hint={`${s.activeUsers24h} hoạt động trong 24h qua`}
          href="/admin/users"
          icon={Users}
        />
        <Stat
          testId="stat-new-users"
          label="Người dùng mới (7 ngày)"
          value={s.newUsers7d}
          hint="Tài khoản đăng ký tuần này"
          href="/admin/users"
          icon={UserPlus}
        />
        <Stat
          label="Đang làm bài ngay lúc này"
          value={s.activeExamsNow}
          hint={`${s.activeLoginSessions} thiết bị còn phiên đăng nhập`}
          href="/admin/sessions?state=in_progress"
          icon={Activity}
          highlight={s.activeExamsNow > 0}
        />
        <Stat
          testId="stat-decks"
          label="Tổng bộ đề"
          value={s.decks}
          hint={`${s.publicDecks} công khai · ${s.privateDecks} riêng tư · ${s.draftDecks} nháp`}
          href="/admin/decks"
          icon={BookOpen}
        />
        <Stat
          testId="stat-questions"
          label="Tổng câu hỏi"
          value={s.questions}
          hint="Câu hỏi lưu trữ trên toàn hệ thống"
          href="/admin/decks"
          icon={HelpCircle}
        />
        <Stat
          testId="stat-sessions"
          label="Phiên học (7 ngày)"
          value={s.sessions7d}
          hint={`Tổng cộng ${s.totalSessions} lượt từ trước tới nay`}
          href="/admin/sessions"
          icon={Activity}
        />
        <Stat
          label="Điểm trung bình hệ thống"
          value={s.avgScoreOn10 === null ? '—' : `${s.avgScoreOn10.toFixed(2)}/10`}
          hint="Tính trên các lượt làm bài đã nộp"
          href="/admin/sessions?state=finished"
          icon={Award}
        />
        <Stat
          testId="stat-imports"
          label="Import thành công"
          value={rate}
          hint={`${s.imports} lần import · ${s.failedImports} lần thất bại`}
          href="/admin/import-logs"
          icon={FileUp}
        />
        <Stat
          label="Báo lỗi cần xử lý"
          value={s.openReports}
          hint={s.openReports > 0 ? 'Bấm để kiểm tra và sửa ngay' : 'Không có báo lỗi tồn đọng'}
          href="/admin/reports"
          icon={s.openReports > 0 ? AlertTriangle : Flag}
          highlight={s.openReports > 0}
        />
      </div>

      <section className="rounded-2xl border bg-white p-4" aria-labelledby="chart-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="chart-title" className="font-semibold">
            Phiên học theo ngày (14 ngày gần nhất)
          </h2>
          <span className="text-xs text-slate-500">Đỉnh ngày: {max} phiên</span>
        </div>
        <div
          className="flex h-40 items-end gap-1"
          role="img"
          aria-label={`Biểu đồ cột số phiên học mỗi ngày, cao nhất ${max} phiên`}
        >
          {s.dailyTrends.map((d) => (
            <div
              key={d.date}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
              title={`${d.date}: ${d.count} phiên học · ${d.newUsers} user mới · ${d.imports} import`}
            >
              <span className="text-[10px] tabular-nums text-slate-600">{d.count > 0 ? d.count : ''}</span>
              <div
                className="w-full rounded-t bg-blue-600 transition-colors group-hover:bg-blue-800"
                style={{ height: `${Math.max(3, (d.count / max) * 100)}%`, minHeight: 3 }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-1 text-[10px] text-slate-600">
          {s.dailyTrends.map((d) => (
            <span key={d.date} className="flex-1 text-center">
              {d.date.slice(8)}
            </span>
          ))}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-blue-700">Xem dạng bảng chi tiết 14 ngày</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full max-w-lg text-left text-xs sm:text-sm">
              <thead>
                <tr>
                  <th className="py-1 font-medium">Ngày</th>
                  <th className="py-1 text-right font-medium">Phiên học</th>
                  <th className="py-1 text-right font-medium">User mới</th>
                  <th className="py-1 text-right font-medium">Lượt import</th>
                </tr>
              </thead>
              <tbody>
                {s.dailyTrends.map((d) => (
                  <tr key={d.date} className="border-t">
                    <td className="py-1">{d.date}</td>
                    <td className="py-1 text-right tabular-nums">{d.count}</td>
                    <td className="py-1 text-right tabular-nums">{d.newUsers}</td>
                    <td className="py-1 text-right tabular-nums">{d.imports}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-2xl border bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Dòng sự kiện trực tiếp toàn hệ thống</h2>
            <Link href="/admin/audit-logs" className="text-xs font-medium text-blue-700 hover:underline">
              Nhật ký quản trị →
            </Link>
          </div>
          {feed.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Chưa có hoạt động nào.</p>
          ) : (
            <ul className="divide-y">
              {feed.map((ev) => (
                <li key={ev.id} className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={cn('hover:bg-opacity-100', TONE_BADGE[ev.tone])}>
                        {KIND_LABEL[ev.kind]}
                      </Badge>
                      {ev.actorId ? (
                        <Link href={`/admin/users/${ev.actorId}`} className="font-medium hover:underline">
                          {ev.actorName}
                        </Link>
                      ) : (
                        <span className="font-medium">{ev.actorName}</span>
                      )}
                      <span className="truncate text-xs text-slate-500">({ev.actorEmail})</span>
                    </div>
                    <p className="text-slate-800">
                      {ev.href ? (
                        <Link href={ev.href} className="hover:text-blue-700 hover:underline">
                          {ev.summary}
                        </Link>
                      ) : (
                        ev.summary
                      )}
                    </p>
                    {ev.detail ? <p className="text-xs text-slate-500">{ev.detail}</p> : null}
                  </div>
                  <time className="shrink-0 text-xs tabular-nums text-slate-500">
                    {ev.at.toLocaleString('vi-VN')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border bg-white p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="font-semibold">Người dùng hoạt động tích cực</h2>
              <Link href="/admin/users?sort=sessions" className="text-xs font-medium text-blue-700 hover:underline">
                Xem tất cả
              </Link>
            </div>
            {boards.topUsers.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có dữ liệu.</p>
            ) : (
              <ul className="divide-y text-sm">
                {boards.topUsers.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <Link href={`/admin/users/${u.id}`} className="block truncate font-medium hover:text-blue-700 hover:underline">
                        {u.name}
                      </Link>
                      <span className="block truncate text-xs text-slate-500">{u.email}</span>
                    </div>
                    <div className="shrink-0 text-right text-xs tabular-nums">
                      <span className="block font-semibold text-slate-900">{u.sessionCount} lượt thi</span>
                      <span className="text-slate-500">
                        {u.deckCount} bộ đề · TB {u.avgScore !== null ? `${u.avgScore}/10` : '—'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="font-semibold">Bộ đề được luyện nhiều nhất</h2>
              <Link href="/admin/decks" className="text-xs font-medium text-blue-700 hover:underline">
                Xem tất cả
              </Link>
            </div>
            {boards.topDecks.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có bộ đề nào.</p>
            ) : (
              <ul className="divide-y text-sm">
                {boards.topDecks.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <Link href={`/admin/decks/${d.id}`} className="block truncate font-medium hover:text-blue-700 hover:underline">
                        {d.title}
                      </Link>
                      <span className="block truncate text-xs text-slate-500">
                        {d.ownerEmail} · {d.questionCount} câu
                      </span>
                    </div>
                    <div className="shrink-0 text-right text-xs tabular-nums">
                      <span className="block font-semibold text-slate-900">{d.attemptCount} lượt làm</span>
                      <span className="text-slate-500">
                        TB {d.avgScore !== null ? `${d.avgScore}/10` : '—'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
