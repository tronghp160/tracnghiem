// Generates the .docx fixtures (and *.expected.json) used by the parser tests.
// Run with: pnpm fixtures
import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Tab,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const OUT_DIR = path.join(process.cwd(), 'fixtures', 'generated');

// ---------------------------------------------------------------------------------------
// Content model
// ---------------------------------------------------------------------------------------

interface Q {
  n: number;
  stem: string;
  opts: string[];
  /** indexes of the correct options */
  ans: number[];
}
interface Ch {
  title: string | null;
  qs: Q[];
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const TOPICS = [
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

function makeQ(tag: string, n: number, optCount = 4): Q {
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

function makeChapter(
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

const chapterTitles = [
  'Chương 1: Nhập môn chủ nghĩa xã hội khoa học',
  'Chương 2: Sứ mệnh lịch sử của giai cấp công nhân',
  'Chương 3: Chủ nghĩa xã hội và thời kỳ quá độ',
];

// ---------------------------------------------------------------------------------------
// Expected JSON
// ---------------------------------------------------------------------------------------

interface ExpectedIssue {
  chapter: number;
  number: number;
  codes: string[];
}
interface Expected {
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

function expectedFrom(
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

// ---------------------------------------------------------------------------------------
// Marking helpers
// ---------------------------------------------------------------------------------------

type Marking = 'highlight' | 'color' | 'bold' | 'underline' | 'shading' | 'none';

interface RunProps {
  highlight?: 'yellow';
  color?: string;
  bold?: boolean;
  underline?: Record<string, never>;
  shading?: { type: (typeof ShadingType)['CLEAR']; fill: string; color: string };
  break?: number;
}

function markProps(marking: Marking, marked: boolean): RunProps {
  if (!marked) return {};
  switch (marking) {
    case 'highlight':
      return { highlight: 'yellow' };
    case 'color':
      return { color: 'FF0000' };
    case 'bold':
      return { bold: true };
    case 'underline':
      return { underline: {} };
    case 'shading':
      return { shading: { type: ShadingType.CLEAR, fill: 'FFFF00', color: 'auto' } };
    default:
      return {};
  }
}

const run = (text: string, props: RunProps = {}) => new TextRun({ text, ...props });

const headingP = (title: string) =>
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(title)] });

const plainP = (text: string) => new Paragraph({ children: [new TextRun(text)] });

function stemParagraph(q: Q, opts: { bold?: boolean; style?: 'colon' | 'dot' } = {}) {
  const prefix = opts.style === 'dot' ? `Câu ${q.n}. ` : `Câu ${q.n}: `;
  return new Paragraph({ children: [run(prefix + q.stem, opts.bold ? { bold: true } : {})] });
}

function optionParagraph(q: Q, k: number, marking: Marking) {
  const marked = q.ans.includes(k);
  return new Paragraph({
    children: [run(`${LETTERS[k]}. ${q.opts[k]}`, markProps(marking, marked))],
  });
}

/** Standard layout: heading, then "Câu n: stem" + one option per paragraph. */
function standardBody(
  chapters: Ch[],
  marking: Marking,
  extra: { boldStems?: boolean; answerLine?: boolean; stemStyle?: 'colon' | 'dot' } = {},
): Paragraph[] {
  const out: Paragraph[] = [];
  for (const ch of chapters) {
    if (ch.title) out.push(headingP(ch.title));
    for (const q of ch.qs) {
      out.push(stemParagraph(q, { bold: extra.boldStems, style: extra.stemStyle }));
      q.opts.forEach((_, k) => out.push(optionParagraph(q, k, marking)));
      if (extra.answerLine) out.push(plainP(`Đáp án: ${q.ans.map((i) => LETTERS[i]).join(', ')}`));
    }
  }
  return out;
}

const doc = (children: (Paragraph | Table)[], extra: Partial<ConstructorParameters<typeof Document>[0]> = {}) =>
  new Document({ ...extra, sections: [{ children }] });

// ---------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------

interface Fixture {
  name: string;
  build: () => { document: Document; expected: Expected };
}

const fixtures: Fixture[] = [];
const add = (name: string, build: Fixture['build']) => fixtures.push({ name, build });

const threeChapters = () =>
  chapterTitles.map((t, i) => makeChapter(i + 1, t, 10));

add('01-highlight-yellow', () => {
  const chs = threeChapters();
  return {
    document: doc(standardBody(chs, 'highlight')),
    expected: expectedFrom(chs, { description: 'Đáp án highlight vàng, 3 chương × 10 câu', markingFeature: 'highlight' }),
  };
});

add('02-color-red', () => {
  const chs = threeChapters();
  return {
    document: doc(standardBody(chs, 'color')),
    expected: expectedFrom(chs, { description: 'Đáp án chữ đỏ', markingFeature: 'color' }),
  };
});

add('03-bold', () => {
  const chs = threeChapters();
  return {
    document: doc(standardBody(chs, 'bold', { boldStems: true })),
    expected: expectedFrom(chs, {
      description: 'Đáp án in đậm; câu hỏi cũng in đậm (không được ảnh hưởng nhận diện)',
      markingFeature: 'bold',
    }),
  };
});

add('04-underline', () => {
  const chs = threeChapters();
  return {
    document: doc(standardBody(chs, 'underline')),
    expected: expectedFrom(chs, { description: 'Đáp án gạch chân', markingFeature: 'underline' }),
  };
});

add('05-label-only', () => {
  const chs = [makeChapter(1, chapterTitles[0], 12), makeChapter(2, chapterTitles[1], 8)];
  const children: Paragraph[] = [];
  for (const ch of chs) {
    children.push(headingP(ch.title!));
    for (const q of ch.qs) {
      children.push(stemParagraph(q));
      q.opts.forEach((o, k) => {
        const marked = q.ans.includes(k);
        children.push(
          new Paragraph({
            children: [run(`${LETTERS[k]}.`, markProps('highlight', marked)), run(` ${o}`)],
          }),
        );
      });
    }
  }
  return {
    document: doc(children),
    expected: expectedFrom(chs, { description: 'Chỉ chữ cái "C." được tô, nội dung không tô', markingFeature: 'highlight' }),
  };
});

add('06-inline-options', () => {
  const chs = [makeChapter(1, chapterTitles[0], 10), makeChapter(2, chapterTitles[1], 10)];
  const children: Paragraph[] = [];
  for (const ch of chs) {
    children.push(headingP(ch.title!));
    for (const q of ch.qs) {
      children.push(stemParagraph(q));
      const part = (k: number, withTab: boolean) =>
        new TextRun({
          children: withTab ? [new Tab(), `${LETTERS[k]}. ${q.opts[k]}`] : [`${LETTERS[k]}. ${q.opts[k]}`],
          ...markProps('highlight', q.ans.includes(k)),
        });
      children.push(new Paragraph({ children: [part(0, false), part(1, true)] }));
      children.push(new Paragraph({ children: [part(2, false), part(3, true)] }));
    }
  }
  return {
    document: doc(children),
    expected: expectedFrom(chs, {
      description: 'Hai phương án trên một dòng ngăn bằng tab; chỉ tô một phần dòng',
      markingFeature: 'highlight',
    }),
  };
});

add('07-auto-numbering', () => {
  const chs = [makeChapter(1, 'Chương 1: Tự động đánh số', 12, 1), makeChapter(2, 'Chương 2: Danh sách của Word', 8, 13)];
  const children: Paragraph[] = [];
  for (const ch of chs) {
    children.push(headingP(ch.title!));
    for (const q of ch.qs) {
      children.push(
        new Paragraph({ numbering: { reference: 'quiz', level: 0 }, children: [new TextRun(q.stem)] }),
      );
      q.opts.forEach((o, k) =>
        children.push(
          new Paragraph({
            numbering: { reference: 'quiz', level: 1 },
            children: [run(o, markProps('highlight', q.ans.includes(k)))],
          }),
        ),
      );
    }
  }
  return {
    document: doc(children, {
      numbering: {
        config: [
          {
            reference: 'quiz',
            levels: [
              { level: 0, format: LevelFormat.DECIMAL, text: 'Câu %1.', alignment: AlignmentType.LEFT },
              { level: 1, format: LevelFormat.UPPER_LETTER, text: '%2.', alignment: AlignmentType.LEFT },
            ],
          },
        ],
      },
    }),
    expected: expectedFrom(chs, {
      description: 'Câu hỏi và phương án dùng danh sách tự động của Word (nhãn không nằm trong text)',
      markingFeature: 'highlight',
    }),
  };
});

add('08-table', () => {
  const chs = [makeChapter(1, chapterTitles[0], 8), makeChapter(2, chapterTitles[1], 6)];
  const children: (Paragraph | Table)[] = [];
  const cell = (text: string, fill?: string) =>
    new TableCell({
      width: { size: 1500, type: WidthType.DXA },
      shading: fill ? { type: ShadingType.CLEAR, fill, color: 'auto' } : undefined,
      children: [new Paragraph({ children: [new TextRun(text)] })],
    });
  for (const ch of chs) {
    children.push(headingP(ch.title!));
    const rows = [
      new TableRow({ children: ['STT', 'Câu hỏi', 'A', 'B', 'C', 'D'].map((h) => cell(h)) }),
      ...ch.qs.map(
        (q) =>
          new TableRow({
            children: [
              cell(String(q.n)),
              cell(q.stem),
              ...q.opts.map((o, k) => cell(o, q.ans.includes(k) ? 'FFFF00' : undefined)),
            ],
          }),
      ),
    ];
    children.push(new Table({ rows, width: { size: 9000, type: WidthType.DXA } }));
  }
  return {
    document: doc(children),
    expected: expectedFrom(chs, {
      description: 'Bảng STT | Câu hỏi | A | B | C | D, ô đáp án tô nền',
      markingFeature: 'cellShading',
    }),
  };
});

add('09-answer-line', () => {
  const chs = [makeChapter(1, chapterTitles[0], 10), makeChapter(2, chapterTitles[1], 10)];
  return {
    document: doc(standardBody(chs, 'none', { answerLine: true, stemStyle: 'dot' })),
    expected: expectedFrom(chs, { description: 'Không tô màu, có dòng "Đáp án: B"', markingFeature: 'answerLine' }),
  };
});

add('10-answer-key-end', () => {
  const chs = [makeChapter(1, chapterTitles[0], 10), makeChapter(2, chapterTitles[1], 10)];
  const children: Paragraph[] = [];
  chs.forEach((ch, ci) => {
    children.push(headingP(ch.title!));
    for (const q of ch.qs) {
      children.push(stemParagraph(q));
      q.opts.forEach((_, k) => children.push(optionParagraph(q, k, 'none')));
    }
    children.push(
      plainP(`Đáp án chương ${ci + 1}: ` + ch.qs.map((q) => `${q.n}-${LETTERS[q.ans[0]]}`).join(' ')),
    );
  });
  return {
    document: doc(children),
    expected: expectedFrom(chs, { description: 'Bảng đáp án ở cuối mỗi chương', markingFeature: 'answerKey' }),
  };
});

add('11-no-chapter-restart', () => {
  const groups = [
    makeChapter(1, null, 12),
    makeChapter(2, null, 10),
    makeChapter(3, null, 8),
  ];
  const children: Paragraph[] = [];
  for (const g of groups) {
    for (const q of g.qs) {
      children.push(stemParagraph(q));
      q.opts.forEach((_, k) => children.push(optionParagraph(q, k, 'highlight')));
    }
  }
  const expected = expectedFrom(groups, { description: 'Không có tiêu đề chương, số câu reset về 1 hai lần → 3 phần', markingFeature: 'highlight', allowWarnings: true });
  expected.chapters.forEach((c, i) => (c.title = `Phần ${i + 1}`));
  return { document: doc(children), expected };
});

add('12-no-chapter', () => {
  const chs = [makeChapter(1, null, 40)];
  const expected = expectedFrom(chs, { description: 'Một khối 40 câu không có chương', markingFeature: 'highlight' });
  expected.chapters[0].title = 'Tất cả câu hỏi';
  return { document: doc(standardBody(chs, 'highlight')), expected };
});

add('13-problems', () => {
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17];
  const qs = nums.map((n) => makeQ('chương 1', n));
  // Q3: nothing marked, Q5: two options marked equally, Q7: option C missing, Q16: duplicate of Q2
  qs[2].ans = [];
  qs[4].ans = [1, 3];
  qs[6].opts.splice(2, 1);
  qs[6].ans = [0];
  const dup = qs[nums.indexOf(16)];
  dup.stem = qs[1].stem;
  dup.opts = [...qs[1].opts];
  dup.ans = [...qs[1].ans];

  const children: Paragraph[] = [headingP('Chương 1: Câu hỏi có vấn đề')];
  for (const q of qs) {
    children.push(stemParagraph(q));
    // option C is physically removed for Q7: letters become A, B, D
    const letters = q.n === 7 ? ['A', 'B', 'D'] : LETTERS.slice(0, q.opts.length);
    q.opts.forEach((o, k) =>
      children.push(
        new Paragraph({ children: [run(`${letters[k]}. ${o}`, markProps('highlight', q.ans.includes(k)))] }),
      ),
    );
  }
  const expected: Expected = {
    description: 'Câu không đáp án (3), 2 đáp án (5), thiếu phương án C (7), nhảy số 12→14, câu trùng (16)',
    totalQuestions: qs.length,
    chapters: [
      {
        title: 'Chương 1: Câu hỏi có vấn đề',
        numbers: nums,
        correct: qs.map((q) => {
          if (q.n === 3 || q.n === 5) return [];
          if (q.n === 7) return ['A'];
          return q.ans.map((i) => LETTERS[i]);
        }),
      },
    ],
    issues: [
      { chapter: 0, number: 3, codes: ['NO_ANSWER'] },
      { chapter: 0, number: 5, codes: ['MULTIPLE_ANSWERS', 'NO_ANSWER'] },
      { chapter: 0, number: 7, codes: ['MISSING_OPTION_LETTER', 'UNUSUAL_OPTION_COUNT'] },
      { chapter: 0, number: 14, codes: ['NUMBER_GAP'] },
      { chapter: 0, number: 16, codes: ['DUPLICATE_QUESTION'] },
    ],
    allowWarnings: true,
  };
  return { document: doc(children), expected };
});

add('14-nfd-unicode', () => {
  const chs = [makeChapter(1, 'Chương 1: Văn bản dạng NFD', 10)];
  const nfd = (s: string) => s.normalize('NFD');
  const children: Paragraph[] = [headingP(nfd(chs[0].title!))];
  for (const q of chs[0].qs) {
    children.push(new Paragraph({ children: [run(nfd(`Câu ${q.n}: ${q.stem}`))] }));
    q.opts.forEach((o, k) =>
      children.push(new Paragraph({ children: [run(nfd(`${LETTERS[k]}. ${o}`), markProps('highlight', q.ans.includes(k)))] })),
    );
  }
  return {
    document: doc(children),
    expected: expectedFrom(chs, {
      description: 'Văn bản tiếng Việt ở dạng NFD (dấu tách rời) phải được chuẩn hoá về NFC',
      markingFeature: 'highlight',
      checks: { nfc: true },
    }),
  };
});

add('15-soft-breaks', () => {
  const chs = [makeChapter(1, chapterTitles[0], 10)];
  const children: Paragraph[] = [headingP(chs[0].title!)];
  for (const q of chs[0].qs) {
    children.push(stemParagraph(q));
    children.push(
      new Paragraph({
        children: q.opts.map((o, k) =>
          run(`${LETTERS[k]}. ${o}`, { ...markProps('highlight', q.ans.includes(k)), ...(k > 0 ? { break: 1 } : {}) }),
        ),
      }),
    );
  }
  return {
    document: doc(children),
    expected: expectedFrom(chs, { description: 'Các phương án cùng một đoạn, ngăn bằng Shift+Enter', markingFeature: 'highlight' }),
  };
});

add('16-no-shuffle', () => {
  const chs = [makeChapter(1, chapterTitles[0], 8)];
  const qs = chs[0].qs;
  qs[1].opts = ['Ý thứ nhất đúng', 'Ý thứ hai đúng', 'Cả A và B đều đúng', 'Cả A và B đều sai'];
  qs[1].ans = [2];
  qs[4].opts = ['Quan điểm duy vật', 'Quan điểm duy tâm', 'Quan điểm nhị nguyên', 'Tất cả các đáp án trên'];
  qs[4].ans = [3];
  qs[6].opts = ['Nhà nước', 'Pháp luật', 'Đạo đức', 'Không có đáp án nào đúng'];
  qs[6].ans = [3];
  return {
    document: doc(standardBody(chs, 'highlight')),
    expected: expectedFrom(chs, {
      description: 'Có phương án "Cả A và B", "Tất cả các đáp án trên" → không trộn',
      markingFeature: 'highlight',
      noShuffleNumbers: [qs[1].n, qs[4].n, qs[6].n],
    }),
  };
});

add('17-highlight-plus-color-conflict', () => {
  const chs = [makeChapter(1, chapterTitles[0], 10)];
  const conflicts = [3, 7];
  const children: Paragraph[] = [headingP(chs[0].title!)];
  for (const q of chs[0].qs) {
    children.push(stemParagraph(q));
    // for conflicting questions the highlight goes on the next letter (not the "Đáp án:" line)
    const highlighted = conflicts.includes(q.n) ? (q.ans[0] + 1) % 4 : q.ans[0];
    q.opts.forEach((o, k) =>
      children.push(new Paragraph({ children: [run(`${LETTERS[k]}. ${o}`, markProps('highlight', k === highlighted))] })),
    );
    children.push(plainP(`Đáp án: ${LETTERS[q.ans[0]]}`));
  }
  return {
    document: doc(children),
    expected: expectedFrom(chs, {
      description: 'Dòng "Đáp án:" khác với phương án được tô → ANSWER_KEY_CONFLICT (theo dòng đáp án)',
      markingFeature: 'answerLine',
      issues: conflicts.map((n) => ({ chapter: 0, number: n, codes: ['ANSWER_KEY_CONFLICT'] })),
      allowWarnings: true,
    }),
  };
});

add('18-question-mentions-chuong', () => {
  const chs = [makeChapter(1, 'Chương 1: Hiến pháp và pháp luật', 4), makeChapter(2, 'Chương 2: Bộ máy nhà nước', 4)];
  chs[0].qs[1].stem = 'Chương 2 của Hiến pháp quy định điều nào sau đây về quyền công dân?';
  chs[1].qs[0].stem = 'Theo Hiến pháp hiện hành, nội dung nào sau đây là đúng';
  const children: Paragraph[] = [];
  for (const ch of chs) {
    children.push(headingP(ch.title!));
    for (const q of ch.qs) {
      if (q === chs[0].qs[1]) {
        // stem starts on its own line with the word "Chương"
        children.push(plainP(`Câu ${q.n}:`));
        children.push(plainP(q.stem));
      } else if (q === chs[1].qs[0]) {
        children.push(plainP(`Câu ${q.n}: ${q.stem}`));
        children.push(plainP('Chương 3 của Hiến pháp nói về nội dung nào dưới đây?'));
      } else {
        children.push(stemParagraph(q));
      }
      q.opts.forEach((_, k) => children.push(optionParagraph(q, k, 'highlight')));
    }
  }
  const expected = expectedFrom(chs, {
    description: 'Câu hỏi nhắc đến "Chương 2/3" không được tách thành chương mới',
    markingFeature: 'highlight',
  });
  return { document: doc(children), expected };
});

// ---------------------------------------------------------------------------------------

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const f of fixtures) {
    const { document, expected } = f.build();
    const buffer = await Packer.toBuffer(document);
    fs.writeFileSync(path.join(OUT_DIR, `${f.name}.docx`), buffer);
    fs.writeFileSync(path.join(OUT_DIR, `${f.name}.expected.json`), JSON.stringify(expected, null, 2) + '\n');
    console.log(`✓ ${f.name}.docx (${expected.totalQuestions} câu)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
