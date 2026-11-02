// State machine: Line[] → chapters / questions / options (before answer detection).
import { classifyKeyLine } from './answer-key';
import {
  ANSWER_LINE,
  CHAPTER_PREFIX_ONLY,
  EXPECTED_COUNT,
  QUESTION_A,
  QUESTION_B,
  matchChapter,
  parseAnswerLetters,
} from './patterns';
import type { KeyBlock, RawChapter, RawOption, RawQuestion, StructureResult } from './raw';
import {
  combine,
  concatSegs,
  segmentsText,
  sliceSegments,
  trimSegs,
  type Combined,
} from './segments';
import { groupItems, readOptionLine } from './structure-items';
import { splitStemWithOptions } from './split-inline-options';
import type { Line, ParseOptions, Segment } from './types';

type Phase = 'idle' | 'stem' | 'options' | 'answered';

interface State {
  chapter: RawChapter | null;
  q: RawQuestion | null;
  lastOption: RawOption | null;
  phase: Phase;
  keyMode: boolean;
  lastNumber: number | null;
  /** a numbered sub-list is being read inside the current stem ("1. …" lines are not questions) */
  inStemList: boolean;
}

function newQuestion(number: number | null, sourceFile: string, line: Line): RawQuestion {
  return {
    number,
    stemLines: [],
    options: [],
    answerLetters: null,
    lines: [line],
    trailingLines: [],
    issues: [],
    sourceFile,
  };
}

function optionsFromInline(
  pieces: { key: string; labelStart: number; contentStart: number; end: number }[],
  segs: Segment[],
  line: Line,
): RawOption[] {
  return pieces.map((p) => ({
    key: p.key,
    labelSegs: sliceSegments(segs, p.labelStart, p.contentStart),
    contentSegs: trimSegs(sliceSegments(segs, p.contentStart, p.end)),
    paraShading: line.paraShading,
    cellShading: line.cellShading,
    leadingSymbol: false,
    lines: [line],
  }));
}

export function buildStructure(lines: Line[], opts: ParseOptions): StructureResult {
  const chapterMode = opts.chapterMode ?? 'auto';
  const sourceFile = opts.fileName;

  const chapters: RawChapter[] = [];
  const keyBlocks: KeyBlock[] = [];
  const orphans: Line[] = [];
  let headingCount = 0;

  const s: State = {
    chapter: null,
    q: null,
    lastOption: null,
    phase: 'idle',
    keyMode: false,
    lastNumber: null,
    inStemList: false,
  };

  // Documents that really use "Câu N" numbering never treat "1. xxx" as a new question.
  const useStyleA = lines.filter((l) => QUESTION_A.test(combine(l).text)).length >= 3;

  const ensureChapter = (): RawChapter => {
    if (!s.chapter) {
      s.chapter = {
        title: 'Tất cả câu hỏi',
        detectedFrom: 'none',
        expectedCount: null,
        questions: [],
        issues: [],
      };
      chapters.push(s.chapter);
    }
    return s.chapter;
  };

  const closeQuestion = () => {
    s.q = null;
    s.lastOption = null;
    s.phase = 'idle';
  };

  const openQuestion = (number: number | null, line: Line, rest: Segment[]) => {
    const ch = ensureChapter();
    closeQuestion();
    const nq = newQuestion(number, sourceFile, line);
    const restTrimmed = trimSegs(rest);
    const restText = segmentsText(restTrimmed);
    if (restText !== '') {
      const inline = splitStemWithOptions(restText);
      if (inline) {
        const stemSegs = trimSegs(sliceSegments(restTrimmed, 0, inline.stemEnd));
        if (stemSegs.length > 0) nq.stemLines.push(stemSegs);
        nq.options.push(...optionsFromInline(inline.pieces, restTrimmed, line));
        s.lastOption = nq.options[nq.options.length - 1];
        s.phase = 'options';
      } else {
        nq.stemLines.push(restTrimmed);
        s.phase = 'stem';
      }
    } else {
      s.phase = 'stem';
    }
    ch.questions.push(nq);
    s.q = nq;
    s.lastNumber = number;
    s.inStemList = false;
  };

  const newKeyBlock = (hint: string | undefined, pairs: { number: number; letter: string }[]) => {
    keyBlocks.push({
      chapter: s.chapter,
      questionsBefore: s.chapter ? s.chapter.questions.length : 0,
      hint,
      pairs: [...pairs],
    });
  };

  const addKeys = (pairs: { number: number; letter: string }[], hint?: string) => {
    const last = keyBlocks[keyBlocks.length - 1];
    // consecutive key lines (or a header followed by pairs) belong to the same block
    if (last && last.chapter === s.chapter && s.keyMode && (hint === undefined || last.hint === hint)) {
      last.pairs.push(...pairs);
    } else {
      newKeyBlock(hint, pairs);
    }
  };

  const openChapter = (c: Combined) => {
    closeQuestion();
    headingCount++;
    if (chapterMode !== 'auto') return; // perFile / none: headings are counted but ignored
    let title = c.text.trim();
    let expected: number | null = null;
    const em = EXPECTED_COUNT.exec(title);
    if (em) {
      expected = Number(em[1]);
      title = title
        .replace(EXPECTED_COUNT, ' ')
        .replace(/\s*[-–—:]\s*$/, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    s.chapter = {
      title,
      detectedFrom: 'heading',
      expectedCount: expected,
      questions: [],
      issues: [],
    };
    chapters.push(s.chapter);
  };

  for (const item of groupItems(lines, sourceFile)) {
    if (item.type === 'tableQA') {
      closeQuestion();
      s.keyMode = false;
      const ch = ensureChapter();
      for (const tq of item.questions) ch.questions.push(tq);
      continue;
    }

    if (item.type === 'keyrow') {
      closeQuestion();
      const kl = classifyKeyLine(item.text, true);
      if (kl && kl.kind === 'pairs') {
        s.keyMode = true;
        addKeys(kl.pairs, kl.hint);
      }
      continue;
    }

    const line = item.line;
    const c = combine(line);
    const text = c.text;

    // 1-2. answer key blocks
    const kl = classifyKeyLine(text, s.keyMode);
    if (kl) {
      closeQuestion();
      if (kl.kind === 'pairs') {
        addKeys(kl.pairs, kl.hint);
      } else {
        newKeyBlock(kl.hint, []);
      }
      s.keyMode = true;
      continue;
    }
    s.keyMode = false;

    // 3. chapter heading
    if (matchChapter(text)) {
      const isHeading = line.outlineLevel !== undefined && line.outlineLevel <= 2;
      const short = text.length <= 160;
      const looksLikeQuestion = /\?\s*$/.test(text) && !isHeading;
      if ((short || isHeading) && !looksLikeQuestion && (s.phase !== 'stem' || isHeading)) {
        openChapter(c);
        continue;
      }
    }

    // 4. explicit answer line "Đáp án: B"
    const cur = s.q;
    if (cur && (s.phase === 'options' || s.phase === 'stem')) {
      const am = ANSWER_LINE.exec(text);
      if (am) {
        const letters = parseAnswerLetters(am[1] ?? '');
        if (letters) {
          cur.answerLetters = letters;
          cur.lines.push(line);
          s.lastOption = null;
          s.phase = 'answered';
          continue;
        }
      }
    }

    // 5. new question
    let qNumber: number | null = null;
    let restStart = -1;
    const mA = QUESTION_A.exec(text);
    if (mA) {
      qNumber = Number(mA[2]);
      restStart = text.length - mA[3].length;
    } else if (!useStyleA) {
      const mB = QUESTION_B.exec(text);
      if (mB) {
        const n = Number(mB[1]);
        // "1. ý thứ nhất" inside a stem: while still in the stem only accept the expected next number,
        // and never after the stem announced a list ("…như sau:") or already swallowed one
        const inStem = cur !== null && s.phase === 'stem';
        const lastStemLine = cur ? segmentsText(cur.stemLines[cur.stemLines.length - 1] ?? []) : '';
        const announcesList = inStem && (s.inStemList || /:\s*$/.test(lastStemLine));
        const plausible = !inStem || (!announcesList && (s.lastNumber === null || n === s.lastNumber + 1));
        if (inStem && announcesList) s.inStemList = true;
        if (plausible) {
          qNumber = n;
          restStart = text.length - mB[2].length;
        }
      } else if (line.listLabel?.kind === 'decimal') {
        const n = parseInt(line.listLabel.text, 10);
        if (!Number.isNaN(n)) {
          qNumber = n;
          restStart = text.length - segmentsText(line.segments).length;
        }
      }
    }
    if (qNumber !== null) {
      openQuestion(qNumber, line, sliceSegments(c.segments, restStart));
      continue;
    }

    // 6. option(s)
    if (cur && (s.phase === 'stem' || s.phase === 'options')) {
      const om = readOptionLine(line, c, cur.options.length === 0);
      if (om) {
        cur.options.push(...om.options);
        cur.lines.push(line);
        s.lastOption = cur.options[cur.options.length - 1];
        s.phase = 'options';
        continue;
      }
    }

    // 7. plain text
    if (cur) {
      if (s.phase === 'stem') {
        const inline = cur.options.length === 0 ? splitStemWithOptions(text) : null;
        if (inline) {
          const stemSegs = trimSegs(sliceSegments(c.segments, 0, inline.stemEnd));
          if (stemSegs.length > 0) cur.stemLines.push(stemSegs);
          cur.options.push(...optionsFromInline(inline.pieces, c.segments, line));
          s.lastOption = cur.options[cur.options.length - 1];
          s.phase = 'options';
        } else {
          cur.stemLines.push(trimSegs(c.segments));
        }
        cur.lines.push(line);
        continue;
      }
      if (s.phase === 'options' && s.lastOption) {
        if (line.blankBefore) {
          // text after an empty paragraph is probably not part of the last option → report it, don't swallow it
          orphans.push(line);
          continue;
        }
        const lo = s.lastOption;
        lo.contentSegs = trimSegs(concatSegs([lo.contentSegs, trimSegs(c.segments)], '\n'));
        lo.lines.push(line);
        cur.lines.push(line);
        continue;
      }
      if (s.phase === 'answered') {
        cur.trailingLines.push(line);
        continue;
      }
    }

    // chapter subtitle: "Chương 1" on one line, the title on the next one
    const ch = s.chapter;
    if (ch && !cur && ch.questions.length === 0 && text.length <= 120 && CHAPTER_PREFIX_ONLY.test(ch.title)) {
      ch.title = `${ch.title.replace(/[.:\-–—\s]+$/, '')}: ${text.trim()}`;
      continue;
    }
    orphans.push(line);
  }

  return { chapters: finishChapters(chapters, chapterMode, keyBlocks), keyBlocks, orphans, headingCount };
}

/** Post-processing: drop empty chapters, name the implicit one, split at number restarts. */
function finishChapters(
  chapters: RawChapter[],
  chapterMode: 'auto' | 'perFile' | 'none',
  keyBlocks: KeyBlock[],
): RawChapter[] {
  let result = chapters.filter((c) => c.questions.length > 0 || c.expectedCount !== null);
  const hasHeadings = result.some((c) => c.detectedFrom === 'heading');

  if (hasHeadings && result[0]?.detectedFrom === 'none') {
    result[0].title = 'Câu hỏi chưa thuộc chương nào';
  }

  if (
    chapterMode === 'auto' &&
    !hasHeadings &&
    result.length === 1 &&
    result[0].detectedFrom === 'none'
  ) {
    const only = result[0];
    const groups: RawQuestion[][] = [[]];
    let prev: number | null = null;
    for (const question of only.questions) {
      if (
        prev !== null &&
        prev >= 2 &&
        question.number === 1 &&
        groups[groups.length - 1].length > 0
      ) {
        groups.push([]);
      }
      groups[groups.length - 1].push(question);
      if (question.number !== null) prev = question.number;
    }
    if (groups.length > 1) {
      result = groups.map((qs, i) => ({
        title: `Phần ${i + 1}`,
        detectedFrom: 'numberRestart' as const,
        expectedCount: null,
        questions: qs,
        issues: [
          {
            code: 'AUTO_CHAPTER' as const,
            severity: 'info' as const,
            message:
              'Không tìm thấy tiêu đề chương; đã tự chia theo chỗ số câu bắt đầu lại từ 1. Hãy kiểm tra và đổi tên chương.',
          },
        ],
      }));
    }
  }
  const finalChapters = result;
  // key blocks that pointed at a dropped / split chapter are re-attached
  for (const b of keyBlocks) {
    if (b.chapter && !finalChapters.includes(b.chapter)) {
      if (finalChapters.length > 0 && b.chapter.detectedFrom === 'none' && finalChapters[0].detectedFrom === 'numberRestart') {
        const lastQ = b.chapter.questions[b.questionsBefore - 1];
        const idx = finalChapters.findIndex((c) => lastQ !== undefined && c.questions.includes(lastQ));
        b.chapter = idx >= 0 ? finalChapters[idx] : null;
      } else {
        b.chapter = null;
      }
    }
  }
  return finalChapters;
}
