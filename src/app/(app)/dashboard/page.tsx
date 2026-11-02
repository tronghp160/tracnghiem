import type { Metadata } from 'next';
import Link from 'next/link';
import { FileUp } from 'lucide-react';
import { DeckCard } from '@/components/deck-card';
import { EmptyDashboard } from '@/components/empty-dashboard';
import { Button } from '@/components/ui/button';
import { listDecksWithProgress } from '@/lib/queries/decks';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Bộ đề của tôi' };
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const user = await requireUser('/dashboard');
  const decks = await listDecksWithProgress(user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Bộ đề của tôi</h1>
          <p className="text-slate-600">Xin chào {user.name}!</p>
        </div>
        {decks.length > 0 ? (
          <Button asChild size="lg" className="h-11">
            <Link href="/import">
              <FileUp aria-hidden /> Tải đề mới
            </Link>
          </Button>
        ) : null}
      </div>

      {decks.length === 0 ? (
        <EmptyDashboard />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((d) => (
            <DeckCard key={d.id} deck={d} />
          ))}
        </div>
      )}
    </div>
  );
}
