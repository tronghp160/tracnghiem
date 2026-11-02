import type { Metadata } from 'next';
import { SettingsAdminForm } from '@/components/admin/settings-form';
import { getAllSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Quản trị — Cài đặt' };
export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const settings = await getAllSettings();
  return (
    <>
      <h1 className="text-2xl font-bold">Cài đặt hệ thống</h1>
      <SettingsAdminForm initial={settings} />
    </>
  );
}
