import * as React from 'react';
import { cn } from '@/lib/utils';

export interface LmsTableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  containerClassName?: string;
}

export const LmsTable = React.forwardRef<HTMLTableElement, LmsTableProps>(
  ({ className, containerClassName, children, ...props }, ref) => {
    return (
      <div className={cn('w-full overflow-x-auto rounded-[4px] border border-[#E5E7EB]', containerClassName)}>
        <table
          ref={ref}
          className={cn('w-full border-collapse text-left text-sm text-[var(--lms-text,#1F2937)]', className)}
          {...props}
        >
          {children}
        </table>
      </div>
    );
  },
);
LmsTable.displayName = 'LmsTable';

export const LmsTableHead = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead
    ref={ref}
    className={cn(
      'border-b border-[#E5E7EB] bg-[#F3F4F6] text-[13px] font-semibold text-[var(--lms-text,#1F2937)]',
      className,
    )}
    {...props}
  />
));
LmsTableHead.displayName = 'LmsTableHead';

export const LmsTableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn('divide-y divide-[#E5E7EB] bg-white', className)} {...props} />
));
LmsTableBody.displayName = 'LmsTableBody';

export const LmsTableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn('transition-colors hover:bg-[#F9FAFB]', className)}
    {...props}
  />
));
LmsTableRow.displayName = 'LmsTableRow';

export const LmsTableHeaderCell = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn('px-4 py-3 text-left font-semibold align-middle', className)}
    {...props}
  />
));
LmsTableHeaderCell.displayName = 'LmsTableHeaderCell';

export const LmsTableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn('px-4 py-3 text-sm align-middle', className)}
    {...props}
  />
));
LmsTableCell.displayName = 'LmsTableCell';
