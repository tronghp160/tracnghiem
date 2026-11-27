import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager, SearchForm } from '@/components/admin/pager';
import { SessionsTable } from '@/components/admin/sessions-table';
import { listAdminStudySessions } from '@/lib/services/admin-service';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Giám sát Phòng thi & Lượt làm bài' };
export const dynamic = 'force-dynamic';

function Pill({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors',
        active ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white text-slate-700 hover:border-slate-400',
      )}
    >
      {children}
    </Link>
  );
}

function buildUrl(params: Record<string, string | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `/admin/sessions?${s}` : '/admin/sessions';
}

export default async function AdminSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string; mode?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const state =
    sp.state === 'in_progress' || sp.state === 'finished' || sp.state === 'abandoned' ? sp.state : undefined;
  const mode =
    sp.mode === 'practice' || sp.mode === 'exam' || sp.mode === 'wrong_review' || sp.mode === 'starred'
      ? sp.mode
      : undefined;

  const data = await listAdminStudySessions({ q: sp.q, state, mode, page: sp.page });

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Phòng thi &amp; Lượt làm bài</h1>
        <p className="text-sm text-slate-600">
          Theo dõi thời gian thực ai đang làm đề nào, tiến độ câu trả lời, điểm số, cộng giờ hoặc thu bài trực tiếp.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SearchForm action="/admin/sessions" q={sp.q} placeholder="Tìm theo email, tên sinh viên hoặc tên bộ đề" />
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill href={buildUrl({ q: sp.q, mode })} active={!state}>
            Tất cả trạng thái
          </Pill>
          <Pill href={buildUrl({ q: sp.q, state: 'in_progress', mode })} active={state === 'in_progress'}>
            Đang làm trực tiếp
          </Pill>
          <Pill href={buildUrl({ q: sp.q, state: 'finished', mode })} active={state === 'finished'}>
            Đã nộp bài
          </Pill>
          <Pill href={buildUrl({ q: sp.q, state: 'abandoned', mode })} active={state === 'abandoned'}>
            Đã bỏ dở
          </Pill>
          <span className="mx-1 text-slate-300">|</span>
          <Pill href={buildUrl({ q: sp.q, state })} active={!mode}>
            Mọi chế độ
          </Pill>
          <Pill href={buildUrl({ q: sp.q, state, mode: 'exam' })} active={mode === 'exam'}>
            Thi thử
          </Pill>
          <Pill href={buildUrl({ q: sp.q, state, mode: 'practice' })} active={mode === 'practice'}>
            Luyện tập
          </Pill>
          <Pill href={buildUrl({ q: sp.q, state, mode: 'wrong_review' })} active={mode === 'wrong_review'}>
            Ôn câu sai
          </Pill>
        </div>
      </div>

      <SessionsTable
        rows={data.rows.map((r) => ({
          ...r,
          startedAt: r.startedAt.toISOString(),
          finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
        }))}
      />

      <Pager
        basePath="/admin/sessions"
        params={{ q: sp.q, state, mode }}
        page={data.page}
        pageCount={data.pageCount}
        total={data.total}
      />
    </>
  );
}
