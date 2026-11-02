import Link from 'next/link';
import { BookOpenCheck, FileUp, Library } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UserMenu } from '@/components/user-menu';

export function AppHeader({
  user,
}: {
  user: { name: string; email: string; isAdmin: boolean };
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex items-center gap-1 sm:gap-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-lg font-bold text-blue-600"
            aria-label="ÔnNhanh — trang chủ"
          >
            <BookOpenCheck className="size-6" aria-hidden />
            <span className="hidden sm:inline">ÔnNhanh</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm font-medium">
            <Button asChild variant="ghost" className="h-10 px-3">
              <Link href="/dashboard">
                <Library aria-hidden className="sm:hidden" />
                <span className="hidden sm:inline">Bộ đề của tôi</span>
                <span className="sm:hidden">Bộ đề</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" className="h-10 px-3">
              <Link href="/import">
                <FileUp aria-hidden className="sm:hidden" />
                <span className="hidden sm:inline">Tải đề mới</span>
                <span className="sm:hidden">Tải đề</span>
              </Link>
            </Button>
          </nav>
        </div>
        <UserMenu name={user.name} email={user.email} isAdmin={user.isAdmin} />
      </div>
    </header>
  );
}
