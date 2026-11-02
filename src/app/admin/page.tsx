import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Quản trị' };

export default function AdminHomePage() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Tổng quan</h1>
      <p className="text-slate-600">Trang quản trị sẽ được hoàn thiện ở Phase 7.</p>
    </div>
  );
}
