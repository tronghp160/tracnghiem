import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AdminNav } from '@/components/admin/admin-nav';
import { requireAdmin } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-slate-900 text-white">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between px-4">
          <div className="flex items-center gap-2 font-bold">
            <ShieldCheck className="size-5" aria-hidden /> Quản trị ÔnNhanh
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-slate-300 sm:inline">{admin.email}</span>
            <Link href="/dashboard" className="font-medium hover:underline">
              Về ứng dụng
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6">
        <aside className="mb-4 lg:mb-0">
          <div className="lg:sticky lg:top-4">
            <AdminNav />
          </div>
        </aside>
        <main className="min-w-0 space-y-4">{children}</main>
      </div>
    </div>
  );
}
