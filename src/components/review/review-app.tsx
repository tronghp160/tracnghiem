'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Cloud,
  CloudOff,
  Eye,
  List,
  Loader2,
  Printer,
  Rows3,
  Search,
  Undo2,
} from 'lucide-react';
import { finalizeDeck } from '@/actions/review';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { matchesFilter, matchesSearch, totals, type IssueFilterKind } from '@/lib/review/model';
import type { ReviewData } from '@/lib/review/types';
import { cn } from '@/lib/utils';
import { AnswerSheetView, CompactListView } from './alt-views';
import { ChapterFooter, ChapterHeader } from './chapter-header';
import { ChapterPicker, ChapterSidebar } from './chapter-nav';
import { QuestionList, type ListItem } from './question-list';
import { FinalizeDialog, TextPromptDialog } from './review-dialogs';
import {
  ReviewStoreProvider,
  useReview,
  useReviewStoreApi,
  type SaveStatus,
  type ViewMode,
} from './review-store';
import { useReviewActions } from './use-review-actions';

function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === 'saving') {
    return (
      <span className="flex items-center gap-1 text-sm text-slate-600" role="status">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Đang lưu…
      </span>
    );
  }
  if (status === 'dirty') {
    return (
      <span className="flex items-center gap-1 text-sm text-slate-600" role="status">
        <Cloud className="size-4" aria-hidden /> Chưa lưu
      </span>
    );
  }
  if (status === 'error') {
    return (
      <button type="button" onClick={onRetry} className="flex items-center gap-1 text-sm font-medium text-red-600 underline" role="status">
        <CloudOff className="size-4" aria-hidden /> Lỗi lưu — thử lại
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1 text-sm text-green-700" role="status" data-testid="save-status">
      <CheckCircle2 className="size-4" aria-hidden /> Đã lưu
    </span>
  );
}

const VIEW_MODES: { value: ViewMode; label: string; icon: typeof Rows3 }[] = [
  { value: 'detail', label: 'Chi tiết', icon: Rows3 },
  { value: 'sheet', label: 'Bảng đáp án', icon: ClipboardList },
  { value: 'compact', label: 'Danh sách gọn', icon: List },
];

function TopBar({ deckId, onFinish }: { deckId: string; onFinish: () => void }) {
  const store = useReviewStoreApi();
  const title = useReview((s) => s.title);
  const data = useReview((s) => s.data);
  const status = useReview((s) => s.status);
  const saveStatus = useReview((s) => s.saveStatus);
  const canUndo = useReview((s) => s.undoStack.length > 0);
  const viewMode = useReview((s) => s.viewMode);
  const t = useMemo(() => totals(data), [data]);
  const actions = useReviewActions();

  return (
    <div className="z-20 -mx-3 border-b sm:sticky sm:top-14 bg-white/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="truncate text-lg font-bold leading-tight">{title}</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
            <span data-testid="review-counts">
              {t.questions} câu · {data.chapters.length} chương
            </span>
            {t.errorQuestions > 0 ? (
              <button type="button" onClick={() => store.getState().setFilter('errors')} data-testid="badge-errors">
                <Badge className="gap-1 bg-red-100 text-red-700 hover:bg-red-200">
                  <CircleAlert aria-hidden /> {t.errorQuestions} lỗi
                </Badge>
              </button>
            ) : (
              <Badge className="bg-green-100 text-green-700 hover:bg-green-100" data-testid="badge-no-errors">
                Không có lỗi
              </Badge>
            )}
            {t.warningQuestions > 0 ? (
              <button type="button" onClick={() => store.getState().setFilter('warnings')} data-testid="badge-warnings">
                <Badge className="gap-1 bg-amber-100 text-amber-800 hover:bg-amber-200">
                  <AlertTriangle aria-hidden /> {t.warningQuestions} cảnh báo
                </Badge>
              </button>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SaveIndicator status={saveStatus} onRetry={() => void store.getState().flush()} />
          <Button
            variant="outline"
            size="sm"
            className="h-10"
            disabled={!canUndo}
            onClick={actions.undo}
            aria-label="Hoàn tác (Ctrl+Z)"
            data-testid="undo"
          >
            <Undo2 aria-hidden /> <span className="hidden sm:inline">Hoàn tác</span>
          </Button>
          <div className="flex rounded-lg border bg-slate-50 p-0.5" role="group" aria-label="Kiểu hiển thị">
            {VIEW_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => store.getState().setViewMode(m.value)}
                aria-pressed={viewMode === m.value}
                title={m.label}
                data-testid={`view-${m.value}`}
                className={cn(
                  'flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium',
                  viewMode === m.value ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900',
                )}
              >
                <m.icon className="size-4" aria-hidden />
                <span className="hidden md:inline">{m.label}</span>
              </button>
            ))}
          </div>
          <Button asChild variant="ghost" size="icon" className="hidden size-10 sm:inline-flex" title="Mở bảng đáp án để in">
            <Link href={`/decks/${deckId}/answer-sheet`} target="_blank" aria-label="Mở bảng đáp án để in">
              <Printer aria-hidden />
            </Link>
          </Button>
          <Button className="h-10 bg-green-700 hover:bg-green-800" onClick={onFinish} data-testid="finish-review">
            <CheckCircle2 aria-hidden /> {status === 'ready' ? 'Xong' : 'Hoàn tất kiểm tra'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function FilterBar({ data }: { data: ReviewData }) {
  const store = useReviewStoreApi();
  const filter = useReview((s) => s.filter);
  const search = useReview((s) => s.search);
  const t = useMemo(() => totals(data), [data]);
  const tabs: { value: IssueFilterKind; label: string; count?: number }[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'errors', label: 'Cần kiểm tra', count: t.errorQuestions },
    { value: 'warnings', label: 'Cảnh báo', count: t.warningQuestions },
    { value: 'edited', label: 'Đã sửa', count: t.editedQuestions },
  ];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc câu hỏi">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => store.getState().setFilter(tab.value)}
              aria-pressed={filter === tab.value}
              data-testid={`filter-${tab.value}`}
              className={cn(
                'h-10 rounded-full border px-3.5 text-sm font-medium transition-colors',
                filter === tab.value ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white hover:border-blue-400',
              )}
            >
              {tab.label}
              {tab.count !== undefined && tab.count > 0 ? <span className="ml-1 opacity-80">({tab.count})</span> : null}
            </button>
          ))}
        </div>
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" aria-hidden />
          <Input
            value={search}
            onChange={(e) => store.getState().setSearch(e.target.value)}
            placeholder='Tìm nội dung hoặc gõ "Câu 37"'
            className="h-10 pl-9 text-base"
            aria-label="Tìm câu hỏi"
            data-testid="search"
          />
        </div>
      </div>
    </div>
  );
}

function ReviewScreen({ deckId }: { deckId: string }) {
  const router = useRouter();
  const store = useReviewStoreApi();
  const actions = useReviewActions();
  const data = useReview((s) => s.data);
  const selectedChapterId = useReview((s) => s.selectedChapterId);
  const filter = useReview((s) => s.filter);
  const search = useReview((s) => s.search);
  const viewMode = useReview((s) => s.viewMode);
  const saveStatus = useReview((s) => s.saveStatus);
  const [finalizing, setFinalizing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [addingChapter, setAddingChapter] = useState(false);

  // ---- autosave: 1.5 s after the last change ----
  useEffect(() => {
    if (saveStatus !== 'dirty') return;
    const timer = setTimeout(() => void store.getState().flush(), 1500);
    return () => clearTimeout(timer);
  }, [data, saveStatus, store]);

  // ---- warn before leaving with unsaved work; try to save when leaving the page ----
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (store.getState().saveStatus !== 'saved') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
      if (store.getState().saveStatus !== 'saved') void store.getState().flush();
    };
  }, [store]);

  // ---- Ctrl+Z ----
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return;
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable)) return;
      e.preventDefault();
      actions.undo();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [actions]);

  const isFiltered = filter !== 'all' || search.trim() !== '';
  const chapter = data.chapters.find((c) => c.id === selectedChapterId) ?? data.chapters[0];

  const items: ListItem[] = useMemo(() => {
    if (!isFiltered) {
      return (chapter ? (data.questions[chapter.id] ?? []) : []).map((q) => ({ q }));
    }
    return data.chapters.flatMap((c) =>
      (data.questions[c.id] ?? [])
        .filter((q) => matchesFilter(q, filter) && matchesSearch(q, search))
        .map((q) => ({ q, chapterTitle: c.title })),
    );
  }, [data, chapter, isFiltered, filter, search]);

  const t = useMemo(() => totals(data), [data]);
  const unverified = data.chapters.filter((c) => !c.verified).length;

  function goToFirstError() {
    const first = data.chapters
      .flatMap((c) => data.questions[c.id] ?? [])
      .find((q) => !q.excluded && q.issues.some((i) => i.severity === 'error'));
    if (!first) return;
    const s = store.getState();
    s.setFilter('all');
    s.setSearch('');
    s.setViewMode('detail');
    s.selectChapter(first.chapterId);
    setTimeout(() => store.getState().focusQuestion(first.id), 80);
  }

  async function finish(excludeErrored: boolean) {
    setBusy(true);
    const saved = await store.getState().flushAll();
    if (!saved) {
      setBusy(false);
      toast.error(store.getState().saveError ?? 'Chưa lưu được các thay đổi. Hãy thử lại.');
      return;
    }
    const res = await finalizeDeck(deckId, { excludeErrored });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error, { duration: 8000 });
      return;
    }
    store.getState().setStatus('ready');
    toast.success(
      res.data.excluded > 0
        ? `Bộ đề sẵn sàng (${res.data.questionCount} câu, bỏ qua ${res.data.excluded} câu lỗi).`
        : `Bộ đề sẵn sàng với ${res.data.questionCount} câu.`,
    );
    router.push(`/decks/${deckId}`);
  }

  if (data.chapters.length === 0) {
    return (
      <div className="space-y-4 rounded-2xl border border-dashed bg-white p-8 text-center">
        <p className="text-slate-600">Bộ đề chưa có chương nào.</p>
        <Button onClick={() => setAddingChapter(true)}>Thêm chương</Button>
        {addingChapter ? (
          <TextPromptDialog
            open
            onOpenChange={(o) => !o && setAddingChapter(false)}
            title="Thêm chương"
            label="Tên chương"
            initial="Chương 1"
            confirmLabel="Thêm"
            onConfirm={(title) => actions.addChapter(title)}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <TopBar deckId={deckId} onFinish={() => setFinalizing(true)} />

      <div className="lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-6">
        <aside className="hidden lg:block">
          <div className="sticky top-36 max-h-[calc(100vh-10rem)] overflow-y-auto pr-1">
            <ChapterSidebar onAddChapter={() => setAddingChapter(true)} />
          </div>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="lg:hidden">
            <ChapterPicker onAddChapter={() => setAddingChapter(true)} />
          </div>
          <FilterBar data={data} />

          {isFiltered ? (
            <p className="flex items-center gap-2 text-sm text-slate-600" data-testid="filter-info">
              <Eye className="size-4" aria-hidden /> Đang hiển thị <b>{items.length}</b> câu khớp bộ lọc (trong tất cả các chương).
              <button
                type="button"
                className="text-blue-600 underline"
                onClick={() => {
                  store.getState().setFilter('all');
                  store.getState().setSearch('');
                }}
              >
                Bỏ lọc
              </button>
            </p>
          ) : chapter ? (
            <ChapterHeader chapter={chapter} />
          ) : null}

          {viewMode === 'detail' ? <QuestionList items={items} chapters={data.chapters} /> : null}
          {viewMode === 'sheet' ? <AnswerSheetView items={items} /> : null}
          {viewMode === 'compact' ? <CompactListView items={items} chapters={data.chapters} /> : null}

          {!isFiltered && chapter ? <ChapterFooter chapter={chapter} /> : null}
        </div>
      </div>

      {finalizing ? (
        <FinalizeDialog
          open
          onOpenChange={(o) => !o && setFinalizing(false)}
          errorCount={t.errorQuestions}
          unverifiedChapters={unverified}
          busy={busy}
          onGoToFirstError={goToFirstError}
          onFinish={finish}
        />
      ) : null}
      {addingChapter ? (
        <TextPromptDialog
          open
          onOpenChange={(o) => !o && setAddingChapter(false)}
          title="Thêm chương"
          label="Tên chương"
          initial="Chương mới"
          confirmLabel="Thêm chương"
          onConfirm={(title) => actions.addChapter(title, chapter?.id)}
        />
      ) : null}
    </div>
  );
}

export function ReviewApp({
  deckId,
  title,
  status,
  data,
}: {
  deckId: string;
  title: string;
  status: 'draft' | 'ready';
  data: ReviewData;
}) {
  return (
    <ReviewStoreProvider init={{ deckId, title, status, data }}>
      <ReviewScreen deckId={deckId} />
    </ReviewStoreProvider>
  );
}

