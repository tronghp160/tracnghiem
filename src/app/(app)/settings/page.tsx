import type { Metadata } from 'next';
import { SettingsForms } from '@/components/settings-forms';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Cài đặt' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await requireUser('/settings');
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Cài đặt</h1>
      <SettingsForms name={user.name} email={user.email} />
    </div>
  );
}
