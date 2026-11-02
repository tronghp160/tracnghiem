import type { Metadata } from 'next';
import Link from 'next/link';
import { count, eq } from 'drizzle-orm';
import { ImportWizard } from '@/components/import/import-wizard';
import { getOwnedDeck } from '@/lib/queries/decks';
import { db } from '@/lib/db';
import { decks } from '@/lib/db/schema';
import { requireUser } from '@/lib/session';
import { getSetting } from '@/lib/settings';

export const metadata: Metadata = { title: 'Tải đề mới' };
export const dynamic = 'force-dynamic';

export const maxDuration = 60;

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{ replace?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser(sp.replace ? `/import?replace=${sp.replace}` : '/import');
  const target = sp.replace ? await getOwnedDeck(user.id, sp.replace) : null;
  const [maxFileMb, maxDecks, [{ n }]] = await Promise.all([
    getSetting('max_file_mb'),
    getSetting('max_decks_per_user'),
    db.select({ n: count() }).from(decks).where(eq(decks.ownerId, user.id)),
  ]);

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h1 className="text-2xl font-bold">Tải đề mới</h1>
        <p className="text-slate-600">
          File Word được đọc ngay trên máy bạn.{' '}
          <Link href="/huong-dan" className="text-blue-700 underline underline-offset-2 hover:text-blue-900">
            Đề cương cần có dạng nào?
          </Link>
        </p>
      </div>
      <ImportWizard
        maxFileMb={maxFileMb}
        remainingDecks={Math.max(0, maxDecks - Number(n))}
        replaceTarget={target ? { id: target.id, title: target.title, subject: target.subject } : undefined}
      />
    </div>
  );
}
