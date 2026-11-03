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
    <div
      className={cn(
        'flex items-center justify-between gap-3 pt-4',
        className,
      )}
    >
      <div>
        {!isFirstPage && (
          <LmsButton
            variant="secondary"
            onClick={onPrevPage}
            className="h-10 px-5 text-sm font-medium"
          >
            {LMS_I18N.previousPage}
          </LmsButton>
        )}
      </div>

      <div>
        {isLastPage ? (
          <LmsButton
            variant="primary"
            onClick={onFinish}
            className="h-10 px-5 text-sm font-medium"
          >
            {LMS_I18N.finishAttempt}
          </LmsButton>
        ) : (
          <LmsButton
            variant="primary"
            onClick={onNextPage}
            className="h-10 px-5 text-sm font-medium"
          >
            {LMS_I18N.nextPage}
          </LmsButton>
        )}
      </div>
    </div>
  );
}
