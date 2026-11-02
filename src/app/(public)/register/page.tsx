import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { RegisterForm } from '@/components/auth/register-form';
import { isGoogleConfigured } from '@/lib/auth';
import { getSession, isBanned, safeNext } from '@/lib/session';
import { getSetting } from '@/lib/settings';

export const metadata: Metadata = { title: 'Đăng ký' };
export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const session = await getSession();
  if (session && !isBanned(session.user)) redirect(next);

  const open = await getSetting('registration_open');

  return (
    <AuthCard
      title="Tạo tài khoản"
      subtitle="Miễn phí. Chỉ mất vài giây."
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link href="/login" className="font-medium text-blue-600 hover:underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      <RegisterForm next={next} googleEnabled={isGoogleConfigured()} closed={!open} />
    </AuthCard>
  );
}
