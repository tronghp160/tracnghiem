// Shared content model for the generated test fixtures (.docx and .pdf).

// ---------------------------------------------------------------------------------------
// Content model
// ---------------------------------------------------------------------------------------

export interface Q {
  n: number;
  stem: string;
  opts: string[];
  /** indexes of the correct options */
  ans: number[];
}
export interface Ch {
  title: string | null;
  qs: Q[];
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const TOPICS = [
  'chủ nghĩa xã hội khoa học',
  'quy luật giá trị',
  'phương thức sản xuất',
  'hình thái kinh tế - xã hội',
  'giai cấp công nhân',
  'nhà nước pháp quyền',
  'tư tưởng Hồ Chí Minh',
  'độc lập dân tộc',
  'Đảng Cộng sản Việt Nam',
  'pháp luật đại cương',
];

export function makeQ(tag: string, n: number, optCount = 4): Q {
  const t = TOPICS[(n + tag.length) % TOPICS.length];
  return {
    n,
    stem: `Theo quan điểm về ${t}, nhận định nào sau đây là đúng nhất (${tag}, câu ${n})?`,
    opts: Array.from(
      { length: optCount },
      (_, k) => `Nhận định thứ ${k + 1} về ${TOPICS[(n + k) % TOPICS.length]} của ${tag}`,
    ),
    ans: [(n * 5 + tag.length * 3) % optCount],
  };
}

export function makeChapter(
  idx: number,
  title: string | null,
  count: number,
  startNumber = 1,
  optCount = 4,
): Ch {
  return {
    title,
    qs: Array.from({ length: count }, (_, i) => makeQ(`chương ${idx}`, startNumber + i, optCount)),
  };
}

export const chapterTitles = [
  'Chương 1: Nhập môn chủ nghĩa xã hội khoa học',
  'Chương 2: Sứ mệnh lịch sử của giai cấp công nhân',
  'Chương 3: Chủ nghĩa xã hội và thời kỳ quá độ',
];

// ---------------------------------------------------------------------------------------
// Expected JSON
// ---------------------------------------------------------------------------------------

export interface ExpectedIssue {
  chapter: number;
  number: number;
  codes: string[];
}
export interface Expected {
  description: string;
  totalQuestions: number;
  chapters: { title?: string; numbers: number[]; correct: string[][] }[];
  markingFeature?: string;
  /** when set, every listed issue must be present and no other error-level issue may exist */
  issues?: ExpectedIssue[];
  noShuffleNumbers?: number[];
  /** warnings are tolerated (only errors are asserted) */
  allowWarnings?: boolean;
  checks?: Record<string, unknown>;
}

export function expectedFrom(
  chapters: Ch[],
  extra: Partial<Expected> & { description: string },
  opts: { titles?: boolean } = { titles: true },
): Expected {
  return {
    totalQuestions: chapters.reduce((n, c) => n + c.qs.length, 0),
    chapters: chapters.map((c) => ({
      ...(opts.titles !== false && c.title ? { title: c.title } : {}),
      numbers: c.qs.map((q) => q.n),
      correct: c.qs.map((q) => q.ans.map((i) => LETTERS[i])),
    })),
    ...extra,
  };
}
