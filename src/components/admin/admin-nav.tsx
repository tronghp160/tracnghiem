'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, BarChart3, Flag, Library, ScrollText, Settings, ShieldAlert, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const ITEMS = [
  { href: '/admin', label: 'Tổng quan', icon: BarChart3, exact: true },
  { href: '/admin/users', label: 'Người dùng', icon: Users },
  { href: '/admin/sessions', label: 'Phòng thi & Lượt làm', icon: Activity, badgeKey: 'activeExams' as const },
  { href: '/admin/decks', label: 'Bộ đề', icon: Library },
  { href: '/admin/reports', label: 'Báo lỗi', icon: Flag, badgeKey: 'openReports' as const },
  { href: '/admin/import-logs', label: 'Nhật ký import', icon: ScrollText },
  { href: '/admin/audit-logs', label: 'Nhật ký quản trị', icon: ShieldAlert },
  { href: '/admin/settings', label: 'Cài đặt', icon: Settings },
];

export function AdminNav({
  openReports = 0,
  activeExams = 0,
}: {
  openReports?: number;
  activeExams?: number;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Quản trị" className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        const count =
          item.badgeKey === 'openReports'
            ? openReports
            : item.badgeKey === 'activeExams'
              ? activeExams
              : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-11 shrink-0 items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
              active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200',
            )}
          >
            <span className="flex items-center gap-2">
              <item.icon className="size-4 shrink-0" aria-hidden /> {item.label}
            </span>
            {count > 0 ? (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                  active
                    ? 'bg-white/20 text-white'
                    : item.badgeKey === 'openReports'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800',
                )}
              >
                {count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
