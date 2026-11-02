import Link from 'next/link';
import { BookOpenCheck } from 'lucide-react';
import { getSession, isBanned } from '@/lib/session';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const signedIn = !!session && !isBanned(session.user);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-blue-600">
            <BookOpenCheck className="size-6" aria-hidden /> ÔnNhanh
          </Link>
          <nav className="flex items-center gap-4 text-sm font-medium" aria-label="Điều hướng chính">
            <Link href="/huong-dan" className="py-2 text-slate-600 hover:text-slate-900">
              Hướng dẫn
            </Link>
            {signedIn ? (
              <Link href="/dashboard" className="py-2 text-blue-700 hover:text-blue-900">
                Bộ đề của tôi
              </Link>
            ) : (
              <Link href="/login" className="py-2 text-slate-600 hover:text-slate-900">
                Đăng nhập
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="border-t bg-white py-4 text-center text-xs text-slate-600">
        ÔnNhanh — ôn trắc nghiệm từ file đề cương. File gốc của bạn không bao giờ được tải lên máy chủ.
      </footer>
    </div>
  );
}
