import type { Metadata } from 'next';
import Link from 'next/link';
import { DecksTable } from '@/components/admin/decks-table';
import { Pager, SearchForm } from '@/components/admin/pager';
import { listDecks } from '@/lib/services/admin-service';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Bộ đề' };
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
  return s ? `/admin/decks?${s}` : '/admin/decks';
}

export default async function AdminDecksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; visibility?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status === 'ready' || sp.status === 'draft' ? sp.status : undefined;
  const visibility = sp.visibility === 'public' || sp.visibility === 'private' ? sp.visibility : undefined;
  const data = await listDecks({ q: sp.q, status, visibility, page: sp.page });

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Bộ đề</h1>
        <p className="text-sm text-slate-600">
          Quản trị toàn bộ bộ đề của người dùng: chỉnh sửa câu hỏi, đổi công khai/riêng tư, chuyển chủ sở hữu, nhân bản hoặc xuất file Word.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SearchForm action="/admin/decks" q={sp.q} placeholder="Tìm theo tên bộ đề, môn học hoặc chủ sở hữu" />
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill href={buildUrl({ q: sp.q, visibility })} active={!status}>
            Mọi trạng thái
          </Pill>
          <Pill href={buildUrl({ q: sp.q, status: 'ready', visibility })} active={status === 'ready'}>
            Sẵn sàng
          </Pill>
          <Pill href={buildUrl({ q: sp.q, status: 'draft', visibility })} active={status === 'draft'}>
            Nháp
          </Pill>
          <span className="mx-1 text-slate-300">|</span>
          <Pill href={buildUrl({ q: sp.q, status })} active={!visibility}>
            Mọi hiển thị
          </Pill>
          <Pill href={buildUrl({ q: sp.q, status, visibility: 'public' })} active={visibility === 'public'}>
            Công khai
          </Pill>
          <Pill href={buildUrl({ q: sp.q, status, visibility: 'private' })} active={visibility === 'private'}>
            Riêng tư
          </Pill>
        </div>
      </div>

      <DecksTable
        rows={data.rows.map((d) => ({
          id: d.id,
          title: d.title,
          subject: d.subject,
          ownerId: d.ownerId,
          ownerName: d.ownerName,
          ownerEmail: d.ownerEmail,
          questionCount: d.questionCount,
          attemptCount: d.attemptCount,
          openReportCount: d.openReportCount,
          status: d.status,
          visibility: d.visibility,
          createdAt: d.createdAt.toISOString(),
        }))}
      />
      <Pager
        basePath="/admin/decks"
        params={{ q: sp.q, status, visibility }}
        page={data.page}
        pageCount={data.pageCount}
        total={data.total}
      />
    </>
  );
}
