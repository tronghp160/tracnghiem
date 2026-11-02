// Dev tool: parse a .docx and print the summary + answer sheet to the terminal.
//   pnpm parse <file.docx> [--hint=highlight|color|bold|underline|italic|shading|symbol|answerLine|auto]
//                          [--chapters=auto|perFile|none] [--questions] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { parseDocx, parsePdf } from '../src/lib/parser';
import type { MarkingHint, ParseOptions } from '../src/lib/parser';

function arg(name: string): string | undefined {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!file) {
    console.error('Cách dùng: pnpm parse <file.docx|file.pdf> [--hint=...] [--chapters=auto|perFile|none] [--questions] [--json]');
    process.exit(1);
  }
  const buf = fs.readFileSync(file);
  const opts: ParseOptions = {
    fileName: path.basename(file),
    markingHint: (arg('hint') as MarkingHint | undefined) ?? 'auto',
    chapterMode: (arg('chapters') as ParseOptions['chapterMode'] | undefined) ?? 'auto',
  };
  const t0 = performance.now();
  const isPdf = file.toLowerCase().endsWith('.pdf');
  const result = isPdf ? await parsePdf(new Uint8Array(buf), opts) : await parseDocx(new Uint8Array(buf), opts);
  const total = Math.round(performance.now() - t0);

  if (flag('json')) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const s = result.summary;
  const answered = result.chapters.reduce((n, c) => n + c.questions.filter((q) => q.correctKeys.length > 0).length, 0);
  console.log(`\n=== ${opts.fileName} ===`);
  console.log(`Đọc được ${s.totalQuestions} câu trong ${s.totalChapters} chương (${total} ms)`);
  console.log(
    `Đáp án được đánh dấu bằng: ${s.markingMethod.label ?? s.markingMethod.feature} — nhận diện được ${answered}/${s.totalQuestions} câu`,
  );
  const ic = Object.entries(s.issueCounts);
  if (ic.length > 0) console.log('Cảnh báo/lỗi: ' + ic.map(([k, v]) => `${k}×${v}`).join(', '));
  for (const w of s.warnings) console.log(`! ${w}`);

  for (const [ci, ch] of result.chapters.entries()) {
    const nums = ch.questions.map((q) => q.originalNumber).filter((n): n is number => n !== null);
    const range = nums.length > 0 ? `Câu ${Math.min(...nums)}–${Math.max(...nums)}` : '';
    console.log(`\n[${ci + 1}] ${ch.title}  (${ch.questions.length} câu${range ? ' · ' + range : ''}${ch.detectedFrom !== 'heading' ? ' · ' + ch.detectedFrom : ''})`);
    for (const i of ch.issues) console.log(`   ⚠ ${i.message}`);
    console.log(
      '   ' +
        ch.questions
          .map((q, i) => `${q.originalNumber ?? `#${i + 1}`}-${q.correctKeys.join('') || '?'}`)
          .join('  '),
    );
    for (const q of ch.questions) {
      for (const i of q.issues) {
        const icon = i.severity === 'error' ? '✗' : i.severity === 'warning' ? '⚠' : 'ℹ';
        console.log(`   ${icon} Câu ${q.originalNumber ?? '?'} [${i.code}] ${i.message}`);
      }
      if (flag('questions')) {
        console.log(`     ${q.stem.slice(0, 100)}`);
        for (const o of q.options) console.log(`       ${q.correctKeys.includes(o.key) ? '✔' : ' '} ${o.key}. ${o.text.slice(0, 80)}`);
        console.log(`       → ${q.detectionReason}`);
      }
    }
  }
  if ((result.orphans?.length ?? 0) > 0) {
    console.log(`\nĐoạn văn không thuộc câu hỏi nào (${s.orphanLines}):`);
    for (const o of result.orphans!.slice(0, 15)) console.log(`   - ${o.text.slice(0, 100)}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
