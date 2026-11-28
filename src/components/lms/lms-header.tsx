'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, Settings, ShieldCheck, LogOut, BookOpenCheck, FileUp, Library } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';

export interface LmsHeaderProps {
  user?: {
    name: string;
    email: string;
    isAdmin?: boolean;
  };
  className?: string;
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ON';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function LmsHeader({ user, className }: LmsHeaderProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  async function signOut() {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          router.push('/login');
          router.refresh();
        },
      },
    });
  }

  const initials = user?.name ? getInitials(user.name) : 'ON';

  return (
    <header
      className={cn(
        'sticky top-0 z-40 flex min-h-[48px] w-full items-center bg-[var(--lms-header,#1E3A5F)] pt-safe text-white shadow-sm md:min-h-[56px]',
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between px-4 sm:px-6">
        {/* Left: Brand + Nav links */}
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-white hover:opacity-90"
            aria-label="ÔnNhanh — Trang chủ"
          >
            <BookOpenCheck className="size-5 md:size-6 text-[#60A5FA]" aria-hidden="true" />
            <span>ÔnNhanh</span>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng chính">
            <Link
              href="/dashboard"
              className="rounded px-3 py-1.5 text-[14px] font-medium text-[var(--lms-header-text-sub,#CBD5E1)] transition-colors hover:bg-white/10 hover:text-white"
            >
              Bộ đề của tôi
            </Link>
            <Link
              href="/import"
              className="rounded px-3 py-1.5 text-[14px] font-medium text-[var(--lms-header-text-sub,#CBD5E1)] transition-colors hover:bg-white/10 hover:text-white"
            >
              Tải đề mới
            </Link>
          </nav>
        </div>

        {/* Right: User Menu or Sign In */}
        <div className="flex items-center gap-2">
          {/* Mobile hamburger menu */}
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="flex size-9 items-center justify-center rounded p-1 text-white hover:bg-white/10 md:hidden"
                aria-label="Mở menu"
              >
                <Menu className="size-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="lms w-64 bg-white p-4 text-[var(--lms-text,#1F2937)]">
              <SheetHeader className="text-left pb-4 border-b border-gray-200">
                <SheetTitle className="text-base font-bold text-[var(--lms-header,#1E3A5F)]">ÔnNhanh</SheetTitle>
              </SheetHeader>
              <nav className="mt-4 flex flex-col gap-1">
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded px-3 py-2 text-sm font-medium hover:bg-gray-100"
                >
                  <Library className="size-4" /> Bộ đề của tôi
                </Link>
                <Link
                  href="/import"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded px-3 py-2 text-sm font-medium hover:bg-gray-100"
                >
                  <FileUp className="size-4" /> Tải đề mới
                </Link>
              </nav>
            </SheetContent>
          </Sheet>

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded p-1 transition-colors hover:bg-white/10 outline-none"
                  aria-label="Menu tài khoản"
                >
                  <span className="hidden max-w-[12rem] truncate text-[14px] font-medium text-white md:inline">
                    {user.name}
                  </span>
                  <span className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-white text-[13px] font-bold text-[var(--lms-header,#1E3A5F)] shadow-sm">
                    {initials}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="lms w-56 rounded-[4px] border border-[#D1D5DB] bg-white p-1 shadow-md">
                <DropdownMenuLabel className="px-3 py-2">
                  <div className="truncate text-sm font-semibold text-gray-900">{user.name}</div>
                  <div className="truncate text-xs font-normal text-gray-500">{user.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-gray-200" />
                <DropdownMenuItem asChild className="rounded-[3px] text-sm hover:bg-gray-100">
                  <Link href="/settings" className="flex items-center gap-2 px-3 py-2">
                    <Settings className="size-4 text-gray-600" /> Cài đặt
                  </Link>
                </DropdownMenuItem>
                {user.isAdmin ? (
                  <DropdownMenuItem asChild className="rounded-[3px] text-sm hover:bg-gray-100">
                    <Link href="/admin" className="flex items-center gap-2 px-3 py-2">
                      <ShieldCheck className="size-4 text-blue-600" /> Quản trị
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator className="bg-gray-200" />
                <DropdownMenuItem
                  onSelect={signOut}
                  className="rounded-[3px] px-3 py-2 text-sm text-red-600 hover:bg-red-50 focus:text-red-700"
                >
                  <span className="flex items-center gap-2">
                    <LogOut className="size-4" /> Đăng xuất
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              href="/login"
              className="rounded bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 md:text-sm"
            >
              Đăng nhập
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
