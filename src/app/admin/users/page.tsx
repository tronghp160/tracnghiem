import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager, SearchForm } from '@/components/admin/pager';
import { UsersTable } from '@/components/admin/users-table';
import { listUsers } from '@/lib/services/admin-service';
import { requireAdmin } from '@/lib/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Người dùng' };
export const dynamic = 'force-dynamic';

function FilterPill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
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
  return s ? `/admin/users?${s}` : '/admin/users';
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; status?: string; sort?: string; page?: string }>;
}) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const role = sp.role === 'admin' || sp.role === 'user' ? sp.role : undefined;
  const status = sp.status === 'active' || sp.status === 'banned' ? sp.status : undefined;
  const sort = sp.sort === 'active' || sp.sort === 'decks' || sp.sort === 'sessions' ? sp.sort : undefined;

  const data = await listUsers({ q: sp.q, role, status, sort, page: sp.page });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Người dùng</h1>
          <p className="text-sm text-slate-600">
            Quản lý toàn diện tài khoản, quyền hạn, thiết bị đăng nhập, lịch sử thi và đóng vai kiểm tra trực tiếp.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SearchForm action="/admin/users" q={sp.q} placeholder="Tìm theo email, họ tên hoặc ID" />
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterPill href={buildUrl({ q: sp.q, status, sort })} active={!role}>
            Tất cả vai trò
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role: 'admin', status, sort })} active={role === 'admin'}>
            Admin
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role: 'user', status, sort })} active={role === 'user'}>
            Người dùng
          </FilterPill>
          <span className="mx-1 text-slate-300">|</span>
          <FilterPill href={buildUrl({ q: sp.q, role, sort })} active={!status}>
            Mọi trạng thái
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role, status: 'active', sort })} active={status === 'active'}>
            Hoạt động
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role, status: 'banned', sort })} active={status === 'banned'}>
            Đã khoá
          </FilterPill>
          <span className="mx-1 text-slate-300">|</span>
          <FilterPill href={buildUrl({ q: sp.q, role, status })} active={!sort}>
            Mới nhất
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role, status, sort: 'active' })} active={sort === 'active'}>
            Vừa hoạt động
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role, status, sort: 'sessions' })} active={sort === 'sessions'}>
            Nhiều lượt thi
          </FilterPill>
          <FilterPill href={buildUrl({ q: sp.q, role, status, sort: 'decks' })} active={sort === 'decks'}>
            Nhiều bộ đề
          </FilterPill>
        </div>
      </div>

      <UsersTable
        currentUserId={admin.id}
        rows={data.rows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          emailVerified: r.emailVerified,
          role: r.role,
          banned: r.banned,
          banReason: r.banReason,
          banExpires: r.banExpires ? r.banExpires.toISOString() : null,
          deckCount: r.deckCount,
          sessionCount: r.sessionCount,
          activeDeviceCount: r.activeDeviceCount,
          avgScoreOn10: r.avgScoreOn10,
          lastActiveAt: r.lastActiveAt ? r.lastActiveAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        }))}
      />
      <Pager
        basePath="/admin/users"
        params={{ q: sp.q, role, status, sort }}
        page={data.page}
        pageCount={data.pageCount}
        total={data.total}
      />
    </>
  );
}
