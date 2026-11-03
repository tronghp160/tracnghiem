'use client';

import { cn } from '@/lib/utils';
import { QuestionInfoBox, type QuestionInfoBoxProps } from './question-info-box';
import {
  QuestionFormulation,
  type QuestionFormulationProps,
} from './question-formulation';

export interface QuestionBlockProps {
  slot: number;
  infoProps: Omit<QuestionInfoBoxProps, 'slot'>;
  formulationProps: Omit<QuestionFormulationProps, 'slot'>;
  className?: string;
}

export function QuestionBlock({
  slot,
  infoProps,
  formulationProps,
  className,
}: QuestionBlockProps) {
  return (
    <article
      id={`q${slot}`}
      className={cn('flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4', className)}
    >
      <QuestionInfoBox slot={slot} {...infoProps} />
      <QuestionFormulation slot={slot} {...formulationProps} />
    </article>
  );
}
