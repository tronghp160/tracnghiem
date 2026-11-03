import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Block } from '@/components/lms/block';
import { Breadcrumb } from '@/components/lms/breadcrumb';
import { LmsButton } from '@/components/lms/lms-button';
import { LmsHeader } from '@/components/lms/lms-header';
import {
  LmsTable,
  LmsTableBody,
  LmsTableCell,
  LmsTableHead,
  LmsTableHeaderCell,
  LmsTableRow,
} from '@/components/lms/lms-table';
import { LMS_I18N, formatDateTimeVi, formatScore } from '@/lib/i18n/vi';

export const metadata: Metadata = {
  title: 'LMS UI Demo (Development)',
};

const SAMPLE_DATE_1 = '2026-11-03T15:38:00+07:00';
const SAMPLE_DATE_2 = '2026-11-02T10:15:00+07:00';

export default function LmsDevPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  const mockUser = {
    name: 'Nguyễn Văn A',
    email: 'vana@school.edu.vn',
    isAdmin: true,
  };

  const breadcrumbItems = [
    { label: 'Trang chủ', href: '/dashboard' },
    { label: 'Bộ đề của tôi', href: '/dashboard' },
    { label: 'Chủ nghĩa xã hội khoa học', href: '#' },
    { label: LMS_I18N.attempt(3) },
  ];

  return (
    <div className="lms min-h-screen bg-[var(--lms-page)] font-sans text-[var(--lms-text)] antialiased">
      <LmsHeader user={mockUser} />

      <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 md:px-6">
        {/* Breadcrumb & Heading */}
        <div className="space-y-2">
          <Breadcrumb items={breadcrumbItems} />
          <h1 className="text-xl font-semibold text-[var(--lms-text)] md:text-2xl">
            Thi thử Chương 1 – 2 · Chủ nghĩa xã hội khoa học
          </h1>
        </div>

        {/* Section 1: Buttons */}
        <Block title="1. Thành phần Nút bấm (LmsButton)">
          <div className="flex flex-wrap items-center gap-3">
            <LmsButton variant="primary">Nút Chính (Primary)</LmsButton>
            <LmsButton variant="secondary">Nút Phụ (Secondary)</LmsButton>
            <LmsButton variant="danger">Nút Nguy hiểm (Danger)</LmsButton>
            <LmsButton variant="outline">Nút Viền (Outline)</LmsButton>
            <LmsButton variant="ghost">Nút Mờ (Ghost)</LmsButton>
            <LmsButton variant="primary" disabled>
              Vô hiệu hóa (Disabled)
            </LmsButton>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <LmsButton size="sm">Cỡ nhỏ (sm)</LmsButton>
            <LmsButton size="default">Cỡ chuẩn 40px (default)</LmsButton>
            <LmsButton size="lg">Cỡ lớn 48px (lg)</LmsButton>
          </div>
        </Block>

        {/* Section 2: Table */}
        <Block title="2. Bảng dữ liệu LMS (LmsTable)">
          <LmsTable>
            <LmsTableHead>
              <LmsTableRow>
                <LmsTableHeaderCell className="w-16">Lượt</LmsTableHeaderCell>
                <LmsTableHeaderCell>Loại</LmsTableHeaderCell>
                <LmsTableHeaderCell>Trạng thái</LmsTableHeaderCell>
                <LmsTableHeaderCell className="text-right">Điểm / 10,00</LmsTableHeaderCell>
                <LmsTableHeaderCell className="w-24 text-center">Thao tác</LmsTableHeaderCell>
              </LmsTableRow>
            </LmsTableHead>
            <LmsTableBody>
              <LmsTableRow>
                <LmsTableCell className="font-semibold">3</LmsTableCell>
                <LmsTableCell>Thi thử</LmsTableCell>
                <LmsTableCell className="text-[var(--lms-text-muted)]">
                  Đã xong · {formatDateTimeVi(SAMPLE_DATE_1)}
                </LmsTableCell>
                <LmsTableCell className="text-right font-semibold text-[var(--lms-primary)]">
                  {formatScore(8.5)}
                </LmsTableCell>
                <LmsTableCell className="text-center">
                  <a href="#" className="font-medium text-[var(--lms-primary)] hover:underline">
                    Xem lại
                  </a>
                </LmsTableCell>
              </LmsTableRow>
              <LmsTableRow>
                <LmsTableCell className="font-semibold">2</LmsTableCell>
                <LmsTableCell>Luyện tập</LmsTableCell>
                <LmsTableCell className="text-[var(--lms-text-muted)]">
                  Đã xong · {formatDateTimeVi(SAMPLE_DATE_2)}
                </LmsTableCell>
                <LmsTableCell className="text-right font-semibold text-[var(--lms-primary)]">
                  {formatScore(7.0)}
                </LmsTableCell>
                <LmsTableCell className="text-center">
                  <a href="#" className="font-medium text-[var(--lms-primary)] hover:underline">
                    Xem lại
                  </a>
                </LmsTableCell>
              </LmsTableRow>
            </LmsTableBody>
          </LmsTable>
        </Block>

        {/* Section 3: Question formulation & Infobox preview */}
        <Block title="3. Mô phỏng Khung Câu hỏi LMS (Tokens Preview)">
          <div className="flex flex-col gap-4 md:flex-row">
            {/* Info Box */}
            <div className="w-full shrink-0 space-y-2 rounded-[4px] border border-[var(--lms-border)] bg-[var(--lms-info-bg)] p-3 text-xs md:w-[150px]">
              <div className="text-[13px] text-[var(--lms-text-muted)]">
                Câu hỏi <span className="text-lg font-bold text-[var(--lms-text)]">3</span>
              </div>
              <div className="font-medium text-[var(--lms-text-muted)]">{LMS_I18N.statusUnanswered}</div>
              <div className="text-[var(--lms-text-muted)]">{LMS_I18N.pointsPending('1,00')}</div>
              <button
                type="button"
                className="flex items-center gap-1 text-[var(--lms-flag)] hover:underline"
              >
                <span>⚑</span> {LMS_I18N.flagQuestion}
              </button>
            </div>

            {/* Formulation Box */}
            <div className="flex-1 space-y-4 rounded-[4px] border border-[var(--lms-q-border)] bg-[var(--lms-q-bg)] p-5">
              <div className="text-[16px] leading-relaxed text-[var(--lms-text)]">
                Nội dung cơ bản của sứ mệnh lịch sử của giai cấp công nhân là gì?
              </div>

              <div className="text-sm font-medium text-gray-700">{LMS_I18N.selectOne}</div>

              <div className="space-y-2">
                {[
                  { key: 'a', text: 'Lật đổ chế độ phong kiến, lập nên chế độ tư bản chủ nghĩa.' },
                  { key: 'b', text: 'Xoá bỏ chế độ TBCN, giải phóng giai cấp công nhân và nhân dân lao động.' },
                  { key: 'c', text: 'Phát triển kinh tế thị trường định hướng xã hội chủ nghĩa.' },
                  { key: 'd', text: 'Thực hiện cải cách ruộng đất và xây dựng nền văn hoá mới.' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-start gap-3 rounded-[4px] p-2 transition-colors hover:bg-white/60 has-checked:bg-white has-checked:shadow-xs"
                  >
                    <input
                      type="radio"
                      name="demo-q3"
                      className="mt-1 size-4 accent-[var(--lms-primary)]"
                      defaultChecked={opt.key === 'b'}
                    />
                    <span className="text-[15px] leading-normal text-[var(--lms-text)]">
                      <span className="font-medium">{opt.key}.</span> {opt.text}
                    </span>
                  </label>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  className="text-xs text-[var(--lms-primary)] underline hover:text-[var(--lms-primary-hover)]"
                >
                  {LMS_I18N.clearChoice}
                </button>
              </div>

              <div className="pt-1">
                <LmsButton variant="secondary" size="sm">
                  {LMS_I18N.checkAnswer}
                </LmsButton>
              </div>
            </div>
          </div>
        </Block>

        {/* Section 4: Feedback Boxes & Badges */}
        <Block title="4. Hộp Phản hồi & Huy hiệu Điều hướng (Feedback Tokens)">
          <div className="space-y-3">
            {/* Correct */}
            <div className="rounded-[4px] border border-[var(--lms-correct-border)] bg-[var(--lms-correct-bg)] p-3 text-sm text-[var(--lms-correct)]">
              {LMS_I18N.feedbackCorrect}
            </div>

            {/* Wrong */}
            <div className="rounded-[4px] border border-[var(--lms-wrong-border)] bg-[var(--lms-wrong-bg)] p-3 text-sm text-[var(--lms-wrong)]">
              {LMS_I18N.feedbackWrong}
            </div>

            {/* LMS Yellow Review Feedback */}
            <div className="rounded-[4px] border border-[var(--lms-feedback-border)] bg-[var(--lms-feedback-bg)] p-3 text-sm text-[var(--lms-feedback-text)]">
              <p className="font-medium">
                {LMS_I18N.correctAnswerIs('b. Xoá bỏ chế độ TBCN, giải phóng giai cấp công nhân và nhân dân lao động.')}
              </p>
              <p className="mt-1 text-xs opacity-80">
                {LMS_I18N.sourceLocation(12, 'Chương 2')}
              </p>
            </div>

            {/* Nav button simulation */}
            <div className="pt-3">
              <h3 className="mb-2 text-xs font-semibold text-gray-600">Ô số điều hướng (NavButton):</h3>
              <div className="flex gap-2">
                {/* Unanswered */}
                <div className="relative flex h-10 w-9 flex-col items-center justify-between rounded-[3px] border border-[var(--lms-border-strong)] bg-white text-xs font-medium">
                  <span className="pt-1">1</span>
                  <div className="h-3 w-full" />
                </div>

                {/* Answered */}
                <div className="relative flex h-10 w-9 flex-col items-center justify-between rounded-[3px] border border-[var(--lms-border-strong)] bg-white text-xs font-medium">
                  <span className="pt-1">2</span>
                  <div className="h-3 w-full bg-[var(--lms-answered)]" />
                </div>

                {/* Current + Flagged */}
                <div className="relative flex h-10 w-9 flex-col items-center justify-between rounded-[3px] border-2 border-gray-900 bg-white text-xs font-bold">
                  <div className="lms-flag-badge" />
                  <span className="pt-1">3</span>
                  <div className="h-3 w-full bg-[var(--lms-answered)]" />
                </div>

                {/* Practice Correct */}
                <div className="relative flex h-10 w-9 flex-col items-center justify-between rounded-[3px] border border-[var(--lms-border-strong)] bg-white text-xs font-medium">
                  <span className="pt-1">4</span>
                  <div className="h-3 w-full bg-[var(--lms-correct)]" />
                </div>

                {/* Practice Wrong */}
                <div className="relative flex h-10 w-9 flex-col items-center justify-between rounded-[3px] border border-[var(--lms-border-strong)] bg-white text-xs font-medium">
                  <span className="pt-1">5</span>
                  <div className="h-3 w-full bg-[var(--lms-wrong)]" />
                </div>
              </div>
            </div>
          </div>
        </Block>
      </main>
    </div>
  );
}
