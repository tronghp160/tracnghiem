import Link from 'next/link';
import { and, count, eq, isNull } from 'drizzle-orm';
import { ShieldCheck } from 'lucide-react';
import { AdminNav } from '@/components/admin/admin-nav';
import { db } from '@/lib/db';
import { questionReports, studySessions } from '@/lib/db/schema';
import { requireAdmin } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [[rep], [ex]] = await Promise.all([
    db.select({ n: count() }).from(questionReports).where(eq(questionReports.status, 'open')),
    db
      .select({ n: count() })
      .from(studySessions)
      .where(and(eq(studySessions.state, 'in_progress'), isNull(studySessions.finishedAt))),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/70">
      <header className="sticky top-0 z-30 border-b bg-slate-900 pt-safe text-white">
        <div className="mx-auto flex h-14 w-full max-w-[1360px] items-center justify-between px-4">
          <Link href="/admin" className="flex items-center gap-2 font-bold">
            <ShieldCheck className="size-5 text-emerald-400" aria-hidden />
            <span>Quản trị ÔnNhanh 360°</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-slate-300 sm:inline">{admin.email}</span>
            <Link href="/dashboard" className="rounded-md bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20">
              Về ứng dụng
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-6">
        <aside className="mb-4 min-w-0 lg:mb-0">
          <div className="lg:sticky lg:top-4">
            <AdminNav openReports={Number(rep.n)} activeExams={Number(ex.n)} />
          </div>
        </aside>
        <main className="min-w-0 space-y-5">{children}</main>
      </div>
    </div>
  );
}
