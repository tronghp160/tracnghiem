import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocx, type ParseResult } from '../index';

const DIR = path.join(process.cwd(), 'fixtures', 'generated');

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
  issues?: ExpectedIssue[];
  noShuffleNumbers?: number[];
  allowWarnings?: boolean;
  checks?: { nfc?: boolean };
}

const names = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.docx'))
  .map((f) => f.replace(/\.docx$/, ''))
  .sort();

async function parseFixture(name: string): Promise<ParseResult> {
  const buf = fs.readFileSync(path.join(DIR, `${name}.docx`));
  return parseDocx(new Uint8Array(buf), { fileName: `${name}.docx` });
}

describe('fixtures', () => {
  it('has all 18 generated fixtures', () => {
    expect(names.length).toBe(18);
  });

  for (const name of names) {
    const expected = JSON.parse(
      fs.readFileSync(path.join(DIR, `${name}.expected.json`), 'utf8'),
    ) as Expected;

    describe(name, () => {
      let result: ParseResult;

      it('parses the expected structure and answers', async () => {
        result = await parseFixture(name);
        expect(result.summary.totalQuestions).toBe(expected.totalQuestions);
        expect(result.chapters.length).toBe(expected.chapters.length);
        expected.chapters.forEach((ec, i) => {
          const ch = result.chapters[i];
          if (ec.title) expect(ch.title).toBe(ec.title);
          expect(ch.questions.map((q) => q.originalNumber)).toEqual(ec.numbers);
          expect(ch.questions.map((q) => q.correctKeys)).toEqual(ec.correct);
        });
      });

      if (expected.markingFeature) {
        it(`detects the marking method (${expected.markingFeature})`, async () => {
          result ??= await parseFixture(name);
          expect(result.summary.markingMethod.feature).toBe(expected.markingFeature);
        });
      }

      it('reports exactly the expected issues', async () => {
        result ??= await parseFixture(name);
        const expectedByQuestion = new Map<string, string[]>();
        for (const e of expected.issues ?? []) expectedByQuestion.set(`${e.chapter}:${e.number}`, e.codes);

        result.chapters.forEach((ch, ci) => {
          for (const q of ch.questions) {
            const key = `${ci}:${q.originalNumber}`;
            const codes = q.issues.map((i) => i.code);
            const want = expectedByQuestion.get(key);
            if (want) {
              for (const c of want) expect(codes, `Câu ${q.originalNumber} nên có ${c}`).toContain(c);
            } else {
              const errors = q.issues.filter((i) => i.severity === 'error').map((i) => i.code);
              expect(errors, `Câu ${q.originalNumber} không nên có lỗi`).toEqual([]);
              if (!expected.allowWarnings) {
                expect(codes, `Câu ${q.originalNumber} không nên có cảnh báo`).toEqual([]);
              }
            }
          }
        });
      });

      if (expected.noShuffleNumbers) {
        it('marks noShuffle questions', async () => {
          result ??= await parseFixture(name);
          const flagged = result.chapters
            .flatMap((c) => c.questions)
            .filter((q) => q.noShuffle)
            .map((q) => q.originalNumber);
          expect(flagged).toEqual(expected.noShuffleNumbers);
        });
      }

      if (expected.checks?.nfc) {
        it('normalises text to NFC', async () => {
          result ??= await parseFixture(name);
          for (const ch of result.chapters) {
            expect(ch.title).toBe(ch.title.normalize('NFC'));
            for (const q of ch.questions) {
              expect(q.stem).toBe(q.stem.normalize('NFC'));
              for (const o of q.options) expect(o.text).toBe(o.text.normalize('NFC'));
            }
          }
        });
      }
    });
  }
});
