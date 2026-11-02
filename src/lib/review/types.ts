import type { Confidence, Issue, SourceBlock } from '@/lib/parser';

export interface RQuestion {
  id: string;
  chapterId: string;
  orderIndex: number;
  originalNumber: number | null;
  stem: string;
  options: { key: string; text: string }[];
  correctKeys: string[];
  noShuffle: boolean;
  confidence: Confidence;
  detectionReason: string;
  issues: Issue[];
  source: SourceBlock | null;
  sourceFile: string | null;
  editedByUser: boolean;
  excluded: boolean;
}

export interface RChapter {
  id: string;
  title: string;
  orderIndex: number;
  verified: boolean;
  expectedCount: number | null;
  detectedFrom: string;
}

/** Whole deck as edited in the review screen: ordered chapters and ordered questions per chapter. */
export interface ReviewData {
  chapters: RChapter[];
  questions: Record<string, RQuestion[]>;
}

// ---- patch sent to the server ------------------------------------------------------------

export type QuestionDelta = Partial<
  Pick<
    RQuestion,
    | 'chapterId'
    | 'orderIndex'
    | 'originalNumber'
    | 'stem'
    | 'options'
    | 'correctKeys'
    | 'noShuffle'
    | 'confidence'
    | 'detectionReason'
    | 'editedByUser'
    | 'excluded'
  >
>;

export type CreatedQuestion = Omit<RQuestion, 'issues'>;
export type CreatedChapter = RChapter;
export type ChapterDelta = Partial<Pick<RChapter, 'title' | 'orderIndex' | 'verified' | 'expectedCount'>>;

export interface ReviewPatch {
  createdChapters: CreatedChapter[];
  updatedChapters: ({ id: string } & ChapterDelta)[];
  deletedChapterIds: string[];
  createdQuestions: CreatedQuestion[];
  updatedQuestions: ({ id: string } & QuestionDelta)[];
  deletedQuestionIds: string[];
}

export const EMPTY_PATCH: ReviewPatch = {
  createdChapters: [],
  updatedChapters: [],
  deletedChapterIds: [],
  createdQuestions: [],
  updatedQuestions: [],
  deletedQuestionIds: [],
};

export function isEmptyPatch(p: ReviewPatch): boolean {
  return (
    p.createdChapters.length === 0 &&
    p.updatedChapters.length === 0 &&
    p.deletedChapterIds.length === 0 &&
    p.createdQuestions.length === 0 &&
    p.updatedQuestions.length === 0 &&
    p.deletedQuestionIds.length === 0
  );
}
