'use client';

import { useLayoutEffect, useRef } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

/** Textarea that grows with its content. */
export function AutoTextarea({
  value,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Textarea>, 'rows'> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <Textarea
      ref={ref}
      rows={1}
      value={value}
      className={cn('min-h-11 resize-none overflow-hidden text-base leading-relaxed', className)}
      {...props}
    />
  );
}
