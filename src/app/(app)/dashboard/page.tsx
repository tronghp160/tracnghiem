import type { Metadata } from 'next';
import { EmptyDashboard } from '@/components/empty-dashboard';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Bộ đề của tôi' };
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const user = await requireUser('/dashboard');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bộ đề của tôi</h1>
        <p className="text-slate-600">Xin chào {user.name}!</p>
      </div>
      <EmptyDashboard />
    </div>
  );
}
