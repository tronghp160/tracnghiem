'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { LayoutGrid, WifiOff } from 'lucide-react';
import {
  checkAnswerAction,
  finishAttemptAction,
  saveAnswerAction,
  savePositionAction,
  toggleFlagAction,
} from '@/actions/attempt';
import { PageNav } from './page-nav';
import { NavigationBlock, type NavItemState } from './navigation-block';
import { TimerBlock } from './timer-block';
import { QuestionBlock } from './question-block';
import { QuickFixDialog } from '@/components/study/quick-fix-dialog';
import { LmsButton } from '@/components/lms/lms-button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { LMS_I18N } from '@/lib/i18n/vi';
import { pageOfSlot } from '@/lib/attempt/pure';
import type { AttemptNavItem, AttemptQuestionView } from '@/lib/queries/attempt';

export interface AttemptClientProps {
  session: {
    id: string;
    deckId: string;
    title: string;
    mode: 'practice' | 'exam' | 'wrong_review' | 'starred';
    attemptNumber: number;
    questionsPerPage: number;
    currentPage: number;
    timeLimitSec: number | null;
    startedAt: string;
    state: string;
    totalCount: number;
  };
  deck: {
    id: string;
    title: string;
    subject: string | null;
    isOwner: boolean;
  };
  questions: AttemptQuestionView[];
  navItems: AttemptNavItem[];
  serverNow: number;
  pageCount: number;
}

export function AttemptClient({
  session,
  deck,
  questions,
  navItems: initialNavItems,
  serverNow,
  pageCount,
}: AttemptClientProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Local state for answers & flags & check results
  const [answers, setAnswers] = useState<Record<string, string | null>>(() => {
    const init: Record<string, string | null> = {};
    for (const q of questions) {
      init[q.id] = q.chosenKey;
    }
    return init;
  });

  const [flags, setFlags] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const item of initialNavItems) {
      init[item.questionId] = item.flagged;
    }
    return init;
  });

  const [checks, setChecks] = useState<
    Record<
      string,
      {
        checked: boolean;
        isCorrect: boolean | null;
        correctKeys?: string[];
        correctDisplay?: string;
      }
    >
  >(() => {
    const init: Record<
      string,
      {
        checked: boolean;
        isCorrect: boolean | null;
        correctKeys?: string[];
        correctDisplay?: string;
      }
    > = {};
    for (const q of questions) {
      init[q.id] = {
        checked: q.checked,
        isCorrect: q.isCorrect ?? null,
        correctKeys: q.correctKeys,
        correctDisplay: q.correctDisplay,
      };
    }
    return init;
  });

  const [saveStates, setSaveStates] = useState<Record<string, 'idle' | 'saving' | 'saved'>>({});
  const [navItems, setNavItems] = useState<NavItemState[]>(initialNavItems);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [quickFixQuestion, setQuickFixQuestion] = useState<AttemptQuestionView | null>(null);
  const [checkingIds, setCheckingIds] = useState<Record<string, boolean>>({});
  const [navSheetOpen, setNavSheetOpen] = useState(false);

  // Debounced save position timer
  const savePosTimerRef = useRef<NodeJS.Timeout | null>(null);
  // Debounced save answer timers per question
  const saveTimersRef = useRef<Record<string, NodeJS.Timeout>>({});
  // Mobile horizontal swipe tracking
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Monitor online status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Warn on unload if unsaved answers
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingCount > 0) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [pendingCount]);

  // Answer selection handler (optimistic + debounced save)
  const handleSelectOption = useCallback(
    (questionId: string, slot: number, key: string | null) => {
      setAnswers((prev) => ({ ...prev, [questionId]: key }));
      setSaveStates((prev) => ({ ...prev, [questionId]: 'saving' }));

      // Update navItems
      setNavItems((prev) =>
        prev.map((item) => (item.slot === slot ? { ...item, answered: key !== null } : item)),
      );

      // Debounce saving
      if (saveTimersRef.current[questionId]) {
        clearTimeout(saveTimersRef.current[questionId]);
      }

      setPendingCount((p) => p + 1);

      saveTimersRef.current[questionId] = setTimeout(async () => {
        try {
          const res = await saveAnswerAction(session.id, questionId, key);
          setPendingCount((p) => Math.max(0, p - 1));
          if (res.ok) {
            setSaveStates((prev) => ({ ...prev, [questionId]: 'saved' }));
          } else {
            setSaveStates((prev) => ({ ...prev, [questionId]: 'idle' }));
            toast.error(res.error || 'Lỗi lưu câu trả lời');
          }
        } catch {
          setPendingCount((p) => Math.max(0, p - 1));
          setSaveStates((prev) => ({ ...prev, [questionId]: 'idle' }));
          toast.error('Mất kết nối mạng, câu trả lời sẽ được gửi khi có mạng');
        }
      }, 300);
    },
    [session.id],
  );

  // Toggle flag handler (optimistic)
  const handleToggleFlag = useCallback(
    async (questionId: string, slot: number) => {
      const nextFlag = !flags[questionId];
      setFlags((prev) => ({ ...prev, [questionId]: nextFlag }));
      setNavItems((prev) =>
        prev.map((item) => (item.slot === slot ? { ...item, flagged: nextFlag } : item)),
      );

      try {
        const res = await toggleFlagAction(session.id, questionId);
        if (!res.ok) {
          // Revert
          setFlags((prev) => ({ ...prev, [questionId]: !nextFlag }));
          setNavItems((prev) =>
            prev.map((item) => (item.slot === slot ? { ...item, flagged: !nextFlag } : item)),
          );
          toast.error(res.error || 'Lỗi đặt cờ');
        }
      } catch {
        // Revert
        setFlags((prev) => ({ ...prev, [questionId]: !nextFlag }));
        setNavItems((prev) =>
          prev.map((item) => (item.slot === slot ? { ...item, flagged: !nextFlag } : item)),
        );
        toast.error('Lỗi kết nối khi đặt cờ');
      }
    },
    [flags, session.id],
  );

  // Practice check answer handler
  const handleCheckAnswer = useCallback(
    async (questionId: string, slot: number) => {
      setCheckingIds((prev) => ({ ...prev, [questionId]: true }));
      try {
        const res = await checkAnswerAction(session.id, questionId);
        if (res.ok) {
          const data = res.data;
          setChecks((prev) => ({
            ...prev,
            [questionId]: {
              checked: true,
              isCorrect: data.isCorrect,
              correctKeys: data.correctKeys,
              correctDisplay: data.correctDisplay,
            },
          }));
          setNavItems((prev) =>
            prev.map((item) =>
              item.slot === slot
                ? { ...item, checked: true, isCorrect: data.isCorrect }
                : item,
            ),
          );
        } else {
          toast.error(res.error || 'Lỗi kiểm tra câu hỏi');
        }
      } catch {
        toast.error('Lỗi mạng khi kiểm tra câu hỏi');
      } finally {
        setCheckingIds((prev) => ({ ...prev, [questionId]: false }));
      }
    },
    [session.id],
  );

  // Navigation handlers
  const handleNavigatePage = useCallback(
    (page: number, targetSlot?: number) => {
      if (page < 0 || page >= pageCount) return;

      // Debounce saving current position to DB
      if (savePosTimerRef.current) clearTimeout(savePosTimerRef.current);
      savePosTimerRef.current = setTimeout(() => {
        void savePositionAction(session.id, page);
      }, 500);

      const targetHash = targetSlot ? `#q${targetSlot}` : '';
      startTransition(() => {
        router.push(`/decks/${deck.id}/attempts/${session.id}?page=${page}${targetHash}`);
      });
    },
    [deck.id, pageCount, router, session.id],
  );

  const handleSelectSlot = useCallback(
    (slot: number) => {
      const targetPage = pageOfSlot(slot, session.questionsPerPage);
      if (targetPage === session.currentPage) {
        const el = document.getElementById(`q${slot}`);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      } else {
        handleNavigatePage(targetPage, slot);
      }
    },
    [handleNavigatePage, session.currentPage, session.questionsPerPage],
  );

  const handleFinishAttempt = useCallback(() => {
    router.push(`/decks/${deck.id}/attempts/${session.id}/summary`);
  }, [deck.id, router, session.id]);

  const handleTimerExpire = useCallback(async () => {
    toast.info('Đã hết thời gian. Bài làm đang được nộp tự động...');
    try {
      await finishAttemptAction(session.id);
      router.push(`/decks/${deck.id}/attempts/${session.id}/review`);
    } catch {
      router.push(`/decks/${deck.id}/attempts/${session.id}/review`);
    }
  }, [deck.id, router, session.id]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if focus is in input / textarea
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return;
      }

      const activeQ = questions[0];
      if (!activeQ) return;

      const key = e.key.toLowerCase();

      // Number keys 1-4 or a-d to choose option
      const optIndex = ['1', '2', '3', '4'].indexOf(key) >= 0
        ? ['1', '2', '3', '4'].indexOf(key)
        : ['a', 'b', 'c', 'd'].indexOf(key);

      if (optIndex >= 0 && optIndex < activeQ.options.length) {
        const targetOption = activeQ.options[optIndex];
        if (targetOption && !checks[activeQ.id]?.checked) {
          e.preventDefault();
          handleSelectOption(activeQ.id, activeQ.slot, targetOption.key);
        }
      }

      // F: toggle flag
      if (key === 'f') {
        e.preventDefault();
        handleToggleFlag(activeQ.id, activeQ.slot);
      }

      // ArrowLeft: prev page
      if (e.key === 'ArrowLeft' && session.currentPage > 0) {
        e.preventDefault();
        handleNavigatePage(session.currentPage - 1);
      }

      // ArrowRight: next page
      if (e.key === 'ArrowRight' && session.currentPage < pageCount - 1) {
        e.preventDefault();
        handleNavigatePage(session.currentPage + 1);
      }

      // Enter: check answer (practice) or finish if last page
      if (e.key === 'Enter') {
        if (session.mode !== 'exam' && !checks[activeQ.id]?.checked && answers[activeQ.id]) {
          e.preventDefault();
          handleCheckAnswer(activeQ.id, activeQ.slot);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    answers,
    checks,
    handleCheckAnswer,
    handleNavigatePage,
    handleSelectOption,
    handleToggleFlag,
    pageCount,
    questions,
    session.currentPage,
    session.mode,
  ]);

  const currentSlots = questions.map((q) => q.slot);

  return (
    <div className="relative">
      {/* Offline banner */}
      {!isOnline && (
        <div className="mb-4 flex items-center gap-2 rounded border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
          <WifiOff className="size-4 shrink-0" />
          <span>Mất kết nối — câu trả lời sẽ được lưu khi có mạng lại.</span>
        </div>
      )}

      {/* Mobile sticky top bar (< lg) */}
      <div className="sticky top-[calc(48px+env(safe-area-inset-top,0px))] z-30 -mx-3 mb-4 flex items-center justify-between border-b border-[var(--lms-border)] bg-white/95 px-3 py-2.5 shadow-xs backdrop-blur-md sm:-mx-4 lg:hidden">
        <span className="text-sm font-semibold text-[var(--lms-text)]">
          Câu {currentSlots[0] ?? 1}/{session.totalCount}
        </span>

        {session.timeLimitSec && (
          <TimerBlock
            startedAt={session.startedAt}
            timeLimitSec={session.timeLimitSec}
            serverNow={serverNow}
            onExpire={handleTimerExpire}
            compact
          />
        )}

        <LmsButton
          variant="secondary"
          size="sm"
          onClick={() => setNavSheetOpen(true)}
          className="h-9 gap-1.5 px-3 text-xs font-medium"
          aria-label="Mở bảng điều hướng câu hỏi"
        >
          <LayoutGrid className="size-3.5" aria-hidden />
          <span>Điều hướng</span>
        </LmsButton>
      </div>

      {/* Main Grid: Main column (Questions) + Sidebar (300px) */}
      <div
        className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) >= 70 && Math.abs(dx) > Math.abs(dy) * 2.2) {
            if (dx < 0 && session.currentPage < pageCount - 1) {
              handleNavigatePage(session.currentPage + 1);
            } else if (dx > 0 && session.currentPage > 0) {
              handleNavigatePage(session.currentPage - 1);
            }
          }
        }}
      >
        {/* Left column: Questions & PageNav */}
        <section className="space-y-5 pb-28 lg:space-y-6 lg:pb-0" aria-label="Nội dung câu hỏi">
          {questions.map((q) => {
            const checkInfo = checks[q.id];
            const isQChecked = checkInfo?.checked ?? q.checked;
            const isQCorrect = checkInfo?.isCorrect ?? q.isCorrect;
            const correctKeys = checkInfo?.correctKeys ?? q.correctKeys ?? [];
            const correctDisplay = checkInfo?.correctDisplay ?? q.correctDisplay;
            const chosenKey = answers[q.id] ?? null;
            const isFlagged = flags[q.id] ?? q.flagged;
            const saveState = saveStates[q.id] ?? 'idle';

            return (
              <QuestionBlock
                key={q.id}
                slot={q.slot}
                infoProps={{
                  mode: session.mode,
                  answered: chosenKey !== null,
                  flagged: isFlagged,
                  checked: isQChecked,
                  isCorrect: isQCorrect,
                  points: 1,
                  isOwner: deck.isOwner,
                  saveState,
                  onToggleFlag: () => handleToggleFlag(q.id, q.slot),
                  onQuickFix: () => setQuickFixQuestion(q),
                }}
                formulationProps={{
                  questionId: q.id,
                  stem: q.stem,
                  options: q.options,
                  chosenKey,
                  mode: session.mode,
                  checked: isQChecked,
                  isCorrect: isQCorrect,
                  correctKeys,
                  correctDisplay,
                  originalNumber: q.originalNumber,
                  chapterTitle: q.chapterTitle,
                  isChecking: checkingIds[q.id] ?? false,
                  onSelectOption: (key) => handleSelectOption(q.id, q.slot, key),
                  onClearOption: () => handleSelectOption(q.id, q.slot, null),
                  onCheckAnswer: () => handleCheckAnswer(q.id, q.slot),
                }}
              />
            );
          })}

          {/* Page navigation */}
          <PageNav
            currentPage={session.currentPage}
            pageCount={pageCount}
            onPrevPage={() => handleNavigatePage(session.currentPage - 1)}
            onNextPage={() => handleNavigatePage(session.currentPage + 1)}
            onFinish={handleFinishAttempt}
          />

          {/* Desktop keyboard shortcut hints */}
          <div className="hidden border-t border-[var(--lms-border)] pt-4 text-xs text-[var(--lms-text-muted)] lg:block">
            <span className="font-semibold">Phím tắt:</span> 1–4 hoặc A–D chọn phương án · F đặt cờ · ←/→ đổi trang · Enter kiểm tra.
          </div>
        </section>

        {/* Right column (Desktop Sidebar: 300px, sticky) */}
        <aside className="hidden space-y-4 lg:sticky lg:top-4 lg:block" aria-label="Bảng điều hướng và thời gian">
          <TimerBlock
            startedAt={session.startedAt}
            timeLimitSec={session.timeLimitSec}
            serverNow={serverNow}
            onExpire={handleTimerExpire}
          />

          <NavigationBlock
            items={navItems}
            currentSlots={currentSlots}
            onSelectSlot={handleSelectSlot}
            onFinishAttempt={handleFinishAttempt}
            columns={7}
          />
        </aside>
      </div>

      {/* Mobile Navigation Sheet */}
      <Sheet open={navSheetOpen} onOpenChange={setNavSheetOpen}>
        <SheetContent side="bottom" className="lms pb-safe-bar max-h-[85vh] overflow-y-auto rounded-t-2xl p-4">
          <SheetHeader className="mb-2 text-left">
            <SheetTitle className="text-base font-bold text-[var(--lms-text)]">
              {LMS_I18N.navigationTitle}
            </SheetTitle>
          </SheetHeader>
          <NavigationBlock
            items={navItems}
            currentSlots={currentSlots}
            columns={6}
            onSelectSlot={(slot) => {
              setNavSheetOpen(false);
              handleSelectSlot(slot);
            }}
            onFinishAttempt={() => {
              setNavSheetOpen(false);
              handleFinishAttempt();
            }}
          />
        </SheetContent>
      </Sheet>

      {/* Quick fix dialog for deck owner */}
      {quickFixQuestion && (
        <QuickFixDialog
          questionId={quickFixQuestion.id}
          stem={quickFixQuestion.stem}
          options={quickFixQuestion.options}
          currentKeys={quickFixQuestion.correctKeys ?? []}
          onSaved={(newKeys) => {
            const currentAns = answers[quickFixQuestion.id];
            const isNowCorrect =
              currentAns != null &&
              newKeys.length === 1 &&
              newKeys[0] === currentAns;
            setChecks((prev) => ({
              ...prev,
              [quickFixQuestion.id]: {
                ...prev[quickFixQuestion.id],
                checked: true,
                isCorrect: isNowCorrect,
                correctKeys: newKeys,
              },
            }));
            setNavItems((prev) =>
              prev.map((item) =>
                item.slot === quickFixQuestion.slot
                  ? { ...item, checked: true, isCorrect: isNowCorrect }
                  : item,
              ),
            );
            setQuickFixQuestion(null);
            router.refresh();
          }}
          onClose={() => setQuickFixQuestion(null)}
        />
      )}
    </div>
  );
}
