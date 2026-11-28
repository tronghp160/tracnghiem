'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  BookOpen,
  ClipboardCheck,
  Play,
  RotateCcw,
  Star,
  Timer,
  Trash2,
} from 'lucide-react';
import { abandonAttemptAction } from '@/actions/attempt';
import { Block } from '@/components/lms/block';
import { LmsButton } from '@/components/lms/lms-button';
import {
  LmsTable,
  LmsTableBody,
  LmsTableCell,
  LmsTableHead,
  LmsTableHeaderCell,
  LmsTableRow,
} from '@/components/lms/lms-table';
import { SessionSetupDialog } from './session-setup-dialog';
import { DeckPartsSection } from './deck-parts-section';
import { LMS_I18N, formatDateTimeVi, formatScore } from '@/lib/i18n/vi';
import type { DeckOverview, DeckPartsOverview } from '@/lib/services/study-service';
import type { SessionMode } from '@/lib/validation/study';

export interface PastAttemptItem {
  id: string;
  attemptNumber: number | null;
  mode: string;
  title: string | null;
  state: string;
  startedAt: Date;
  finishedAt: Date | null;
  correctCount: number;
  totalCount: number;
  scoreOn10: string | null;
}

export interface LmsDeckLauncherProps {
  deckId: string;
  overview: DeckOverview;
  pastAttempts: PastAttemptItem[];
  highestScore: string | null;
  initialPartsOverview?: DeckPartsOverview;
}

function formatModeName(mode: string): string {
  switch (mode) {
    case 'exam':
      return 'Thi thử';
    case 'practice':
      return 'Luyện tập';
    case 'wrong_review':
      return 'Ôn câu sai';
    case 'starred':
      return 'Câu đặt cờ';
    default:
      return mode;
  }
}

export function LmsDeckLauncher({
  deckId,
  overview,
  pastAttempts,
  highestScore,
  initialPartsOverview,
}: LmsDeckLauncherProps) {
  const router = useRouter();
  const [setup, setSetup] = useState<{ mode: SessionMode; chapterIds: string[] } | null>(null);
  const [abandoning, setAbandoning] = useState(false);

  const { unfinished } = overview;
  const chapters = overview.chapters.filter((c) => c.total > 0);

  async function handleAbandon(sessionId: string) {
    if (!confirm('Bạn có chắc muốn bỏ lượt làm bài này không?')) return;
    setAbandoning(true);
    try {
      const res = await abandonAttemptAction(sessionId);
      if (res.ok) {
        toast.success('Đã bỏ lượt làm bài');
        router.refresh();
      } else {
        toast.error(res.error || 'Không thể bỏ lượt');
      }
    } catch {
      toast.error('Lỗi kết nối khi bỏ lượt');
    } finally {
      setAbandoning(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Khối Bắt đầu làm bài (Appendix A.5) */}
      <Block title="Bắt đầu làm bài" className="space-y-4">
        {/* Hộp lượt dở nếu có */}
        {unfinished && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="size-5 shrink-0 text-amber-700" />
              <div className="text-sm text-amber-900">
                <span className="font-semibold">
                  {LMS_I18N.unfinishedNotice(
                    `${formatModeName(unfinished.mode)}, câu ${unfinished.answered}/${unfinished.total}`,
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <LmsButton
                variant="primary"
                onClick={() => router.push(`/decks/${deckId}/attempts/${unfinished.id}?page=0`)}
                className="h-9 px-4 text-xs font-semibold"
                data-testid="resume"
              >
                <Play className="mr-1.5 size-3.5 fill-current" />
                {LMS_I18N.btnResumeAttempt}
              </LmsButton>

              <button
                type="button"
                onClick={() => handleAbandon(unfinished.id)}
                disabled={abandoning}
                className="inline-flex items-center gap-1 text-xs text-red-700 underline hover:text-red-900"
              >
                <Trash2 className="size-3" />
                {LMS_I18N.linkAbandonAttempt}
              </button>
            </div>
          </div>
        )}

        {/* 4 Nút tạo phiên (2x2 trên điện thoại, 4 cột trên desktop) */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4" data-testid="mode-buttons">
          <button
            type="button"
            onClick={() => setSetup({ mode: 'practice', chapterIds: [] })}
            className="flex min-h-14 items-center justify-start gap-2.5 rounded-lg border border-[var(--lms-border)] bg-white px-3 py-2 text-left text-xs font-semibold text-[var(--lms-text)] transition-all hover:border-[var(--lms-primary)] hover:bg-slate-50 active:scale-[0.98] sm:px-4 sm:text-sm"
            data-testid="mode-practice"
          >
            <BookOpen className="size-5 shrink-0 text-[var(--lms-primary)]" />
            <span>{LMS_I18N.btnPractice}</span>
          </button>

          <button
            type="button"
            onClick={() => setSetup({ mode: 'exam', chapterIds: [] })}
            className="flex min-h-14 items-center justify-start gap-2.5 rounded-lg border border-[var(--lms-border)] bg-white px-3 py-2 text-left text-xs font-semibold text-[var(--lms-text)] transition-all hover:border-indigo-600 hover:bg-slate-50 active:scale-[0.98] sm:px-4 sm:text-sm"
            data-testid="mode-exam"
          >
            <Timer className="size-5 shrink-0 text-indigo-600" />
            <span>{LMS_I18N.btnExam}</span>
          </button>

          <button
            type="button"
            disabled={overview.wrongCount === 0}
            onClick={() => setSetup({ mode: 'wrong_review', chapterIds: [] })}
            className="flex min-h-14 items-center justify-start gap-2.5 rounded-lg border border-[var(--lms-border)] bg-white px-3 py-2 text-left text-xs font-semibold text-[var(--lms-text)] transition-all hover:border-red-600 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
            data-testid="mode-wrong"
          >
            <RotateCcw className="size-5 shrink-0 text-red-600" />
            <span>{LMS_I18N.btnWrongReview(overview.wrongCount)}</span>
          </button>

          <button
            type="button"
            disabled={overview.starredCount === 0}
            onClick={() => setSetup({ mode: 'starred', chapterIds: [] })}
            className="flex min-h-14 items-center justify-start gap-2.5 rounded-lg border border-[var(--lms-border)] bg-white px-3 py-2 text-left text-xs font-semibold text-[var(--lms-text)] transition-all hover:border-amber-600 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
            data-testid="mode-starred"
          >
            <Star className="size-5 shrink-0 fill-amber-500 text-amber-500" />
            <span>{LMS_I18N.btnStarred(overview.starredCount)}</span>
          </button>
        </div>
      </Block>

      {/* 2. Khối Lộ trình học theo phần (Chia nhỏ bộ đề nhiều câu) */}
      <DeckPartsSection deckId={deckId} initialPartsOverview={initialPartsOverview} />

      {/* 3. Khối Các chương (Appendix A.5) */}
      <Block title="Các chương" className="space-y-4">
        {/* Mobile Chapter Cards (< md) */}
        <div className="space-y-2.5 md:hidden">
          {chapters.map((c) => {
            const correctPct = c.answered > 0 ? Math.round((c.correct / c.answered) * 100) : null;
            return (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--lms-border)] bg-white p-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--lms-text)]">{c.title}</p>
                  <p className="text-xs text-[var(--lms-text-muted)]">
                    Đã làm {c.answered}/{c.total} câu
                    {correctPct !== null ? ` · Đúng ${correctPct}%` : ''}
                  </p>
                </div>
                <LmsButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setSetup({ mode: 'practice', chapterIds: [c.id] })}
                  className="h-9 shrink-0 px-3.5 text-xs font-semibold"
                >
                  Luyện tập
                </LmsButton>
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto rounded border border-[var(--lms-border)] md:block">
          <LmsTable>
            <LmsTableHead>
              <LmsTableRow>
                <LmsTableHeaderCell className="text-left">Chương</LmsTableHeaderCell>
                <LmsTableHeaderCell className="w-24 text-center">Số câu</LmsTableHeaderCell>
                <LmsTableHeaderCell className="w-28 text-center">Đã làm</LmsTableHeaderCell>
                <LmsTableHeaderCell className="w-28 text-center">Tỉ lệ đúng</LmsTableHeaderCell>
                <LmsTableHeaderCell className="w-28 text-right">Hành động</LmsTableHeaderCell>
              </LmsTableRow>
            </LmsTableHead>
            <LmsTableBody>
              {chapters.map((c) => {
                const correctPct = c.answered > 0 ? Math.round((c.correct / c.answered) * 100) : 0;

                return (
                  <LmsTableRow key={c.id}>
                    <LmsTableCell className="font-medium text-[var(--lms-text)]">
                      {c.title}
                    </LmsTableCell>
                    <LmsTableCell className="text-center text-[var(--lms-text-muted)]">
                      {c.total}
                    </LmsTableCell>
                    <LmsTableCell className="text-center text-[var(--lms-text-muted)]">
                      {c.answered}/{c.total}
                    </LmsTableCell>
                    <LmsTableCell className="text-center">
                      {c.answered > 0 ? (
                        <span
                          className={
                            correctPct >= 80
                              ? 'font-semibold text-green-700'
                              : 'font-medium text-[var(--lms-text)]'
                          }
                        >
                          {correctPct}%
                        </span>
                      ) : (
                        <span className="text-[var(--lms-text-muted)]">—</span>
                      )}
                    </LmsTableCell>
                    <LmsTableCell className="text-right">
                      <LmsButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setSetup({ mode: 'practice', chapterIds: [c.id] })}
                        className="h-8 px-3 text-xs"
                      >
                        Luyện tập
                      </LmsButton>
                    </LmsTableCell>
                  </LmsTableRow>
                );
              })}
            </LmsTableBody>
          </LmsTable>
        </div>
      </Block>

      {/* 4. Tóm tắt các lượt làm bài trước (Appendix A.5) */}
      <Block title="Tóm tắt các lượt làm bài trước" className="space-y-4">
        {pastAttempts.length > 0 ? (
          <div className="space-y-3">
            {/* Mobile Past Attempt Cards (< md) */}
            <div className="space-y-2.5 md:hidden">
              {pastAttempts.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--lms-border)] bg-white p-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--lms-text)]">
                      <span>Lượt #{att.attemptNumber ?? '—'}</span>
                      <span>·</span>
                      <span>{formatModeName(att.mode)}</span>
                    </div>
                    <p className="text-xs text-[var(--lms-text-muted)]">
                      Đã nộp {formatDateTimeVi(att.finishedAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-[var(--lms-text)]">
                      {att.scoreOn10 ? `${formatScore(Number(att.scoreOn10))}/10` : '—'}
                    </p>
                    <Link
                      href={`/decks/${deckId}/attempts/${att.id}/review`}
                      className="text-xs font-semibold text-[var(--lms-primary)] underline"
                    >
                      Xem lại →
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto rounded border border-[var(--lms-border)] md:block">
              <LmsTable>
                <LmsTableHead>
                  <LmsTableRow>
                    <LmsTableHeaderCell className="w-16 text-center">Lượt</LmsTableHeaderCell>
                    <LmsTableHeaderCell className="w-28 text-left">Loại</LmsTableHeaderCell>
                    <LmsTableHeaderCell className="text-left">Trạng thái & Thời gian</LmsTableHeaderCell>
                    <LmsTableHeaderCell className="w-28 text-center">Điểm / 10,00</LmsTableHeaderCell>
                    <LmsTableHeaderCell className="w-24 text-right">Xem lại</LmsTableHeaderCell>
                  </LmsTableRow>
                </LmsTableHead>
                <LmsTableBody>
                  {pastAttempts.map((att) => (
                    <LmsTableRow key={att.id}>
                      <LmsTableCell className="text-center font-bold text-[var(--lms-text)]">
                        {att.attemptNumber ?? '—'}
                      </LmsTableCell>
                      <LmsTableCell className="text-left font-medium">
                        {formatModeName(att.mode)}
                      </LmsTableCell>
                      <LmsTableCell className="text-left text-xs text-[var(--lms-text-muted)]">
                        Đã xong · Đã nộp {formatDateTimeVi(att.finishedAt)}
                      </LmsTableCell>
                      <LmsTableCell className="text-center font-bold text-[var(--lms-text)]">
                        {att.scoreOn10 ? formatScore(Number(att.scoreOn10)) : '—'}
                      </LmsTableCell>
                      <LmsTableCell className="text-right">
                        <Link
                          href={`/decks/${deckId}/attempts/${att.id}/review`}
                          className="text-xs font-semibold text-[var(--lms-primary)] underline hover:text-[var(--lms-primary-hover)]"
                        >
                          Xem lại
                        </Link>
                      </LmsTableCell>
                    </LmsTableRow>
                  ))}
                </LmsTableBody>
              </LmsTable>
            </div>

            {highestScore && (
              <p className="text-right text-sm font-bold text-[var(--lms-text)]">
                {LMS_I18N.highestScore(formatScore(Number(highestScore)))}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--lms-text-muted)] italic">
            Chưa có lượt làm bài nào hoàn thành trước đây.
          </p>
        )}
      </Block>

      {/* Dialog thiết lập phiên */}
      {setup && (
        <SessionSetupDialog
          deckId={deckId}
          mode={setup.mode}
          chapters={chapters.map((c) => ({ id: c.id, title: c.title, total: c.total }))}
          initialChapterIds={setup.chapterIds}
          poolSize={
            setup.mode === 'wrong_review'
              ? overview.wrongCount
              : setup.mode === 'starred'
                ? overview.starredCount
                : undefined
          }
          onClose={() => setSetup(null)}
        />
      )}
    </div>
  );
}

export function DraftNotice({ deckId }: { deckId: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border-2 border-amber-400 bg-amber-50 p-4">
      <ClipboardCheck className="size-8 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold text-amber-950">Bộ đề chưa đối chiếu xong</p>
        <p className="text-sm text-slate-700">
          Hãy kiểm tra đáp án với file gốc, bấm &quot;Hoàn tất kiểm tra&quot; rồi mới bắt đầu học.
        </p>
      </div>
      <LmsButton variant="primary" asChild className="h-10">
        <Link href={`/decks/${deckId}/review`}>Tiếp tục đối chiếu</Link>
      </LmsButton>
    </div>
  );
}
