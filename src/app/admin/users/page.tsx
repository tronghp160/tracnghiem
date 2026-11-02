import type { Metadata } from 'next';
import { Pager, SearchForm } from '@/components/admin/pager';
import { UsersTable } from '@/components/admin/users-table';
import { listUsers } from '@/lib/services/admin-service';
import { requireAdmin } from '@/lib/session';

export const metadata: Metadata = { title: 'Quản trị — Người dùng' };
export const dynamic = 'force-dynamic';

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const data = await listUsers({ q: sp.q, page: sp.page });
  return (
    <>
      <h1 className="text-2xl font-bold">Người dùng</h1>
      <SearchForm action="/admin/users" q={sp.q} placeholder="Tìm theo email hoặc tên" />
      <UsersTable
        currentUserId={admin.id}
        rows={data.rows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          role: r.role,
          banned: r.banned,
          banReason: r.banReason,
          deckCount: r.deckCount,
          createdAt: r.createdAt.toISOString(),
        }))}
      />
      <Pager basePath="/admin/users" params={{ q: sp.q }} page={data.page} pageCount={data.pageCount} total={data.total} />
    </>
  );
}
