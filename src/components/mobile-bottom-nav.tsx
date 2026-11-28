'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, FileUp, Library, Settings, Share, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function MobileBottomNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();

  const items = [
    { href: '/dashboard', label: 'Bộ đề', icon: Library, match: (p: string) => p === '/dashboard' || p.startsWith('/decks/') },
    { href: '/import', label: 'Tải đề', icon: FileUp, match: (p: string) => p.startsWith('/import') },
    { href: '/huong-dan', label: 'Hướng dẫn', icon: BookOpen, match: (p: string) => p.startsWith('/huong-dan') },
    { href: '/settings', label: 'Tài khoản', icon: Settings, match: (p: string) => p.startsWith('/settings') },
    ...(isAdmin
      ? [{ href: '/admin', label: 'Quản trị', icon: ShieldCheck, match: (p: string) => p.startsWith('/admin') }]
      : []),
  ];

  return (
    <nav
      aria-label="Điều hướng di động"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe md:hidden print:hidden"
    >
      <div className="mx-auto grid h-14 max-w-lg" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors active:scale-95',
                active ? 'text-blue-700' : 'text-slate-700 hover:text-slate-900',
              )}
            >
              <item.icon className={cn('size-5', active && 'stroke-[2.4]')} aria-hidden />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function subscribeNoop() {
  return () => {};
}

function getIosSafariHintSnapshot(): boolean {
  try {
    if (window.localStorage.getItem('onnhanh:hide-ios-pwa-hint') === '1') return false;
    const ua = window.navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      ('standalone' in window.navigator && (window.navigator as { standalone?: boolean }).standalone === true) ||
      window.matchMedia('(display-mode: standalone)').matches;
    return isIos && !isStandalone;
  } catch {
    return false;
  }
}

/** Gentle hint shown only on iOS Safari browser (hidden automatically once added to Home Screen). */
export function IosPwaInstallHint() {
  const eligible = useSyncExternalStore(subscribeNoop, getIosSafariHintSnapshot, () => false);
  const [dismissed, setDismissed] = useState(false);

  if (!eligible || dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem('onnhanh:hide-ios-pwa-hint', '1');
    } catch {
      // Ignore
    }
  }

  return (
    <div className="border-b border-blue-200 bg-blue-50/90 px-3 py-2 text-xs text-slate-800 md:hidden print:hidden">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 leading-snug">
          <Share className="size-4 shrink-0 text-blue-700" aria-hidden />
          <span>
            <b>Dùng như App:</b> Bấm nút <b>Chia sẻ</b> ở thanh dưới Safari → chọn <b>Thêm vào MH chính</b>.
          </span>
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Đóng gợi ý cài ứng dụng"
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-blue-100"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
