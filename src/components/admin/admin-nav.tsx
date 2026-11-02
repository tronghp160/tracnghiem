'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Flag, Library, ScrollText, Settings, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const ITEMS = [
  { href: '/admin', label: 'Tổng quan', icon: BarChart3, exact: true },
  { href: '/admin/users', label: 'Người dùng', icon: Users },
  { href: '/admin/decks', label: 'Bộ đề', icon: Library },
  { href: '/admin/reports', label: 'Báo lỗi', icon: Flag },
  { href: '/admin/import-logs', label: 'Nhật ký import', icon: ScrollText },
  { href: '/admin/settings', label: 'Cài đặt', icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Quản trị" className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
              active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200',
            )}
          >
            <item.icon className="size-4" aria-hidden /> {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
