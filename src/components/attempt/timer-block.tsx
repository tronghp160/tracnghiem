'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { LMS_I18N, formatTimer } from '@/lib/i18n/vi';

export interface TimerBlockProps {
  startedAt: string;
  timeLimitSec: number | null;
  serverNow: number;
  onExpire: () => void;
  compact?: boolean;
  className?: string;
}

export function TimerBlock({
  startedAt,
  timeLimitSec,
  serverNow,
  onExpire,
  compact = false,
  className,
}: TimerBlockProps) {
  const startedAtMs = new Date(startedAt).getTime();
  const [offset] = useState(() => serverNow - Date.now());
  const [remaining, setRemaining] = useState(() => {
    if (!timeLimitSec) return 0;
    const now = Date.now() + offset;
    return Math.max(0, Math.floor((startedAtMs + timeLimitSec * 1000 - now) / 1000));
  });

  const warnedRef = useRef(false);
  const expiredRef = useRef(false);

  useEffect(() => {
    if (!timeLimitSec) return;

    const timer = setInterval(() => {
      const now = Date.now() + offset;
      const left = Math.max(0, Math.floor((startedAtMs + timeLimitSec * 1000 - now) / 1000));
      setRemaining(left);

      // Warning when <= 5 minutes (300 seconds)
      if (left <= 300 && left > 0 && !warnedRef.current) {
        warnedRef.current = true;
        toast.warning('Thời gian làm bài còn 5 phút!');
      }

      // Expired
      if (left <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        clearInterval(timer);
        onExpire();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [startedAtMs, timeLimitSec, offset, onExpire]);

  if (!timeLimitSec) return null;

  if (compact) {
    return (
      <span
        className={cn('text-sm font-bold text-[var(--lms-wrong)] tabular-nums', className)}
        aria-live="polite"
      >
        {formatTimer(remaining)}
      </span>
    );
  }

  const isLowTime = remaining <= 300;

  return (
    <div
      className={cn(
        'rounded border p-3.5 transition-colors',
        isLowTime
          ? 'border-[var(--lms-wrong-border)] bg-[var(--lms-wrong-bg)]'
          : 'border-[var(--lms-border)] bg-white',
        className,
      )}
    >
      <div className="text-xs text-[var(--lms-text-muted)]">
        {LMS_I18N.timeRemaining}
      </div>
      <div
        className="mt-1 text-2xl font-bold tracking-tight text-[var(--lms-wrong)] tabular-nums"
        aria-live="polite"
      >
        {formatTimer(remaining)}
      </div>
    </div>
  );
}
