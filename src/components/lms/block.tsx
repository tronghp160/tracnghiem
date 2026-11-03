import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BlockProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  headerAction?: React.ReactNode;
}

export const Block = React.forwardRef<HTMLDivElement, BlockProps>(
  ({ className, title, headerAction, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'rounded-[4px] border border-[var(--lms-border,#D1D5DB)] bg-[var(--lms-surface,#FFFFFF)] p-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]',
          className,
        )}
        {...props}
      >
        {title || headerAction ? (
          <div className="mb-3 flex items-center justify-between border-b border-[var(--lms-border,#D1D5DB)] pb-2.5">
            {title ? <h2 className="text-[15px] font-semibold text-[var(--lms-text,#1F2937)]">{title}</h2> : <div />}
            {headerAction ? <div>{headerAction}</div> : null}
          </div>
        ) : null}
        {children}
      </div>
    );
  },
);
Block.displayName = 'Block';
