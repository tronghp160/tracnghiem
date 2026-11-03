import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

export const lmsButtonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[4px] text-sm font-medium transition-colors outline-none select-none disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-[var(--lms-primary,#0F6CBF)] focus-visible:ring-offset-1 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--lms-primary,#0F6CBF)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[var(--lms-primary-hover,#0A4F8C)] active:bg-[#083E6E]',
        secondary:
          'border border-[var(--lms-border-strong,#9CA3AF)] bg-[var(--lms-surface,#FFFFFF)] text-[var(--lms-text,#1F2937)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#F9FAFB] active:bg-[#F3F4F6]',
        danger:
          'bg-[var(--lms-wrong,#B91C1C)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[#991B1B] active:bg-[#7F1D1D]',
        outline:
          'border border-[var(--lms-border,#D1D5DB)] bg-transparent text-[var(--lms-text,#1F2937)] hover:bg-[#F3F4F6]',
        ghost:
          'bg-transparent text-[var(--lms-text,#1F2937)] hover:bg-[#F3F4F6]',
        link:
          'bg-transparent p-0 text-[var(--lms-primary,#0F6CBF)] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-[18px] text-[14px]',
        sm: 'h-8 px-3 text-[13px]',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'size-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface LmsButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof lmsButtonVariants> {
  asChild?: boolean;
}

export const LmsButton = React.forwardRef<HTMLButtonElement, LmsButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot.Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(lmsButtonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
LmsButton.displayName = 'LmsButton';
