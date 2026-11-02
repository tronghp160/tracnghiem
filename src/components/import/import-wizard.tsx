'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import type { ActionResult } from '@/lib/action-error';
import { abortDraftDeck, appendDraftBatch, createDraftDeck, replaceDeck, reportImportFailure } from '@/actions/deck';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { buildBatches, countBatchQuestions } from '@/lib/import/batches';
import { defaultTitle, validateImportFile } from '@/lib/import/files';
import type { MarkingHint, ParseResult } from '@/lib/parser';
import { ParserClient } from '@/lib/workers/parser-client';
import type { ParsedFileInfo, ProgressInfo, WorkerOptions, WorkerResponse } from '@/lib/workers/parser-api';
import { cn } from '@/lib/utils';
import { FileDropzone } from './file-dropzone';
import { ImportOptions } from './import-options';
import { ParseProgress } from './parse-progress';
import { PasteTab } from './paste-tab';
import { ParseSummaryView } from './parse-summary';

type Step = 'select' | 'reading' | 'summary' | 'saving';
type InputMode = 'file' | 'paste';

const STEPS: { id: Step | 'summary'; label: string }[] = [
  { id: 'select', label: 'Chọn file' },
  { id: 'reading', label: 'Đang đọc' },
  { id: 'summary', label: 'Tóm tắt' },
];

function Stepper({ step }: { step: Step }) {
  const active = step === 'saving' ? 'summary' : step;
  const activeIndex = STEPS.findIndex((s) => s.id === active);
  return (
    <ol className="flex items-center justify-center gap-2 text-sm" aria-label="Các bước">
      {STEPS.map((s, i) => (
        <li key={s.id} className="flex items-center gap-2">
          <span
            className={cn(
              'flex size-7 items-center justify-center rounded-full text-xs font-semibold',
              i < activeIndex && 'bg-green-700 text-white',
              i === activeIndex && 'bg-blue-600 text-white',
              i > activeIndex && 'bg-slate-200 text-slate-600',
            )}
            aria-current={i === activeIndex ? 'step' : undefined}
          >
            {i < activeIndex ? '✓' : i + 1}
          </span>
          <span className={cn('hidden sm:inline', i === activeIndex ? 'font-semibold' : 'text-slate-600')}>
            {s.label}
          </span>
          {i < STEPS.length - 1 ? <span className="h-px w-6 bg-slate-300 sm:w-10" aria-hidden /> : null}
        </li>
      ))}
    </ol>
  );
}

export interface ReplaceTarget {
  id: string;
  title: string;
  subject: string | null;
}

export function ImportWizard({
  maxFileMb,
  remainingDecks,
  replaceTarget,
}: {
  maxFileMb: number;
  remainingDecks: number;
  /** set when the user chose "Thay bằng file mới" on an existing deck */
  replaceTarget?: ReplaceTarget;
}) {
  const router = useRouter();
  const parserRef = useRef<ParserClient | null>(null);
  const getParser = () => (parserRef.current ??= new ParserClient());
  useEffect(() => () => parserRef.current?.dispose(), []);

  const [step, setStep] = useState<Step>('select');
  const [inputMode, setInputMode] = useState<InputMode>('file');
  const [files, setFiles] = useState<File[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [title, setTitle] = useState(replaceTarget?.title ?? '');
  const [titleTouched, setTitleTouched] = useState(!!replaceTarget);
  const [subject, setSubject] = useState(replaceTarget?.subject ?? '');
  const [chapterMode, setChapterMode] = useState<WorkerOptions['chapterMode']>('perFile');
  const [hint, setHint] = useState<MarkingHint>('auto');
  const [progress, setProgress] = useState<ProgressInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<{ result: ParseResult; files: ParsedFileInfo[] } | null>(null);
  const [rereading, setRereading] = useState(false);
  const [saved, setSaved] = useState<{ done: number; total: number } | null>(null);

  const effectiveChapterMode: WorkerOptions['chapterMode'] =
    inputMode === 'paste' || files.length <= 1 ? 'auto' : chapterMode;

  const addFiles = useCallback(
    (incoming: File[]) => {
      const ok: File[] = [];
      for (const f of incoming) {
        const problem = validateImportFile(f, maxFileMb);
        if (problem) toast.error(problem, { duration: 8000 });
        else ok.push(f);
      }
      if (ok.length === 0) return;
      setFiles((prev) => {
        const next = [...prev];
        for (const f of ok) {
          if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
        }
        if (!titleTouched) setTitle(defaultTitle(next));
        return next;
      });
    },
    [maxFileMb, titleTouched],
  );

  const removeFile = (i: number) =>
    setFiles((prev) => {
      const next = prev.filter((_, k) => k !== i);
      if (!titleTouched) setTitle(defaultTitle(next));
      return next;
    });

  const moveFile = (i: number, dir: -1 | 1) =>
    setFiles((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      if (!titleTouched) setTitle(defaultTitle(next));
      return next;
    });

  const workerOptions = (h: MarkingHint = hint): WorkerOptions => ({
    markingHint: h,
    chapterMode: effectiveChapterMode,
  });

  function fail(message: string, fileNames: string[], startedAt: number) {
    setError(message);
    setStep('select');
    void reportImportFailure({
      fileNames,
      errorMessage: message.slice(0, 500),
      durationMs: Math.round(performance.now() - startedAt),
    });
  }

  async function start() {
    setError(null);
    const hasInput = inputMode === 'file' ? files.length > 0 : pasteText.trim().length > 0;
    if (!hasInput) {
      setError(inputMode === 'file' ? 'Hãy chọn ít nhất một file .docx.' : 'Hãy dán nội dung đề cương vào ô bên dưới.');
      return;
    }
    if (remainingDecks <= 0 && !replaceTarget) {
      setError('Bạn đã đạt giới hạn số bộ đề. Hãy xoá bớt bộ đề cũ rồi thử lại.');
      return;
    }
    const t0 = performance.now();
    setStep('reading');
    setProgress(null);
    setHint('auto');
    const names = inputMode === 'file' ? files.map((f) => f.name) : ['(dán văn bản)'];
    const parser = getParser();
    const res: WorkerResponse =
      inputMode === 'file'
        ? await parser.parseFiles(files, workerOptions('auto'), setProgress)
        : await parser.parseText(pasteText, title.trim() || 'Văn bản dán', workerOptions('auto'));
    if (!res.ok) {
      fail(res.message, names, t0);
      return;
    }
    if (res.result.summary.totalQuestions === 0) {
      fail(
        'Không tìm thấy câu hỏi nào. Hãy kiểm tra đề cương có dạng "Câu 1: … A. … B. …" (xem hướng dẫn) rồi thử lại.',
        names,
        t0,
      );
      return;
    }
    setParsed({ result: res.result, files: res.files });
    if (!title.trim()) setTitle(inputMode === 'file' ? defaultTitle(files) : 'Đề cương dán');
    setStep('summary');
  }

  async function changeHint(h: MarkingHint) {
    setHint(h);
    setRereading(true);
    const res = await getParser().reparse(workerOptions(h), () => undefined);
    setRereading(false);
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    setParsed({ result: res.result, files: res.files });
  }

  async function save() {
    if (!parsed) return;
    const trimmed = title.trim();
    if (!trimmed) {
      toast.error('Tên bộ đề không được để trống.');
      setStep('select');
      return;
    }
    const { result, files: sourceFiles } = parsed;
    const batches = buildBatches(result.chapters);
    if (batches.length === 0) {
      toast.error('Không có câu hỏi nào để lưu.');
      return;
    }
    setStep('saving');
    let done = 0;
    const total = result.summary.totalQuestions;
    setSaved({ done, total });

    let deckId: string | null = null;
    for (const [i, batch] of batches.entries()) {
      const isLast = i === batches.length - 1;
      const res: ActionResult<{ deckId?: string; questionCount: number }> =
        i === 0
          ? await createDraftDeck({
              title: trimmed,
              subject: subject.trim() || null,
              sourceFiles,
              parseSummary: result.summary,
              totalQuestions: total,
              chapters: batch,
              final: isLast,
              forReplace: !!replaceTarget,
            })
          : await appendDraftBatch(deckId as string, { chapters: batch, final: isLast });
      if (!res.ok) {
        toast.error(res.error, { duration: 8000 });
        if (deckId) await abortDraftDeck(deckId, res.error);
        setStep('summary');
        setSaved(null);
        return;
      }
      if (i === 0) deckId = res.data.deckId ?? null;
      done += countBatchQuestions(batch);
      setSaved({ done, total });
    }
    if (replaceTarget && deckId) {
      const replaced = await replaceDeck(replaceTarget.id, deckId);
      if (!replaced.ok) {
        toast.error(replaced.error, { duration: 8000 });
        await abortDraftDeck(deckId, replaced.error);
        setStep('summary');
        setSaved(null);
        return;
      }
      toast.success(
        `Đã thay nội dung bộ đề. Giữ lại thống kê của ${replaced.data.matched}/${replaced.data.total} câu không đổi nội dung.`,
        { duration: 8000 },
      );
      router.push(`/decks/${replaceTarget.id}/review`);
      return;
    }
    toast.success('Đã lưu bộ đề. Hãy đối chiếu lại từng câu nhé!');
    router.push(`/decks/${deckId}/review`);
  }

  function backToStart() {
    setParsed(null);
    setError(null);
    setStep('select');
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <Stepper step={step} />

      {step === 'select' ? (
        <div className="space-y-4">
          {error ? (
            <Alert variant="destructive" className="border-red-300 bg-red-50" data-testid="import-error">
              <AlertTitle>Chưa đọc được</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as InputMode)}>
            <TabsList className="h-11 w-full sm:w-auto">
              <TabsTrigger value="file" className="h-9 flex-1 px-4 text-base sm:flex-none">
                Tải file Word
              </TabsTrigger>
              <TabsTrigger value="paste" className="h-9 flex-1 px-4 text-base sm:flex-none">
                Dán văn bản
              </TabsTrigger>
            </TabsList>
            <TabsContent value="file" className="mt-4">
              <FileDropzone files={files} onAdd={addFiles} onRemove={removeFile} onMove={moveFile} />
            </TabsContent>
            <TabsContent value="paste" className="mt-4">
              <PasteTab value={pasteText} onChange={setPasteText} />
            </TabsContent>
          </Tabs>

          {replaceTarget ? (
            <Alert className="border-blue-300 bg-blue-50" data-testid="replace-banner">
              <AlertTitle>Thay nội dung bộ đề &quot;{replaceTarget.title}&quot;</AlertTitle>
              <AlertDescription>
                Thống kê (đúng/sai, ★) của những câu giữ nguyên nội dung sẽ được giữ lại. Lịch sử các phiên học cũ sẽ bị xoá và bạn cần đối chiếu lại sau khi thay.
              </AlertDescription>
            </Alert>
          ) : null}
          <ImportOptions
            hideNames={!!replaceTarget}
            title={title}
            subject={subject}
            onTitleChange={(v) => {
              setTitle(v);
              setTitleTouched(true);
            }}
            onSubjectChange={setSubject}
            chapterMode={chapterMode}
            onChapterModeChange={setChapterMode}
            fileCount={inputMode === 'file' ? files.length : 0}
          />

          <Button className="h-12 w-full text-base" size="lg" onClick={start} data-testid="start-import">
            {error ? <RotateCcw aria-hidden /> : null}
            {error ? 'Thử lại' : 'Đọc file'}
          </Button>
        </div>
      ) : null}

      {step === 'reading' ? <ParseProgress progress={progress} /> : null}

      {step === 'summary' && parsed ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
            <span className="truncate">
              Bộ đề: <b className="text-slate-900">{title || 'Chưa đặt tên'}</b>
            </span>
            <Button variant="ghost" size="sm" className="h-9" onClick={backToStart}>
              <ArrowLeft aria-hidden /> Chọn lại
            </Button>
          </div>
          <ParseSummaryView result={parsed.result} hint={hint} onHintChange={changeHint} busy={rereading} />
          <div className="sticky bottom-3 z-10">
            <Button
              size="lg"
              className="h-14 w-full text-base shadow-lg"
              onClick={save}
              disabled={rereading}
              data-testid="save-deck"
            >
              <CheckCircle2 aria-hidden /> Lưu &amp; đối chiếu từng câu
            </Button>
          </div>
        </div>
      ) : null}

      {step === 'saving' ? (
        <div
          className="flex flex-col items-center gap-4 rounded-2xl border bg-white px-4 py-12 text-center"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="size-10 animate-spin text-blue-600" aria-hidden />
          <p className="text-lg font-semibold">
            Đang lưu {saved?.done ?? 0}/{saved?.total ?? 0} câu…
          </p>
          <Progress
            value={saved && saved.total > 0 ? Math.round((saved.done / saved.total) * 100) : 0}
            className="h-2 w-full max-w-sm"
            aria-label="Tiến độ lưu"
          />
        </div>
      ) : null}
    </div>
  );
}
