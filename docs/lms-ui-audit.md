# Báo Cáo Khảo Sát Hiện Trạng Giao Diện & Logic Học / Thi (LMS UI Audit)

> **Tài liệu tham chiếu**: `PLAN-chinh-giao-dien-LMS.md` mục 2.  
> **Người thực hiện**: Agent Google Antigravity (Gemini 3.8 Flash High)  
> **Thời điểm khảo sát**: 03/11/2026  
> **Nhánh git**: `feat/lms-ui`

---

## 1. Route Liên Quan

| Màn hình | Đường dẫn file thật | Layout sử dụng | Route params / Query params thật | Ghi chú |
|---|---|---|---|---|
| **Trang bộ đề** | `src/app/(app)/decks/[deckId]/page.tsx` | `src/app/(app)/layout.tsx` | `params: Promise<{ deckId: string }>` | Hiện dùng AppHeader chung của ứng dụng |
| **Màn làm bài** | `src/app/(app)/decks/[deckId]/study/page.tsx` | `src/app/(app)/layout.tsx` | `params: Promise<{ deckId: string }>`<br>`searchParams: Promise<{ session?: string }>` | Đang nhận `?session={sessionId}` |
| **Trang kết quả** | `src/app/(app)/decks/[deckId]/results/[sessionId]/page.tsx` | `src/app/(app)/layout.tsx` | `params: Promise<{ deckId: string; sessionId: string }>` | Không dùng query params |
| **Bảng đáp án** | `src/app/(app)/decks/[deckId]/answer-sheet/page.tsx` | `src/app/(app)/layout.tsx` | `params: Promise<{ deckId: string }>` | In / xem bảng đáp án đề |
| **Đối chiếu đề** | `src/app/(app)/decks/[deckId]/review/page.tsx` | `src/app/(app)/layout.tsx` | `params: Promise<{ deckId: string }>` | Màn đối chiếu câu hỏi sau import |

---

## 2. Component Liên Quan

| Tên file component | Chức năng hiện tại | Nơi được import (`grep`) |
|---|---|---|
| `src/components/study/study-client.tsx` | Client container quản lý toàn bộ giao diện làm bài (1 câu/màn, phím tắt 1-8/A-H/Enter/Space/Arrows/S, đồng hồ đếm ngược, hàng đợi offline, dialog nộp bài). | `src/app/(app)/decks/[deckId]/study/page.tsx` |
| `src/components/study/option-button.tsx` | Render nút lựa chọn phương án dạng button to full-width (trạng thái: `idle`, `selected`, `correct`, `wrong`, `missed`). | `src/components/study/study-client.tsx`<br>`src/components/study/results-view.tsx` |
| `src/components/study/question-navigator.tsx` | Lưới ô số chuyển câu hỏi (dạng Sheet trượt lên trên mobile và floating popup trên desktop). | `src/components/study/study-client.tsx` |
| `src/components/study/quick-fix-dialog.tsx` | Dialog cho chủ đề sửa trực tiếp đáp án đúng của câu hỏi ngay trên màn làm bài hoặc màn kết quả. | `src/components/study/study-client.tsx`<br>`src/components/study/results-view.tsx` |
| `src/components/study/results-view.tsx` | Màn hình hiển thị kết quả làm bài: tổng điểm, phần trăm, so sánh lần trước, phân theo chương, danh sách câu sai, nút làm lại câu sai. | `src/app/(app)/decks/[deckId]/results/[sessionId]/page.tsx` |
| `src/components/deck/deck-launcher.tsx` | Khối "Bắt đầu làm bài" trên trang bộ đề (banner tiếp tục phiên dở, 4 nút chế độ học/thi, danh sách card từng chương). | `src/app/(app)/decks/[deckId]/page.tsx` |
| `src/components/deck/session-setup-dialog.tsx` | Dialog thiết lập cấu hình phiên học (chọn chương, số lượng câu, trộn thứ tự câu, trộn phương án, thời gian thi). | `src/components/deck/deck-launcher.tsx` |
| `src/components/deck/deck-actions.tsx` | Menu thao tác với bộ đề (Sửa đề, Bảng đáp án, Thay bằng file mới, Đổi tên, Xoá bộ đề). | `src/app/(app)/decks/[deckId]/page.tsx` |

---

## 3. Khảo Sát Schema (Drizzle ORM)

### 3.1 Đoạn mã schema thật trong `src/lib/db/schema.ts`

```ts
// src/lib/db/schema.ts (dòng 124 - 185)

export const studySessions = pgTable(
  'study_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    mode: sessionMode('mode').notNull(),
    chapterIds: uuid('chapter_ids').array().notNull().default([]),
    questionIds: uuid('question_ids').array().notNull(),
    optionOrders: jsonb('option_orders').$type<Record<string, string[]>>(),
    timeLimitSec: integer('time_limit_sec'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    correctCount: integer('correct_count').notNull().default(0),
    totalCount: integer('total_count').notNull(),
  },
  (t) => [index('sessions_user_deck_idx').on(t.userId, t.deckId)],
);

export const sessionAnswers = pgTable(
  'session_answers',
  {
    sessionId: uuid('session_id')
      .notNull()
      .references(() => studySessions.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    chosenKey: text('chosen_key'),
    isCorrect: boolean('is_correct').notNull().default(false),
    answeredAt: timestamp('answered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.questionId] })],
);

export const userQuestionStats = pgTable(
  'user_question_stats',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    timesAnswered: integer('times_answered').notNull().default(0),
    timesCorrect: integer('times_correct').notNull().default(0),
    lastResult: boolean('last_result'),
    lastAnsweredAt: timestamp('last_answered_at', { withTimezone: true }),
    starred: boolean('starred').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.questionId] }),
    index('uqs_user_deck_idx').on(t.userId, t.deckId),
  ],
);
```

### 3.2 Bảng so sánh các cột (Hiện có vs Mục 5.1 Plan)

#### Bảng `study_sessions`:
| Cột | Code thật hiện có | Yêu cầu mục 5.1 | Trạng thái | Hướng xử lý ở R2 |
|---|---|---|---|---|
| `id` | `uuid` PK | `uuid` PK | Đã có | Giữ nguyên |
| `userId`, `deckId`, `mode` | Có đầy đủ | Có đầy đủ | Đã có | Giữ nguyên |
| `chapterIds`, `questionIds` | Có đầy đủ | Có đầy đủ | Đã có | Giữ nguyên |
| `optionOrders` | `jsonb` | `jsonb` | Đã có | Giữ nguyên |
| `timeLimitSec` | `integer` null | `integer` null | Đã có | Giữ nguyên |
| `startedAt`, `finishedAt` | Có đầy đủ | Có đầy đủ | Đã có | Giữ nguyên |
| `correctCount`, `totalCount` | Có đầy đủ | Có đầy đủ | Đã có | Giữ nguyên |
| `attemptNumber` | **Chưa có** | `int null` | **CẦN THÊM** | Thêm cột nullable, backfill bằng ROW_NUMBER theo `startedAt` |
| `title` | **Chưa có** | `text null` | **CẦN THÊM** | Thêm cột nullable (tự sinh tên nếu null) |
| `questionsPerPage` | **Chưa có** | `int not null default 1` | **CẦN THÊM** | Thêm cột default 1 |
| `currentPage` | **Chưa có** | `int not null default 0` | **CẦN THÊM** | Thêm cột default 0 |
| `pointsPerQuestion` | **Chưa có** | `numeric(6,2) not null default 1` | **CẦN THÊM** | Thêm cột default 1.00 |
| `state` | **Chưa có** | `text not null default 'in_progress'` | **CẦN THÊM** | Thêm cột, backfill `finishedAt != null -> 'finished'` |
| `scoreOn10` | **Chưa có** | `numeric(5,2) null` | **CẦN THÊM** | Thêm cột, backfill từ `correctCount / totalCount * 10` |

#### Bảng `session_answers`:
| Cột | Code thật hiện có | Yêu cầu mục 5.1 | Trạng thái | Hướng xử lý ở R2 |
|---|---|---|---|---|
| `sessionId`, `questionId` | Composite PK | Composite PK | Đã có | Giữ nguyên |
| `chosenKey` | `text` null | `text` null | Đã có | Giữ nguyên (nhiều đáp án nối phẩy 'A,C') |
| `answeredAt` | `timestamp` defaultNow | `timestamp` | Đã có | Giữ nguyên |
| `slot` | **Chưa có** | `int null` | **CẦN THÊM** | Thêm cột nullable; tạo sẵn slot 1..N khi tạo lượt mới |
| `flagged` | **Chưa có** | `boolean not null default false` | **CẦN THÊM** | Thêm cột default false |
| `checked` | **Chưa có** | `boolean not null default false` | **CẦN THÊM** | Thêm cột default false (đã bấm Kiểm tra) |
| `isCorrect` | `boolean not null default false` | `boolean null` (chưa chấm) | **CẦN NỚI LỎNG** | Đổi từ NOT NULL default false sang NULLABLE (đáp ứng câu chưa chấm = null) |

#### Bảng `user_question_stats`:
- Đã có đầy đủ các cột: `userId`, `questionId`, `deckId`, `timesAnswered`, `timesCorrect`, `lastResult`, `lastAnsweredAt`, `starred`. Không cần thêm cột nào.

---

## 4. Server Actions & Queries Hiện Có

### 4.1 Server Actions (`src/actions/study.ts`, `src/actions/report.ts`)
- `startSession(deckId: string, config: unknown)`: Validate user, gọi `studyService.startSession`.
- `submitAnswer(sessionId: string, questionId: string, chosenKey: string | null)`: Validate user, gọi `studyService.submitAnswer`.
- `finishSession(sessionId: string)`: Validate user, gọi `studyService.finishSession`.
- `toggleStar(questionId: string, value?: boolean)`: Validate user, gọi `studyService.toggleStar`.
- `quickFixQuestion(questionId: string, correctKeys: string[])` (trong `src/actions/report.ts`): Chủ đề đổi đáp án đúng, gọi `questionService.quickFixAnswer`.

### 4.2 Services & Queries (`src/lib/services/study-service.ts`)
- `startSession(userId, deckId, raw)`: Lọc câu hỏi theo chương/mode (`wrong_review`, `starred`), shuffle câu và phương án, tạo dòng `study_sessions`. Hiện tại **chưa pre-populate các dòng `session_answers`**.
- `getSessionView(userId, sessionId)`: Lấy dữ liệu phiên học gửi về client. Trả về toàn bộ danh sách `questions: StudyQuestionView[]` của phiên.
- `submitAnswer(userId, raw)`:
  - Nếu là `exam`: Upsert vào `session_answers` với `isCorrect = false`, không chấm điểm ngay.
  - Nếu là `practice`: Chấm ngay bằng `isAnswerCorrect(q.correctKeys, input.chosenKey)`, ghi `session_answers` và cập nhật `userQuestionStats` ngay lập tức.
- `finishSession(userId, sessionId)`:
  - Nếu là `exam`: Đọc lại toàn bộ `questions.correctKeys`, tính `isCorrect` cho từng câu đã làm, xóa và ghi lại vào `session_answers`, cập nhật `userQuestionStats`, cập nhật `finishedAt` và `correctCount` trên `study_sessions`.
  - Nếu là `practice`: Đã chấm từng câu nên chỉ cập nhật `finishedAt` và `correctCount`.
- `getResults(userId, sessionId)`: Trả về đối tượng `ResultsView` cho màn kết quả.
- `getDeckOverview(userId, deckId)`: Thống kê số câu theo chương, số câu đã làm, đúng, sai, số câu đã gắn sao ★, và thông tin `unfinished` session gần nhất.
- `getOwnedDeck(userId, deckId)` (`src/lib/queries/decks.ts`): Query thông tin bộ đề.

### 4.3 Logic Chấm & Xử Lý `optionOrders` Hiện Tại
- **Hàm chấm**: `isAnswerCorrect(correctKeys: readonly string[], chosenKey: string | null): boolean` trong `src/lib/study/grading.ts`. So sánh `chosenKey !== null && correctKeys.includes(chosenKey)`.
- **Trộn phương án (`optionOrders`)**:
  - Khi tạo phiên: sinh map `{ [questionId]: ['B', 'A', 'D', 'C'] }` bằng `optionOrder` (`src/lib/shuffle.ts`) và lưu trong `studySessions.optionOrders`.
  - Khi render: `applyOptionOrder(r.options, s.optionOrders?.[id])` sắp xếp lại mảng options trước khi gửi cho client. **Quan trọng**: `option.key` vẫn giữ nguyên là key gốc ('A', 'B',...).
  - Client gửi `chosenKey` là key gốc lên máy chủ. Việc chấm điểm vẫn so sánh key gốc với `correctKeys` gốc nên độc lập với thứ tự hiển thị.
  - **Điểm cần lưu ý cho LMS UI**: Giao diện LMS hiển thị phương án dưới dạng nhãn chữ thường `a.`, `b.`, `c.`, `d.` theo vị trí hiển thị, và khi hiện phản hồi đúng "Câu trả lời đúng là: b. Tuyên ngôn..." thì nhãn `b.` phải là chữ cái hiển thị tương ứng với vị trí sau khi đã trộn phương án.

---

## 5. Client State & Hàng Đợi Offline

- **Zustand**: Đã cài đặt `"zustand": "^5.0.16"` trong `package.json`, nhưng hiện tại màn `StudyClient` chưa dùng Zustand mà đang quản lý bằng React `useState` nội bộ.
- **State trong `StudyClient`**:
  - `answers: Record<string, string | null>`
  - `index: number` (vị trí câu hỏi 0..N-1 đang hiển thị)
  - `starred: Record<string, boolean>`
  - `pending: number` (số câu đang chờ gửi lên server)
  - `confirmSubmit`, `finishing`, `fixing`, `navOpen`, `fixedKeys`
- **Hàng đợi offline (`AnswerQueue`)**:
  - Triển khai trong class `AnswerQueue` (`src/lib/study/answer-queue.ts`).
  - Lưu trữ qua `localStorage` với key `onnhanh:answers:${session.id}`.
  - Cơ chế: Mỗi khi chọn đáp án, ghi vào queue -> lưu `localStorage` -> cố gắng `flush()` qua Server Action `submitAnswer`.
  - Tự động lắng nghe sự kiện `window.addEventListener('online', ...)` và có interval polling mỗi 4 giây khi `pending > 0`.

---

## 6. Style Hiện Tại

- **Font**: Google Font `Be_Vietnam_Pro` (subset `vietnamese`, `latin`) được nạp trong `src/app/layout.tsx` với biến `--font-be-vietnam-pro`.
- **CSS & Framework**:
  - Tailwind CSS v4 (`@import "tailwindcss"; @import "tw-animate-css"; @import "shadcn/tailwind.css";` trong `src/app/globals.css`).
  - Biến màu sử dụng không gian màu OKLCH (`--primary: oklch(0.546 0.245 262.881)`).
  - Bo góc mặc định: `--radius: 0.625rem` (10px).
- **Phạm vi cho giao diện LMS**:
  - Giữ nguyên style toàn bộ ứng dụng cũ.
  - Toàn bộ design token của LMS theo mục 4.2 của Plan sẽ được khai báo đóng gói riêng trong file `src/styles/lms.css` dưới selector `.lms`.
  - Font `Noto Sans` (subset vietnamese) sẽ được cấu hình riêng trong layout LMS qua biến `--font-lms`.

---

## 7. Bộ Kiểm Thử Hiện Có

### 7.1 Unit Tests (Vitest v5.0.5)
- Lệnh chạy: `pnpm test`
- Kết quả kiểm tra xuất phát: **27/27 test files passed, 358/358 tests passed (14.2s)**.
- Các test liên quan trực tiếp đến phần học / thi:
  - `src/lib/study/answer-queue.test.ts` (8 tests): Hàng đợi offline, retry, deduplicate.
  - `src/lib/study/grading.test.ts` (4 tests): Hàm chấm `isAnswerCorrect`, `percent`, `remainingSeconds`, `formatDuration`.
  - `src/lib/services/study-service.test.ts` (16 tests): Luồng tạo session, submit answer cho practice và exam, finish session, toggle star, get results, get deck overview.
  - `src/lib/session.test.ts` (5 tests): Xác thực phiên đăng nhập, quyền hạn.
  - `src/lib/shuffle.test.ts` (9 tests): Thuật toán trộn câu và trộn phương án cố định theo seed.
  - `src/lib/services/question-service.test.ts` (5 tests): Sửa nhanh đáp án đúng `quickFixAnswer`.

### 7.2 Typecheck & Lint
- `pnpm typecheck` (`tsc --noEmit`): **0 errors**.
- `pnpm lint` (`eslint`): **0 errors**.

### 7.3 E2E Tests (Playwright v1.64.1)
- Lệnh chạy: `pnpm test:e2e`
- File `e2e/study.spec.ts` (3 tests):
  1. `practice chapter 1: instant feedback, finish, results, redo the wrong ones`
  2. `refreshing in the middle keeps the progress, then "Tiếp tục phiên dở" resumes`
  3. `exam: options can be changed, navigator, unanswered warning, grading only at the end`

---

## 8. Bảng Đối Chiếu Tên (Plan vs Code Thật)

| Khái niệm / Hành động | Tên trong Plan | Tên thật trong Code hiện có | Ghi chú chuyển đổi cho các bước tiếp theo |
|---|---|---|---|
| Lưu câu trả lời | `saveAnswer` | `submitAnswer` (`src/actions/study.ts`) | Sẽ đổi/mở rộng thành `saveAnswer` hỗ trợ `chosenKeys: string[] \| null` và optimistic update |
| Đặt / Bỏ cờ câu hỏi | `toggleFlag` | **Chưa có** (mới có `toggleStar` đánh dấu sao cho câu hỏi của bộ đề) | Cần thêm action mới `toggleFlag(sessionId, questionId)` ghi vào `session_answers.flagged` |
| Chấm 1 câu trong Luyện tập | `checkAnswer` | Tự động chấm trong `submitAnswer` khi là practice | Cần tạo action riêng `checkAnswer(sessionId, questionId)` để người dùng chọn xong rồi bấm "Kiểm tra" mới chấm |
| Lưu vị trí trang | `savePosition` | **Chưa có** (chỉ lưu index ở client state) | Cần thêm action `savePosition(sessionId, page)` ghi vào `study_sessions.currentPage` |
| Bỏ lượt làm bài | `abandonSession` | **Chưa có** | Cần thêm action `abandonSession(sessionId)` cập nhật `state = 'abandoned'` |
| Sửa nhanh đáp án đúng | `quickFixAnswer` | `quickFixQuestion` (`src/actions/report.ts`) gọi `quickFixAnswer` trong `question-service.ts` | Giữ nguyên action backend, UI chỉ cần gọi đúng hàm |
| Hàm chấm điểm | `gradeAnswer` | `isAnswerCorrect` (`src/lib/study/grading.ts`) | Cần bổ sung hàm thuần `gradeAnswer` hỗ trợ mảng `chosenKeys` (cho câu nhiều đáp án) |
| Tính điểm thang 10 | `scoreOn10` | `percent({ total, correct })` (tính %) | Bổ sung helper `scoreOn10` và `formatScore(n)` |
| Lấy dữ liệu làm bài | `getAttemptPage` | `getSessionView` (`src/lib/services/study-service.ts`) | Viết query mới `getAttemptPage` theo trang `?page=N`, chỉ trả đúng số câu trên trang và **không lộ đáp án câu chưa checked** |
| Xem lại bài làm | `getAttemptReview` | `getResults` (`src/lib/services/study-service.ts`) | Bổ sung query `getAttemptReview` phục vụ layout Xem lại theo chuẩn LMS |
| Tóm tắt bài thi | `getAttemptSummary` | **Chưa có** | Thêm query `getAttemptSummary` cho trang `/summary` |
| Lịch sử các lượt làm | `getDeckAttempts` | **Chưa có** (chỉ có `unfinished` trong `getDeckOverview`) | Thêm query lấy bảng lịch sử attempt cho trang bộ đề |

---

## 9. Danh Sách Rủi Ro & Khác Biệt Cốt Lõi Cần Xử Lý

1. **Rủi ro lộ đáp án trong chế độ Luyện tập**:
   - Hiện tại, hàm `getSessionView` trả về toàn bộ mảng câu hỏi kèm `correctKeys` cho client khi ở chế độ `practice`. Người dùng mở DevTools hoặc React props có thể thấy trước đáp án.
   - **Giải pháp LMS**: Trong hàm `getAttemptPage`, đối với phiên đang làm dở, chỉ gửi `correctKeys` đối với những câu đã có `checked = true`.

2. **Cách phân trang và trạng thái URL**:
   - Hiện tại, màn `/study?session=...` tải toàn bộ câu hỏi và chuyển câu bằng `index` trong React state. URL không đổi khi chuyển câu. Refresh trang sẽ nhảy về câu chưa làm đầu tiên.
   - **Giải pháp LMS**: Route mới `/decks/[deckId]/attempts/[sessionId]?page=N` liên kết chặt chẽ với URL query `?page=N`, hỗ trợ hiển thị 1, 5, 10 hoặc Tất cả câu trên 1 trang (`questionsPerPage`) và lưu `currentPage` vào DB.

3. **Cơ chế chấm điểm của Luyện tập**:
   - Hiện tại bấm vào lựa chọn là chấm ngay, vibrate và khóa câu.
   - **Giải pháp LMS**: Chọn radio chỉ lưu lựa chọn tạm thời, có nút "Xoá lựa chọn của tôi", chỉ khi bấm nút **Kiểm tra** mới gọi `checkAnswer` trên server để chấm điểm, khóa phương án và hiển thị phản hồi.

4. **Đồng hồ đếm ngược và độ lệch thời gian (Clock Skew)**:
   - Hiện tại client tính thời gian dựa vào `Date.now()` trừ `startedAt` do server gửi. Nếu đồng hồ máy tính của người dùng bị sai giờ thì thời gian đếm ngược bị lệch.
   - **Giải pháp LMS**: Server trả về `serverNow`, client tính toán delta offset lúc khởi tạo trang để đồng hồ chính xác 100%.

5. **Dữ liệu `session_answers` rải rác (Sparse) vs Khởi tạo sẵn (Dense)**:
   - Hiện tại `session_answers` chỉ được insert khi người dùng trả lời câu hỏi. Câu chưa trả lời không có bản ghi trong DB.
   - **Giải pháp LMS**: Khi bắt đầu một lượt làm bài mới (`startSession`), tạo sẵn đủ $N$ dòng trong `session_answers` với `slot = 1..N`, `chosenKey = null`, `flagged = false`, `checked = false`. Điều này giúp việc render lưới điều hướng và trang tóm tắt chỉ cần 1 câu query duy nhất. Đối với các lượt cũ trong DB (chưa có dòng sẵn), query sẽ fallback coi "thiếu dòng = chưa trả lời".

6. **Giới hạn số lượt làm bài chưa hoàn thành (`in_progress`)**:
   - Hiện tại hệ thống cho phép tạo vô số phiên học dở trên cùng một bộ đề.
   - **Giải pháp LMS**: Mỗi người dùng chỉ được có tối đa 1 lượt `in_progress` trên 1 bộ đề. Nếu đã có lượt dở, hệ thống sẽ trả về cảnh báo kèm nút "Tiếp tục lượt làm bài" hoặc "Bỏ lượt này".

7. **Tính toàn vẹn của kiểm thử tự động**:
   - Bộ test E2E `e2e/study.spec.ts` hiện đang gắn chặt với giao diện và selector cũ (`data-testid="option-0"`, `position`, `next`, `redo-wrong`).
   - Trong quá trình phát triển (R3, R4, R5), cần giữ chuyển hướng tương thích ngược (redirect) từ `/study` sang `/attempts/...` và cập nhật các kịch bản test mới mà không làm vỡ các test nghiệp vụ khác.

---

## 10. Ảnh Chụp Màn Hình Hiện Trạng (Baseline Screenshots)

Các ảnh màn hình đã được chụp tự động và lưu trữ tại thư mục `docs/screenshots/baseline/`:
1. `01-deck-desktop.png`: Trang bộ đề trên desktop (1280x800)
2. `02-practice-desktop.png`: Màn hình Luyện tập câu 1 trên desktop
3. `03-practice-answered-desktop.png`: Màn hình Luyện tập khi đã chọn và hiển thị đúng/sai
4. `04-exam-desktop.png`: Màn hình Thi thử câu 1 trên desktop
5. `05-exam-selected-desktop.png`: Màn hình Thi thử khi đã chọn 1 phương án
6. `06-deck-mobile.png`: Trang bộ đề trên mobile (375x812)
7. `07-practice-mobile.png`: Màn hình Luyện tập trên mobile
8. `08-practice-answered-mobile.png`: Màn hình Luyện tập đã trả lời trên mobile
