import Link from 'next/link';
import { BookOpenCheck } from 'lucide-react';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-blue-600">
            <BookOpenCheck className="size-6" aria-hidden /> ÔnNhanh
          </Link>
          <nav className="flex items-center gap-4 text-sm font-medium">
            <Link href="/huong-dan" className="text-slate-600 hover:text-slate-900">
              Hướng dẫn
            </Link>
            <Link href="/login" className="text-slate-600 hover:text-slate-900">
              Đăng nhập
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="border-t bg-white py-4 text-center text-xs text-slate-500">
        ÔnNhanh — ôn trắc nghiệm từ file đề cương. File gốc của bạn không bao giờ được tải lên máy
        chủ.
      </footer>
    </div>
  );
}
