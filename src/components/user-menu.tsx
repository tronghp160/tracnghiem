'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleHelp, Flag, LogOut, Settings, ShieldCheck, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authClient } from '@/lib/auth-client';

export function UserMenu({
  name,
  email,
  isAdmin,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
}) {
  const router = useRouter();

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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2 px-2" aria-label="Menu tài khoản">
          <span className="flex size-8 items-center justify-center rounded-full bg-blue-100 text-blue-700">
            <User className="size-4" aria-hidden />
          </span>
          <span className="hidden max-w-[10rem] truncate text-sm font-medium sm:inline">{name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="space-y-0.5">
          <div className="truncate text-sm font-semibold">{name}</div>
          <div className="truncate text-xs font-normal text-slate-600">{email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="h-10">
          <Link href="/settings">
            <Settings aria-hidden /> Cài đặt
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="h-10">
          <Link href="/reports">
            <Flag aria-hidden /> Báo lỗi nhận được
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="h-10">
          <Link href="/huong-dan">
            <CircleHelp aria-hidden /> Hướng dẫn
          </Link>
        </DropdownMenuItem>
        {isAdmin ? (
          <DropdownMenuItem asChild className="h-10">
            <Link href="/admin">
              <ShieldCheck aria-hidden /> Quản trị
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut} className="h-10 text-red-600 focus:text-red-700">
          <LogOut aria-hidden /> Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
