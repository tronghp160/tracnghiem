import type { Metadata } from 'next';
import { DecksTable } from '@/components/admin/decks-table';
import { Pager, SearchForm } from '@/components/admin/pager';
import { listDecks } from '@/lib/services/admin-service';

export const metadata: Metadata = { title: 'Quản trị — Bộ đề' };
export const dynamic = 'force-dynamic';

export default async function AdminDecksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const data = await listDecks({ q: sp.q, page: sp.page });
  return (
    <>
      <h1 className="text-2xl font-bold">Bộ đề</h1>
      <SearchForm action="/admin/decks" q={sp.q} placeholder="Tìm theo tên bộ đề hoặc chủ sở hữu" />
      <DecksTable
        rows={data.rows.map((d) => ({
          id: d.id,
          title: d.title,
          ownerName: d.ownerName,
          ownerEmail: d.ownerEmail,
          questionCount: d.questionCount,
          status: d.status,
          visibility: d.visibility,
          createdAt: d.createdAt.toISOString(),
        }))}
      />
      <Pager basePath="/admin/decks" params={{ q: sp.q }} page={data.page} pageCount={data.pageCount} total={data.total} />
    </>
  );
}
