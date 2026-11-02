import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';
import { isGoogleConfigured } from '@/lib/auth';
import { getSession, isBanned, safeNext } from '@/lib/session';

export const metadata: Metadata = { title: 'Đăng nhập' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const session = await getSession();
  if (session && !isBanned(session.user)) redirect(next);

  const initialError =
    sp.error === 'banned'
      ? 'Tài khoản của bạn đã bị khoá. Vui lòng liên hệ quản trị viên.'
      : undefined;

  return (
    <AuthCard
      title="Đăng nhập"
      subtitle="Chào mừng bạn quay lại ÔnNhanh."
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link href="/register" className="font-medium text-blue-600 hover:underline">
            Đăng ký
          </Link>
        </>
      }
    >
      <LoginForm next={next} googleEnabled={isGoogleConfigured()} initialError={initialError} />
    </AuthCard>
  );
}
