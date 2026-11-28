'use client';

import { LmsButton } from '@/components/lms/lms-button';
import { LMS_I18N } from '@/lib/i18n/vi';
import { cn } from '@/lib/utils';

export interface PageNavProps {
  currentPage: number;
  pageCount: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onFinish: () => void;
  className?: string;
}

export function PageNav({
  currentPage,
  pageCount,
  onPrevPage,
  onNextPage,
  onFinish,
  className,
}: PageNavProps) {
  const isFirstPage = currentPage <= 0;
  const isLastPage = currentPage >= pageCount - 1;

  return (
    <nav
      aria-label="Chuyển trang câu hỏi"
      className={cn(
        'pb-safe-bar fixed bottom-0 left-0 right-0 z-20 flex items-center justify-between gap-2.5 border-t border-[var(--lms-border)] bg-white/95 px-3 pt-2.5 shadow-md backdrop-blur-md lg:static lg:z-auto lg:border-t-0 lg:bg-transparent lg:p-0 lg:pt-4 lg:shadow-none lg:backdrop-blur-none',
        className,
      )}
    >
      <div className="flex-1 lg:flex-initial">
        {!isFirstPage ? (
          <LmsButton
            variant="secondary"
            onClick={onPrevPage}
            className="h-12 w-full text-base font-medium lg:h-10 lg:w-auto lg:px-5 lg:text-sm"
          >
            {LMS_I18N.previousPage}
          </LmsButton>
        ) : (
          <div className="hidden lg:block" />
        )}
      </div>

      <div className="flex-1 lg:flex-initial">
        {isLastPage ? (
          <LmsButton
            variant="primary"
            onClick={onFinish}
            className="h-12 w-full text-base font-medium lg:h-10 lg:w-auto lg:px-5 lg:text-sm"
          >
            {LMS_I18N.finishAttempt}
          </LmsButton>
        ) : (
          <LmsButton
            variant="primary"
            onClick={onNextPage}
            className="h-12 w-full text-base font-medium lg:h-10 lg:w-auto lg:px-5 lg:text-sm"
          >
            {LMS_I18N.nextPage}
          </LmsButton>
        )}
      </div>
    </nav>
  );
}
