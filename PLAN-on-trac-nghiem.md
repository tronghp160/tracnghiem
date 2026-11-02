# PLAN XÂY DỰNG WEB ÔN TRẮC NGHIỆM TỪ FILE ĐỀ CƯƠNG

> Tên dự án tạm: **ÔnNhanh** — web ôn trắc nghiệm các môn chung đại học (CNXHKH, Triết, KTCT, Tư tưởng HCM, Lịch sử Đảng, Pháp luật đại cương…) từ file đề cương `.docx` có đáp án được tô màu.
>
> Tài liệu này viết cho **Claude Code** thực thi. Đọc hết một lượt trước khi code.

---

## 0. HƯỚNG DẪN DÀNH CHO CLAUDE CODE (ĐỌC TRƯỚC)

1. **Làm tuần tự theo Phase** (mục 15). Không nhảy phase. Mỗi phase có checklist `- [ ]` và **Tiêu chí hoàn thành** — chỉ chuyển phase khi đạt hết.
2. Sau mỗi phase chạy: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Phải xanh hết. Sau đó `git commit` với message `phase-N: <mô tả>` và tick các checkbox trong file này.
3. **Phiên bản thư viện:** plan được viết với hiểu biết đến giữa 2026. Luôn cài bản **stable mới nhất**. Nếu API của thư viện khác với mô tả ở đây (ví dụ Next.js 16 đổi `middleware.ts` thành `proxy.ts`, Better Auth đổi tên hàm), **đọc docs chính thức của thư viện đó và làm theo docs**, giữ nguyên **ý đồ** của plan.
4. **Toàn bộ chữ hiển thị cho người dùng là tiếng Việt có dấu.** Code, tên biến, comment: tiếng Anh.
5. **Bộ parser (mục 6) là trái tim của sản phẩm.** Viết nó như một thư viện TypeScript thuần (không React, không DOM của trình duyệt), có test đầy đủ trước khi làm UI.
6. Không tự ý thêm tính năng ngoài plan. Nếu thấy cần, ghi vào mục `## Ghi chú phát sinh` ở cuối file.
7. Khi bí (không chắc một quyết định), chọn phương án **đơn giản hơn, dễ dùng hơn cho sinh viên**, ghi lại lý do vào cuối file.
8. TypeScript `strict: true`. Không dùng `any` trừ khi parse XML thô (khi đó bọc trong hàm có kiểu trả về rõ ràng).

---

## 1. TỔNG QUAN SẢN PHẨM

### 1.1 Bài toán
Sinh viên có file đề cương trắc nghiệm (thường là Word), đáp án đúng được **tô màu / highlight / in đậm / gạch chân**. Họ muốn ôn bằng cách làm từng câu A/B/C/D, có chấm đúng sai ngay, theo từng chương.

### 1.2 Luồng chính (happy path)
```
Đăng nhập → Tải file .docx lên → Web tự đọc file, tách chương, tách câu, nhận diện đáp án
→ MÀN HÌNH ĐỐI CHIẾU: hiển thị từng câu, từng chương, đáp án đã nhận diện, các cảnh báo
→ Người dùng kiểm tra, sửa nếu sai (bấm chọn lại đáp án, chuyển câu sang chương khác...)
→ Bấm "Xác nhận" → Bộ đề sẵn sàng
→ Chọn chương → Luyện tập (chấm ngay) hoặc Thi thử (chấm cuối) → Xem kết quả → Ôn lại câu sai
```

### 1.3 Nguyên tắc thiết kế
- **Không bao giờ âm thầm đoán.** Mọi chỗ parser không chắc → hiện cảnh báo rõ ràng, người dùng quyết định.
- **Người dùng luôn đối chiếu được với file gốc**: số câu giữ đúng số trong file, có nút "Xem đoạn gốc" hiển thị đúng định dạng màu như trong Word.
- **Ít bấm, chữ to, nút to**, dùng tốt trên điện thoại (đa số sinh viên ôn bằng điện thoại).
- File được **đọc ngay trên trình duyệt** (không upload file gốc lên server) → nhanh, riêng tư, không vướng giới hạn body 4.5MB của Vercel Functions.

### 1.4 Phạm vi
| Có trong bản chính (MVP) | Để sau (optional) |
|---|---|
| Import `.docx` (1 hoặc nhiều file) | Import `.pdf` (rất khó nhận màu) |
| Nhập bằng cách dán văn bản có đánh dấu `*` hoặc dòng "Đáp án: B" | Chuyển mã font cũ TCVN3/VNI → Unicode |
| Màn hình đối chiếu + sửa | Thư viện đề công khai, nhân bản đề của người khác |
| Luyện tập, Thi thử, Ôn câu sai, Câu đánh dấu sao | Lặp lại ngắt quãng (spaced repetition) |
| Đăng nhập email/mật khẩu (+ Google tuỳ chọn) | Quên mật khẩu qua email (cần dịch vụ gửi mail) |
| Trang Admin | PWA offline |

---

## 2. CÔNG NGHỆ (CHỐT)

| Hạng mục | Chọn | Lý do |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Chuẩn của Vercel, deploy 1 click |
| Package manager | **pnpm** | Nhanh |
| UI | **Tailwind CSS + shadcn/ui** + icon **lucide-react** | Đẹp, đơn giản, component có sẵn (Dialog, Dropdown, Toast...) |
| Font | **Be Vietnam Pro** qua `next/font/google` (subset `vietnamese`, `latin`) | Hiển thị tiếng Việt đẹp |
| Database | **Postgres trên Neon** (thêm qua Vercel Marketplace → tự có `DATABASE_URL`) | Free tier đủ dùng, serverless |
| ORM | **Drizzle ORM** + `drizzle-kit` + driver `@neondatabase/serverless` (dùng `drizzle-orm/neon-serverless` với `Pool` vì cần transaction) | Nhẹ, hợp serverless |
| Auth | **Better Auth** (email+password, plugin `admin` cho role/ban, Google OAuth tuỳ chọn) | Tự host trong DB của mình, có sẵn phân quyền admin |
| Validation | **zod** | Kiểm tra input server action |
| Đọc .docx | **jszip** (giải nén) + **@xmldom/xmldom** (parse XML) | Chạy được cả trong **Web Worker** và Node (test). ⚠️ `DOMParser` gốc của trình duyệt **không có trong Web Worker**, nên bắt buộc dùng xmldom |
| Chạy parser không đơ UI | **Web Worker** (+ `comlink` để gọi hàm cho gọn) | File 1000 câu vẫn mượt |
| State phía client | React state + **zustand** (cho màn đối chiếu và phiên làm bài) | Đơn giản |
| Toast | `sonner` (shadcn) | |
| Test | **Vitest** (unit, parser) + **Playwright** (vài luồng e2e chính) | |
| Tạo file docx mẫu để test | thư viện **docx** (npm) trong script | Sinh fixture có highlight/màu/đậm/bảng/auto-numbering |
| Lint/format | ESLint (config Next) + Prettier | |

---

## 3. KIẾN TRÚC TỔNG THỂ

```
┌──────────────────────── Trình duyệt ────────────────────────┐
│  Trang Import                                                │
│   file.docx ──► Web Worker: parseDocx()                      │
│                  ├─ unzip (jszip)                            │
│                  ├─ đọc document.xml, styles.xml, numbering  │
│                  ├─ dựng danh sách "Line" có định dạng       │
│                  ├─ máy trạng thái tách Chương/Câu/Phương án │
│                  ├─ nhận diện đáp án (chấm điểm định dạng)   │
│                  └─ kiểm tra lỗi → ParseResult (JSON)        │
│   ParseResult ──► Server Action createDraftDeck() ──┐        │
│  Trang Đối chiếu (đọc/sửa draft, autosave)          │        │
│  Trang Học / Thi                                    │        │
└─────────────────────────────────────────────────────┼────────┘
                                                      ▼
                         Next.js Server (Vercel Functions)
                         Server Actions + Route Handlers
                         Better Auth (/api/auth/[...all])
                                                      ▼
                                          Neon Postgres (Drizzle)
```

- **File gốc không lưu trên server.** Chỉ lưu kết quả parse (JSON câu hỏi) + "đoạn gốc" dạng segment có định dạng (để hiện "Xem đoạn gốc").
- Payload gửi lên server: nếu > 3MB thì chia lô (mỗi lô ≤ 300 câu) — xem Phase 3.

---

## 4. CẤU TRÚC THƯ MỤC

```
/
├─ src/
│  ├─ app/
│  │  ├─ (public)/
│  │  │  ├─ page.tsx                  # Landing đơn giản: giới thiệu + nút Đăng nhập/Đăng ký
│  │  │  ├─ login/page.tsx
│  │  │  └─ register/page.tsx
│  │  ├─ (app)/                       # yêu cầu đăng nhập
│  │  │  ├─ layout.tsx                # header + nav
│  │  │  ├─ dashboard/page.tsx        # danh sách bộ đề của tôi
│  │  │  ├─ import/page.tsx           # wizard import
│  │  │  ├─ decks/[deckId]/
│  │  │  │  ├─ page.tsx               # tổng quan bộ đề: các chương + tiến độ
│  │  │  │  ├─ review/page.tsx        # MÀN HÌNH ĐỐI CHIẾU / SỬA
│  │  │  │  ├─ answer-sheet/page.tsx  # Bảng đáp án rút gọn (1-A, 2-C...)
│  │  │  │  ├─ study/page.tsx         # làm bài (practice/exam qua query ?session=)
│  │  │  │  └─ results/[sessionId]/page.tsx
│  │  │  ├─ reports/page.tsx          # các báo lỗi người khác gửi cho đề của tôi (phase sau)
│  │  │  └─ settings/page.tsx         # đổi tên, đổi mật khẩu
│  │  ├─ admin/
│  │  │  ├─ layout.tsx                # chỉ role=admin
│  │  │  ├─ page.tsx                  # dashboard số liệu
│  │  │  ├─ users/page.tsx
│  │  │  ├─ decks/page.tsx
│  │  │  ├─ reports/page.tsx
│  │  │  ├─ import-logs/page.tsx
│  │  │  └─ settings/page.tsx
│  │  ├─ api/auth/[...all]/route.ts   # Better Auth handler
│  │  ├─ layout.tsx
│  │  └─ globals.css
│  ├─ components/
│  │  ├─ ui/                          # shadcn
│  │  ├─ import/                      # FileDropzone, ImportOptions, ParseProgress, ParseSummary
│  │  ├─ review/                      # ChapterSidebar, QuestionCard, SourcePreview, IssueFilter, BulkActions
│  │  ├─ study/                       # QuestionView, OptionButton, Navigator, Timer, ResultSummary
│  │  └─ admin/
│  ├─ lib/
│  │  ├─ parser/                      # THƯ VIỆN PARSER THUẦN TS (mục 6)
│  │  │  ├─ index.ts                  # export parseDocx, parsePlainText, reparse
│  │  │  ├─ types.ts
│  │  │  ├─ docx/
│  │  │  │  ├─ unzip.ts
│  │  │  │  ├─ xml.ts                 # helper xmldom
│  │  │  │  ├─ styles.ts              # resolve style kế thừa
│  │  │  │  ├─ numbering.ts           # tính nhãn auto-numbering
│  │  │  │  └─ extract-lines.ts       # document.xml → Line[]
│  │  │  ├─ normalize.ts
│  │  │  ├─ patterns.ts               # toàn bộ regex
│  │  │  ├─ split-inline-options.ts
│  │  │  ├─ structure.ts              # máy trạng thái → RawChapter/RawQuestion
│  │  │  ├─ answer-detect.ts          # chấm điểm định dạng
│  │  │  ├─ answer-key.ts             # bảng đáp án cuối chương/file
│  │  │  ├─ validate.ts               # sinh cảnh báo
│  │  │  └─ __tests__/
│  │  ├─ workers/parser.worker.ts
│  │  ├─ db/
│  │  │  ├─ index.ts                  # drizzle client
│  │  │  └─ schema.ts
│  │  ├─ auth.ts                      # Better Auth server config
│  │  ├─ auth-client.ts
│  │  ├─ session.ts                   # requireUser(), requireAdmin()
│  │  ├─ shuffle.ts
│  │  └─ utils.ts
│  ├─ actions/                        # server actions
│  │  ├─ deck.ts
│  │  ├─ review.ts
│  │  ├─ study.ts
│  │  ├─ report.ts
│  │  └─ admin.ts
│  └─ proxy.ts (hoặc middleware.ts)   # chặn route chưa đăng nhập (chỉ check cookie, check thật ở server)
├─ scripts/
│  ├─ make-fixtures.ts                # sinh file .docx mẫu
│  └─ promote-admin.ts
├─ fixtures/
│  ├─ generated/                      # file do script sinh (commit)
│  └─ real/                           # file thật của người dùng (gitignore)
├─ drizzle/                           # migrations
├─ drizzle.config.ts
├─ e2e/
└─ PLAN-on-trac-nghiem.md
```

---

## 5. DATA MODEL (Drizzle, Postgres)

> Bảng của Better Auth (`user`, `session`, `account`, `verification`) sinh bằng CLI của Better Auth (`npx @better-auth/cli generate` ra schema Drizzle) — **không tự viết tay**. Plugin `admin` sẽ thêm cột `role`, `banned`, `banReason`, `banExpires` vào `user`.

### 5.1 Bảng nghiệp vụ

```ts
// decks — một bộ đề (một môn / một lần import)
decks {
  id: uuid pk default random
  ownerId: text fk -> user.id (on delete cascade)
  title: text not null                 // mặc định = tên file bỏ đuôi
  subject: text null                   // "Chủ nghĩa xã hội khoa học"...
  status: enum('draft','ready') default 'draft'
  visibility: enum('private','public') default 'private'   // public dùng ở phase thư viện
  sourceFiles: jsonb  // [{name, size, questionCount}] — chỉ metadata, không lưu file
  parseSummary: jsonb // ParseSummary (mục 6.9) — để admin xem & debug
  questionCount: int default 0
  createdAt, updatedAt: timestamptz
}

// chapters
chapters {
  id: uuid pk
  deckId: uuid fk -> decks.id cascade
  title: text not null                 // "Chương 1: Nhập môn CNXHKH"
  orderIndex: int not null
  verified: boolean default false      // người dùng đã tick "đã kiểm tra chương này"
  expectedCount: int null              // nếu tiêu đề có "(30 câu)" thì parser điền
  createdAt
  unique(deckId, orderIndex) -- deferrable hoặc bỏ unique, tự quản lý thứ tự
}

// questions
questions {
  id: uuid pk
  deckId: uuid fk cascade
  chapterId: uuid fk -> chapters.id cascade
  orderIndex: int not null             // thứ tự trong chương
  originalNumber: int null             // SỐ CÂU TRONG FILE GỐC (để đối chiếu)
  stem: text not null                  // nội dung câu hỏi
  options: jsonb not null              // [{key:'A', text:'...'}, ...] — key luôn A,B,C,D,E...
  correctKeys: text[] not null default '{}'   // thường 1 phần tử
  noShuffle: boolean default false     // có "Cả A và B", "Tất cả đáp án trên" → không trộn phương án
  confidence: enum('high','medium','low','none')
  issues: jsonb default '[]'           // Issue[] (mục 6.8) còn lại sau khi user sửa
  source: jsonb                        // SourceBlock: đoạn gốc có định dạng, để "Xem đoạn gốc"
  sourceFile: text null                // tên file nguồn (khi import nhiều file)
  editedByUser: boolean default false
  excluded: boolean default false      // user chọn "bỏ qua câu này" (không đưa vào học)
  createdAt, updatedAt
  index(deckId), index(chapterId, orderIndex)
}

// study_sessions — một lần luyện tập / thi
study_sessions {
  id: uuid pk
  userId: text fk cascade
  deckId: uuid fk cascade
  mode: enum('practice','exam','wrong_review','starred')
  chapterIds: uuid[]                   // rỗng = cả bộ
  questionIds: uuid[] not null         // thứ tự đã trộn, cố định cho phiên
  optionOrders: jsonb                  // {questionId: ['C','A','D','B']} nếu trộn phương án
  timeLimitSec: int null
  startedAt, finishedAt: timestamptz null
  correctCount: int default 0
  totalCount: int not null
}

// session_answers
session_answers {
  sessionId: uuid fk cascade
  questionId: uuid fk cascade
  chosenKey: text null                 // key GỐC (A/B/C/D trước khi trộn)
  isCorrect: boolean
  answeredAt: timestamptz
  pk(sessionId, questionId)
}

// user_question_stats — tổng hợp để làm "Ôn câu sai" và tiến độ
user_question_stats {
  userId: text, questionId: uuid  pk(userId, questionId)
  deckId: uuid (để query nhanh)
  timesAnswered: int, timesCorrect: int
  lastResult: boolean
  lastAnsweredAt: timestamptz
  starred: boolean default false
  index(userId, deckId)
}

// question_reports — báo lỗi câu hỏi (sai đáp án, lỗi chữ...)
question_reports {
  id: uuid pk
  questionId: uuid fk cascade
  deckId: uuid fk cascade
  reporterId: text fk
  reason: enum('wrong_answer','typo','wrong_chapter','duplicate','other')
  note: text null
  status: enum('open','resolved','dismissed') default 'open'
  createdAt, resolvedAt
}

// import_logs — log mỗi lần import (cho admin cải thiện parser)
import_logs {
  id: uuid pk
  userId: text fk
  deckId: uuid null
  fileNames: text[]
  success: boolean
  durationMs: int
  stats: jsonb    // số chương, số câu, số câu theo từng loại issue, phương pháp đánh dấu phát hiện
  errorMessage: text null
  createdAt
}

// app_settings — key/value cho admin
app_settings { key: text pk, value: jsonb, updatedAt }
// keys: 'registration_open' (bool), 'max_decks_per_user' (int, mặc định 30),
//       'max_questions_per_deck' (int, mặc định 3000), 'max_file_mb' (int, mặc định 15)
```

### 5.2 Quy tắc
- Mọi query bộ đề/câu hỏi **phải lọc theo `ownerId = currentUser.id`** (trừ admin, trừ đề public ở phase thư viện).
- Xoá deck → cascade toàn bộ.
- Khi lưu draft từ parser: dùng **transaction** (xoá chapters/questions cũ của deck rồi insert mới) — insert theo lô 200 dòng.

---

## 6. PARSER — THIẾT KẾ CHI TIẾT (QUAN TRỌNG NHẤT)

### 6.1 Kiểu dữ liệu (`src/lib/parser/types.ts`)

```ts
export type MarkFeature =
  | 'highlight'     // w:highlight (tô nền màu kiểu bút dạ quang)
  | 'shading'       // w:shd ở run (tô nền bằng shading)
  | 'paraShading'   // w:shd ở cả đoạn
  | 'cellShading'   // w:shd ở ô bảng
  | 'color'         // màu chữ khác màu chữ chủ đạo của tài liệu
  | 'bold'
  | 'underline'
  | 'italic'
  | 'symbol';       // có ký hiệu * ✓ ✔ (x) (đ) đứng đầu/cuối phương án

export interface RunFormat {
  highlight?: string;   // giá trị w:highlight, vd 'yellow'
  shading?: string;     // hex fill
  color?: string;       // hex, chuẩn hoá in hoa, bỏ 'auto'
  bold?: boolean;
  underline?: boolean;
  italic?: boolean;
}

export interface Segment { text: string; fmt: RunFormat }

export interface Line {
  index: number;               // thứ tự trong tài liệu
  segments: Segment[];         // nội dung theo từng đoạn định dạng
  text: string;                // = nối segments, đã normalize
  listLabel?: { text: string; fmt: RunFormat; kind: 'decimal'|'upperLetter'|'lowerLetter'|'roman'|'bullet'|'other' };
  paraShading?: string;
  cellShading?: string;
  styleName?: string;          // 'Heading 1', 'Title'...
  outlineLevel?: number;       // từ style hoặc w:outlineLvl
  inTable?: { tableIndex: number; row: number; col: number };
}

export interface SourceBlock {   // để render "Xem đoạn gốc"
  lines: { segments: Segment[]; listLabel?: string; paraShading?: string; cellShading?: string }[];
}

export interface ParsedOption {
  key: string;                 // A, B, C, D (chuẩn hoá in hoa)
  text: string;                // đã bỏ nhãn "A." và ký hiệu đánh dấu
  features: Partial<Record<MarkFeature, number>>; // tỉ lệ 0..1 ký tự mang feature
  featureValues: Partial<Record<MarkFeature, string>>; // vd highlight:'yellow', color:'FF0000'
}

export type IssueCode =
  | 'NO_ANSWER' | 'MULTIPLE_ANSWERS' | 'LOW_CONFIDENCE'
  | 'TOO_FEW_OPTIONS' | 'UNUSUAL_OPTION_COUNT' | 'MISSING_OPTION_LETTER' | 'DUPLICATE_OPTION_LETTER'
  | 'EMPTY_STEM' | 'NUMBER_GAP' | 'NUMBER_DUPLICATE' | 'NUMBER_RESTART'
  | 'LONG_OPTION_SUSPECT' | 'DUPLICATE_QUESTION' | 'ENCODING_SUSPECT'
  | 'ANSWER_KEY_CONFLICT';

export type Severity = 'error' | 'warning' | 'info';

export interface Issue {
  code: IssueCode;
  severity: Severity;
  message: string;             // tiếng Việt, hiển thị trực tiếp cho user
  data?: Record<string, unknown>;
}

export interface ParsedQuestion {
  tempId: string;              // id tạm phía client (nanoid)
  originalNumber: number | null;
  stem: string;
  options: ParsedOption[];
  correctKeys: string[];
  confidence: 'high' | 'medium' | 'low' | 'none';
  detectionReason: string;     // vd "Phương án C được tô vàng (highlight)"
  issues: Issue[];
  noShuffle: boolean;
  source: SourceBlock;
  sourceFile: string;
}

export interface ParsedChapter {
  tempId: string;
  title: string;
  detectedFrom: 'heading' | 'numberRestart' | 'file' | 'none';
  expectedCount: number | null;
  questions: ParsedQuestion[];
  issues: Issue[];             // vd số câu ≠ expectedCount
}

export interface ParseSummary {
  totalQuestions: number;
  totalChapters: number;
  markingMethod: { feature: MarkFeature | 'answerLine' | 'answerKey' | 'mixed' | 'unknown'; value?: string; coverage: number };
  // vd {feature:'highlight', value:'yellow', coverage: 0.98} → "Đáp án được tô vàng — nhận diện được 245/250 câu"
  issueCounts: Partial<Record<IssueCode, number>>;
  durationMs: number;
  warnings: string[];          // cảnh báo cấp file, vd "File dùng font cũ TCVN3"
}

export interface ParseResult { chapters: ParsedChapter[]; summary: ParseSummary }

export interface ParseOptions {
  markingHint?: MarkFeature | 'answerLine' | 'auto';  // mặc định 'auto'
  chapterMode?: 'auto' | 'perFile' | 'none';          // mặc định 'auto'
  fileName: string;
}
```

### 6.2 Bước 1 — Giải nén & đọc XML (`docx/unzip.ts`, `docx/xml.ts`)
- `JSZip.loadAsync(arrayBuffer)`. Đọc: `word/document.xml` (bắt buộc), `word/styles.xml`, `word/numbering.xml` (có thể không có).
- Nếu không có `word/document.xml` → throw `ParseError('NOT_DOCX', 'File không phải định dạng .docx hợp lệ. Nếu là file .doc, hãy mở bằng Word và chọn Lưu thành (Save As) → .docx')`.
- Parse bằng `new DOMParser()` của `@xmldom/xmldom`. Helper:
  - `children(el, 'w:p')` — chỉ con trực tiếp theo `nodeName`.
  - `attr(el, 'w:val')`.
  - `first(el, 'w:rPr')`.

### 6.3 Bước 2 — Resolve style (`docx/styles.ts`)
Định dạng thực của một run = gộp theo thứ tự ưu tiên tăng dần:
1. `w:docDefaults/w:rPrDefault/w:rPr`
2. rPr của **paragraph style** (`w:pPr/w:pStyle`) — đi theo chuỗi `w:basedOn` (giới hạn độ sâu 10 tránh vòng lặp)
3. rPr của **character style** (`w:rPr/w:rStyle`) — cũng theo `basedOn`
4. rPr trực tiếp trên run

Đọc từ rPr:
| XML | RunFormat |
|---|---|
| `w:highlight w:val="yellow"` (≠ `none`) | `highlight: 'yellow'` |
| `w:shd w:fill="FFFF00"` (≠ `auto`, ≠ `FFFFFF`) | `shading: 'FFFF00'` |
| `w:color w:val="FF0000"` (≠ `auto`) — nếu có `w:themeColor` mà không có val hữu ích thì ghi `color: 'theme:' + themeColor` | `color` |
| `w:b` (không có val, hoặc val ∉ {`0`,`false`,`off`}) — tương tự `w:bCs` | `bold: true` |
| `w:u w:val` ≠ `none` | `underline: true` |
| `w:i` | `italic: true` |

Lấy thêm từ style: tên style (`w:name`) và `w:outlineLvl` để biết đoạn là heading.

### 6.4 Bước 3 — Auto-numbering (`docx/numbering.ts`)
**Rất quan trọng**: nhiều đề cương dùng danh sách tự động của Word, chữ "Câu 1." hoặc "A." **không có trong text** mà do numbering sinh ra.
- Đọc `numbering.xml`: map `w:num/@w:numId` → `w:abstractNumId` (+ `w:lvlOverride/w:startOverride`); `w:abstractNum` → các `w:lvl` (`w:ilvl`, `w:start`, `w:numFmt`, `w:lvlText` như `"Câu %1."` hoặc `"%1."`, `"%2)"`, rPr của lvl).
- Đoạn có numbering khi có `w:pPr/w:numPr` (hoặc kế thừa từ paragraph style). `numId="0"` = tắt numbering.
- Duy trì bộ đếm theo `abstractNumId` (Word đếm theo abstractNum, trừ khi có startOverride → đếm riêng theo numId). Khi level k tăng → reset mọi level > k.
- Định dạng số: `decimal` → 1, `upperLetter` → A, `lowerLetter` → a, `upperRoman`/`lowerRoman` → I/i, `bullet` → bỏ qua (không dùng làm nhãn).
- Thay `%1..%9` trong `lvlText` bằng giá trị đếm của level tương ứng.
- Gán vào `line.listLabel = { text, fmt, kind }`. `fmt` của nhãn = rPr của lvl gộp với rPr dấu đoạn (`w:pPr/w:rPr`) — vì người dùng hay tô màu cả dấu đoạn khiến nhãn "C." cũng bị tô.
- Viết test riêng cho numbering (xem 14.2).

### 6.5 Bước 4 — Trích xuất Line (`docx/extract-lines.ts`)
Duyệt `w:body` theo đúng thứ tự:
- `w:p` → 1 Line.
- `w:tbl` → duyệt `w:tr` → `w:tc` → các `w:p` bên trong; mỗi `w:p` thành Line có `inTable` và `cellShading` (từ `w:tcPr/w:shd/@w:fill`). Bảng lồng bảng: đệ quy.
- `w:sdt` → đi vào `w:sdtContent`.
- Trong `w:p`, lấy text từ: `w:r/w:t`, `w:r/w:tab` → `\t`, `w:r/w:br` → `\n`, `w:r/w:sym` → bỏ qua hoặc ký tự tương ứng nếu là ✓, `w:hyperlink/w:r`, `w:ins/w:r` (giữ), **bỏ** `w:del`, `w:smartTag/w:r`, `w:fldSimple/w:r`. Bỏ `w:instrText` (mã field).
- Gộp các run liền nhau có cùng fmt thành 1 Segment.
- Bỏ Line rỗng (sau trim) **nhưng** ghi nhận "dòng trống" như ranh giới mềm (structure.ts dùng để kết thúc phương án cuối).
- Nếu một Line chứa `\n` (soft break) → tách thành nhiều Line con (giữ fmt theo offset), vì nhiều người gõ "A. ...↵B. ..." bằng Shift+Enter.

### 6.6 Bước 5 — Chuẩn hoá (`normalize.ts`)
- `text.normalize('NFC')` (file Vietnamese hay bị NFD).
- `\u00A0` (nbsp), `\u2002-\u200B` → space; gộp nhiều space; trim.
- Dấu ngoặc kép cong giữ nguyên (chỉ để hiển thị).
- **Phát hiện font cũ TCVN3/VNI**: nếu tỉ lệ ký tự thuộc bảng ký tự đặc trưng TCVN3 (ví dụ `¸ µ ¶ · ¹ ¨ ¾ » ¼ ½ Æ © Ç Ê É Ë Ì Î Ï ®`) cao bất thường và gần như không có chữ có dấu Unicode → thêm `summary.warnings`: "File có vẻ dùng font cũ (TCVN3/VNI), chữ có thể bị lỗi. Hãy mở file trong Word, dùng Unikey → Công cụ chuyển mã sang Unicode rồi import lại." và issue `ENCODING_SUSPECT` cho từng câu bị ảnh hưởng. (Bộ chuyển mã tự động: để Phase optional.)

### 6.7 Bước 6 — Patterns (`patterns.ts`)
Tất cả regex dùng cờ `iu`, áp lên `text` đã normalize (và nếu có `listLabel` thì xét chuỗi `listLabel.text + ' ' + text`).

```ts
// Chương / phần — chỉ chấp nhận nếu dòng ngắn (≤ 160 ký tự) HOẶC là heading style
CHAPTER = /^\s*(chương|chuong|phần|phan|bài|bai|chủ đề|chu de|chuyên đề|module|học phần)\s+([0-9]+|[IVXLC]+)\b[\s.:\-–—]*(.*)$/iu
// Số câu kỳ vọng trong tiêu đề: "(30 câu)", "- 45 câu hỏi"
EXPECTED_COUNT = /\(?\s*(\d{1,4})\s*câu(\s*hỏi)?\s*\)?/iu

// Câu hỏi
QUESTION_A = /^\s*(câu|cau|câu hỏi|question|q)\s*(\d{1,4})\s*[.:)\-–—]?\s*(.*)$/iu
QUESTION_B = /^\s*(\d{1,4})\s*[.)]\s+(.*)$/u            // "12. Nội dung" — chỉ dùng khi tài liệu không có kiểu A
// listLabel kind=decimal cũng tính là câu hỏi

// Phương án
OPTION = /^\s*([A-Fa-f])\s*[.)\/:]\s*(.*)$/u              // "A. ", "a) ", "B/ ", "C: "
// listLabel kind=upperLetter|lowerLetter cũng tính là phương án

// Nhiều phương án trên một dòng: "A. xxx    B. yyy" hoặc tách bởi \t
INLINE_OPTION_SPLIT = /(?:^|\s{2,}|\t|\s)(?=[A-F]\s*[.)]\s+\S)/u  // dùng kết hợp kiểm tra thứ tự A<B<C<D (6.7.1)

// Dòng đáp án tường minh
ANSWER_LINE = /^\s*(đáp án|dap an|đ\/a|đa|answer|ans|key)\s*(đúng)?\s*[:\-–=]?\s*([A-Fa-f])\b/iu

// Bảng đáp án (cuối chương / cuối file): "1-A 2-C 3.B 4:D" hoặc "1A 2C"
ANSWER_KEY_HEADER = /^\s*(bảng\s+)?đáp án\s*(chương\s+\S+)?\s*:?\s*$/iu
ANSWER_KEY_PAIR = /(\d{1,4})\s*[.\-:)]?\s*([A-Fa-f])\b/gu

// Ký hiệu đánh dấu thủ công ở phương án
SYMBOL_MARK = /^\s*[*✓✔√]\s*|\s*[*✓✔√]\s*$|\(\s*(x|đ|đúng)\s*\)\s*$/iu

// Phương án không được trộn
NO_SHUFFLE = /(cả|tất cả|cả hai|cả ba).{0,25}(đều|trên|đúng|sai)|(đáp án|phương án|ý)\s+(trên|[A-F]\s*(và|,)\s*[A-F])|\b[A-F]\s*(và|,|\+)\s*[A-F]\b.{0,10}(đúng|sai)|không (có )?(đáp án|phương án) nào/iu
```

#### 6.7.1 Tách phương án cùng dòng (`split-inline-options.ts`)
- Chỉ áp dụng khi dòng bắt đầu bằng một OPTION và còn chứa ít nhất một chữ cái kế tiếp theo thứ tự (`B.` sau `A.`, `C.` sau `B.`…) đứng sau khoảng trắng/tab.
- Duyệt tìm vị trí xuất hiện của nhãn **kế tiếp đúng thứ tự** (A→B→C→D) để tránh tách nhầm câu như "…theo mục C. Mác…": chỉ tách nếu trước nhãn là `\t` hoặc ≥2 space, **hoặc** nhãn kế tiếp đúng thứ tự và các phần tách ra đều không rỗng.
- Cắt segments theo offset ký tự để mỗi phương án giữ đúng định dạng của nó (đáp án đúng tô màu chỉ một phần dòng).
- Áp dụng tương tự cho câu hỏi có phương án dính chung dòng với stem: "Câu 5: ... ? A. x B. y C. z D. t" → tách stem + phương án nếu tìm được chuỗi A<B<C<D đầy đủ.

### 6.8 Bước 7 — Máy trạng thái dựng cấu trúc (`structure.ts`)

```
state: { chapter: RawChapter|null, question: RawQuestion|null, lastOption: RawOption|null,
         phase: 'idle'|'stem'|'options', answerKeyMode: boolean }

for line in lines:
  1. Nếu answerKeyMode:
       nếu line khớp ANSWER_KEY_PAIR ≥ 2 cặp → gom vào answerKeys[chapter]; continue
       ngược lại answerKeyMode = false (rơi xuống xử lý tiếp)
  2. Nếu khớp ANSWER_KEY_HEADER, hoặc line có ≥ 5 cặp ANSWER_KEY_PAIR và không phải câu hỏi
       → answerKeyMode = true; gom cặp nếu có; continue
     (Bảng đáp án dạng table: các ô chứa "1" "A" xen kẽ hoặc "1-A" → xử lý trong answer-key.ts bằng cách
      nối text các ô cùng hàng rồi chạy ANSWER_KEY_PAIR)
  3. Nếu khớp CHAPTER (và (line ngắn hoặc heading style)) và phase != 'stem'
       → đóng question hiện tại; mở chapter mới {title: line.text, detectedFrom:'heading', expectedCount}
       → continue
     Nếu phase == 'stem' (đang giữa nội dung câu hỏi) thì coi là nối stem (vì câu hỏi có thể chứa chữ "chương").
  4. Nếu khớp ANSWER_LINE và question != null
       → question.answerLine = letter; continue
  5. Nếu khớp QUESTION (A, hoặc B khi tài liệu không dùng kiểu A, hoặc listLabel decimal)
       → đóng question cũ; mở question mới {originalNumber, stem: phần còn lại}
       → nếu phần còn lại chứa phương án inline → tách (6.7.1) → phase='options'
       → nếu chưa có chapter → tạo chapter ngầm "Tất cả câu hỏi" (detectedFrom:'none')
       → phase='stem'; continue
     Quyết định "tài liệu dùng kiểu A hay B": quét trước toàn bộ lines, đếm số dòng khớp QUESTION_A;
     nếu ≥ 3 → chỉ dùng A (tránh nhận nhầm "1. ý thứ nhất" trong stem thành câu mới).
  6. Nếu khớp OPTION (hoặc listLabel letter) và question != null
       → tách inline nếu cần; với mỗi phương án: nếu key đã tồn tại trong question → issue DUPLICATE_OPTION_LETTER
       → push option; lastOption = option; phase='options'; continue
     Nếu question == null → bỏ qua (ghi vào orphanLines để báo cáo).
  7. Dòng thường:
       phase=='stem'    → nối vào stem (xuống dòng)
       phase=='options' → nếu dòng trước là dòng trống và dòng này dài > 0 và không có dấu hiệu gì
                           → có thể là văn bản rác/ghi chú → nối vào lastOption nhưng gắn cờ
                           else nối vào lastOption
       phase=='idle'    → nếu chưa có câu nào trong chapter và dòng ngắn: coi là phụ đề chương (nối vào title nếu title chỉ là "Chương 1")
                           else bỏ qua (orphanLines)
```
- Mỗi RawQuestion giữ danh sách `Line` gốc đã tạo nên nó → dựng `source: SourceBlock`.
- Sau vòng lặp: đóng question cuối.

#### 6.8.1 Chế độ chia chương
- `chapterMode='auto'`:
  - Có heading CHAPTER → dùng.
  - Không có heading nhưng **số câu reset về 1** (ví dụ ...Câu 45, Câu 1, Câu 2...) → tự tách chương tại mỗi lần reset, đặt tên "Phần 1", "Phần 2"... với `detectedFrom:'numberRestart'` + issue info "Không tìm thấy tiêu đề chương; đã tự chia theo chỗ số câu bắt đầu lại từ 1. Hãy kiểm tra và đổi tên chương."
  - Không có gì → 1 chương "Tất cả câu hỏi".
- `chapterMode='perFile'` (import nhiều file, mỗi file 1 chương): tên chương = tên file bỏ đuôi; heading bên trong file bị bỏ qua (nhưng nếu một file chứa nhiều heading chương → cảnh báo, hỏi người dùng có muốn dùng chế độ auto không).
- `chapterMode='none'`: gộp hết vào 1 chương.
- Import nhiều file với `auto`: chạy parse từng file, nối danh sách chương theo thứ tự file người dùng sắp xếp.

### 6.9 Bước 8 — Nhận diện đáp án (`answer-detect.ts`)

**Ý tưởng:** đáp án đúng là phương án có **định dạng khác biệt** so với các phương án còn lại trong cùng câu, và kiểu khác biệt đó **hiếm trong toàn tài liệu** (≈ 1/4 số phương án).

1. **Tính feature cho mỗi phương án**: với mỗi MarkFeature, tỉ lệ ký tự (không tính khoảng trắng) của phần nội dung phương án mang feature đó.
   - `color`: so với **màu chủ đạo** của tài liệu (màu xuất hiện nhiều ký tự nhất trong toàn bộ lines; coi undefined/'000000'/auto là "mặc định").
   - Nếu **nhãn** (chữ "C." trong text hoặc listLabel) mang feature → tỉ lệ = max(tỉ lệ, 1.0) cho feature đó (người ta hay chỉ tô chữ cái).
   - `paraShading`, `cellShading` → 1.0 nếu có.
   - `symbol` → 1.0 nếu SYMBOL_MARK khớp (và **xoá ký hiệu khỏi text**).
   - Một phương án "mang" feature nếu tỉ lệ ≥ 0.5.
2. **Baseline toàn tài liệu**: `rate[f]` = (số phương án mang f) / (tổng số phương án). Feature f là **phân biệt (discriminative)** nếu `0 < rate[f] ≤ 0.45`. (Ví dụ cả file in đậm phương án thì bold không còn ý nghĩa.)
3. **Trọng số**: highlight 3, shading 3, paraShading 3, cellShading 3, color 3, symbol 3, underline 2, bold 2, italic 1. Dòng `ANSWER_LINE` → 5. Bảng đáp án (answer key) → 5.
4. **Chấm từng câu**: điểm phương án = tổng trọng số các feature phân biệt mà phương án đó mang **và không phải mọi phương án trong câu đều mang**.
5. **Ra quyết định**:
   - Có ANSWER_LINE hoặc answer key cho câu này → dùng nó, `confidence='high'`. Nếu định dạng cũng chỉ ra một phương án **khác** → issue `ANSWER_KEY_CONFLICT` (error) "Dòng 'Đáp án: B' khác với phương án được tô màu (C)" và chọn theo dòng đáp án.
   - Đúng 1 phương án có điểm > 0: điểm ≥ 3 → `high`; điểm 2 → `medium`; điểm 1 → `low` + issue LOW_CONFIDENCE.
   - ≥ 2 phương án có điểm > 0: nếu điểm cao nhất duy nhất và gấp ≥ 2 lần điểm thứ hai → chọn, `medium` + issue warning "Có nhiều phương án được định dạng khác thường, đã chọn X". Ngược lại → `correctKeys=[]`, `none`, issue `MULTIPLE_ANSWERS` (error) liệt kê các phương án ứng viên.
   - Không phương án nào → `none`, issue `NO_ANSWER` (error).
6. **`markingHint`** khác 'auto' (người dùng chọn tay ở bước import): chỉ xét đúng feature đó (bỏ bước baseline), trọng số 3.
7. `detectionReason` tiếng Việt, ví dụ: "C được tô nền vàng", "B có chữ màu đỏ", "Theo dòng 'Đáp án: D' trong file", "Theo bảng đáp án cuối chương".
8. **Summary.markingMethod**: feature xuất hiện nhiều nhất trong các quyết định; coverage = số câu có đáp án / tổng câu. Tên hiển thị:
   - highlight: "tô nền (highlight) màu {vàng/xanh lá/...}" — map tên màu Word sang tiếng Việt: yellow→vàng, green→xanh lá, cyan→xanh ngọc, magenta→hồng, red→đỏ, blue→xanh dương, lightGray→xám nhạt, darkYellow→vàng đậm...
   - color: "chữ màu {mô tả hex gần nhất: đỏ/xanh dương/xanh lá/cam/tím}".

### 6.10 Bước 9 — Kiểm tra lỗi (`validate.ts`)
Mỗi câu:
| Code | Mức | Điều kiện | Thông điệp (VN) |
|---|---|---|---|
| NO_ANSWER | error | correctKeys rỗng | "Không tìm thấy đáp án được đánh dấu" |
| MULTIPLE_ANSWERS | error | xem 6.9 | "Có nhiều phương án được đánh dấu: B, D" |
| LOW_CONFIDENCE | warning | confidence low | "Đáp án nhận diện chưa chắc chắn" |
| TOO_FEW_OPTIONS | error | < 2 phương án | "Câu này chỉ có {n} phương án" |
| UNUSUAL_OPTION_COUNT | warning | số phương án ≠ số phổ biến nhất của chương (thường 4) | "Câu này có {n} phương án (các câu khác có 4)" |
| MISSING_OPTION_LETTER | warning | thiếu chữ giữa (A,B,D) | "Thiếu phương án C — có thể bị dính vào phương án khác" |
| DUPLICATE_OPTION_LETTER | error | trùng chữ | "Có 2 phương án cùng là B — có thể 2 câu bị dính nhau" |
| EMPTY_STEM | error | stem rỗng | "Câu hỏi không có nội dung" |
| LONG_OPTION_SUSPECT | warning | phương án > 3× độ dài trung vị VÀ chứa "?" hoặc xuống dòng | "Phương án dài bất thường — có thể đã dính nội dung câu sau" |
| ENCODING_SUSPECT | warning | 6.6 | "Chữ có thể bị lỗi font" |
| DUPLICATE_QUESTION | info | stem (lowercase, bỏ dấu câu) trùng câu khác trong bộ | "Trùng với Câu {n} ở {chương}" |

Mỗi chương (theo originalNumber):
| Code | Mức | Điều kiện | Thông điệp |
|---|---|---|---|
| NUMBER_GAP | warning (gắn vào câu sau chỗ hổng) | số nhảy cóc | "Sau Câu 12 là Câu 14 — có thể thiếu Câu 13" |
| NUMBER_DUPLICATE | warning | số lặp | "Có 2 câu cùng số 20" |
| NUMBER_RESTART | warning | số quay về 1 giữa chương (khi chương lấy từ heading) | "Số câu bắt đầu lại từ 1 — có thể đây là chương mới. [Tách chương tại đây]" |
| (chapter) count mismatch | warning | expectedCount ≠ số câu | "Tiêu đề ghi 30 câu nhưng đọc được 28 câu" |

Ngoài ra trong summary: `orphanLines` (số dòng không gán được) → nếu > 0: "Có {n} đoạn văn không thuộc câu hỏi nào" (có nút xem danh sách ở màn đối chiếu).

### 6.11 API của thư viện
```ts
export async function parseDocx(file: ArrayBuffer, opts: ParseOptions): Promise<ParseResult>;
export function parsePlainText(text: string, opts: ParseOptions): ParseResult; // cho chức năng dán văn bản: không có định dạng → chỉ dùng symbol + answerLine + answerKey
export function reparse(lines: Line[], opts: ParseOptions): ParseResult;        // dùng khi user đổi markingHint mà không cần đọc lại file (cache lines trong worker)
export function revalidate(chapters: ParsedChapter[]): ParsedChapter[];        // chạy lại validate sau khi user sửa
```
`revalidate` dùng chung ở màn đối chiếu (client) và server (khi lưu) — **không phụ thuộc docx**, đặt trong `validate.ts` và import được ở cả hai phía.

### 6.12 Web Worker (`src/lib/workers/parser.worker.ts`)
- Dùng comlink expose `{ parseFiles(files: {name, buffer}[], opts), reparse(opts) }`.
- Gửi tiến độ qua callback (comlink.proxy): "Đang giải nén…", "Đang đọc định dạng…", "Đang tách câu hỏi… (120/450)", "Đang kiểm tra…".
- Khởi tạo trong component client: `new Worker(new URL('../lib/workers/parser.worker.ts', import.meta.url), { type: 'module' })`. Kiểm tra chạy được với bundler của Next (Turbopack/webpack) — nếu không, đọc docs Next về Web Worker và điều chỉnh.
- Timeout 60s → báo lỗi thân thiện.

---

## 7. MÀN HÌNH IMPORT (WIZARD)

Route: `/import`. 3 bước, hiển thị stepper trên cùng.

**Bước 1 — Chọn file**
- Vùng kéo-thả lớn + nút "Chọn file". Nhận `.docx` (nhiều file). File `.doc` → báo ngay hướng dẫn Save As. File `.pdf` → "Chưa hỗ trợ PDF. Mẹo: mở PDF bằng Word (Word tự chuyển) rồi lưu .docx, kiểm tra màu đáp án còn giữ không."
- Tab phụ "Dán văn bản": textarea + hướng dẫn quy ước: đặt `*` trước phương án đúng, hoặc thêm dòng `Đáp án: B` dưới mỗi câu.
- Ô "Tên bộ đề" (mặc định tên file), ô "Môn học" (combobox gợi ý: Triết học Mác–Lênin, Kinh tế chính trị Mác–Lênin, Chủ nghĩa xã hội khoa học, Tư tưởng Hồ Chí Minh, Lịch sử Đảng Cộng sản Việt Nam, Pháp luật đại cương, Khác…).
- Khi nhiều file: danh sách file kéo để sắp thứ tự + lựa chọn "Mỗi file là một chương" / "Tự nhận diện chương trong file".
- Giới hạn: mỗi file ≤ `max_file_mb`.

**Bước 2 — Đang đọc** (worker chạy, progress bar + dòng trạng thái). Lỗi → hiện thông báo + nút thử lại.

**Bước 3 — Tóm tắt nhanh** (trước khi vào màn đối chiếu)
- Thẻ tóm tắt lớn:
  - "Đọc được **250 câu** trong **6 chương**"
  - "Đáp án được đánh dấu bằng: **tô nền vàng** — nhận diện được **245/250** câu"
  - "**5 câu cần bạn kiểm tra**, 3 cảnh báo nhẹ"
  - Bảng nhỏ: Chương | Số câu | Khoảng số câu (Câu 1–45) | Cảnh báo
- "Đáp án không đúng kiểu này?" → dropdown chọn tay cách đánh dấu (Tự động / Tô nền / Màu chữ / In đậm / Gạch chân / In nghiêng / Dòng "Đáp án:") → gọi `reparse` tức thì.
- Nút chính: **"Lưu & đối chiếu từng câu"** → gọi server action `createDraftDeck` → chuyển tới `/decks/{id}/review`.
- Ghi `import_logs` (thành công/thất bại, stats, không lưu nội dung câu hỏi).

---

## 8. MÀN HÌNH ĐỐI CHIẾU / SỬA (`/decks/[deckId]/review`)

Mục tiêu: người dùng **cầm file gốc**, lướt qua và yên tâm rằng web đọc đúng 100%.

### 8.1 Bố cục
- **Thanh trên (sticky):** tên bộ đề • "250 câu • 6 chương" • badge đỏ "5 lỗi" • badge vàng "3 cảnh báo" • nút **"Hoàn tất kiểm tra"**.
- **Desktop:** sidebar trái danh sách chương: `Chương 1: … (45 câu · Câu 1–45)`, icon ✓ xanh nếu chương đã tick "đã kiểm tra", chấm đỏ nếu có lỗi. Phần chính bên phải.
- **Mobile:** sidebar thành dropdown/sheet chọn chương ở trên.
- **Thanh lọc:** `Tất cả` • `Cần kiểm tra (lỗi)` • `Cảnh báo` • `Đã sửa` • ô tìm kiếm theo nội dung/số câu ("Câu 37" nhảy thẳng tới).
- **Chuyển chế độ xem:** `Chi tiết` (thẻ từng câu) | `Bảng đáp án rút gọn` (lưới `1-A 2-C 3-B…` theo chương — **so với file cực nhanh**) | `Danh sách gọn` (mỗi câu 1 dòng: số + đầu câu hỏi 60 ký tự + đáp án).

### 8.2 Thẻ câu hỏi (QuestionCard)
```
┌───────────────────────────────────────────────────────────┐
│ Câu 12  (số trong file: 12)        [Độ tin cậy: Cao ●]  ⋮ │
│ Nội dung câu hỏi ...                                      │
│  ( A ) ...                                                │
│  (✔C ) ... ← nền xanh lá, có dấu tích                      │
│  ( B ) ...                                                │
│  ( D ) ...                                                │
│ ⓘ Nhận diện: C được tô nền vàng                           │
│ ⚠ Sau Câu 11 là Câu 13 — có thể thiếu Câu 12   (nếu có)   │
│ [Xem đoạn gốc ▾]                         [✎ Sửa]          │
└───────────────────────────────────────────────────────────┘
```
- **Bấm vào chữ cái phương án = đặt làm đáp án đúng** (1 chạm). Giữ Shift/nhấn giữ để chọn nhiều đáp án (hiếm). Có toast "Đã đổi đáp án Câu 12: C → B" + nút Hoàn tác.
- Thẻ có lỗi: viền đỏ; cảnh báo: viền vàng; đã sửa: nhãn nhỏ "Đã sửa".
- **"Xem đoạn gốc"**: render `source` với đúng màu nền/màu chữ/đậm/gạch chân như Word (map highlight name → màu CSS; shading hex → `background`), font mono nhẹ. Đây là thứ giúp người dùng tin tưởng.
- **Menu ⋮:** Chuyển sang chương… • Tách thành 2 câu (chọn vị trí) • Gộp với câu tiếp theo • Thêm phương án • Xoá phương án • Bỏ qua câu này (không học) • Xoá câu • Đổi số câu gốc.
- **Chế độ Sửa:** stem và từng phương án thành textarea tự giãn; nút Lưu/Huỷ.

### 8.3 Thao tác cấp chương
- Đổi tên chương; Gộp với chương trước; **Tách chương tại câu…** (chọn số câu); Thêm chương trống; Kéo thả sắp xếp chương; Xoá chương (hỏi: xoá cả câu hay chuyển câu sang chương khác).
- **Chuyển hàng loạt:** chọn nhiều câu (checkbox ở chế độ Danh sách gọn) → "Chuyển sang chương…". Hoặc "Chuyển Câu từ __ đến __ sang chương __".
- Ô tick **"Tôi đã kiểm tra chương này"** ở cuối mỗi chương.
- Đầu mỗi chương hiển thị: "45 câu · Câu 1 → 45 · Tiêu đề ghi 45 câu ✓" (hoặc ⚠ nếu lệch).

### 8.4 Lưu & trạng thái
- Store zustand giữ toàn bộ deck đang sửa. Mỗi thay đổi → `revalidate` cục bộ → cập nhật badge → **autosave debounce 1.5s** qua server action `saveReviewPatch(deckId, patch)` (patch theo câu/chương, không gửi cả deck). Hiển thị "Đã lưu ✓ / Đang lưu…".
- Lịch sử hoàn tác 20 bước (Ctrl+Z trên desktop + nút Hoàn tác).
- **"Hoàn tất kiểm tra"**:
  - Nếu còn lỗi (error) chưa xử lý → dialog liệt kê, nút "Đi tới câu lỗi đầu tiên". Người dùng có thể "Bỏ qua các câu lỗi" (đặt `excluded=true`) để vẫn hoàn tất.
  - Nếu chưa tick hết chương → nhắc nhẹ (không chặn): "Bạn chưa đánh dấu đã kiểm tra 2 chương. Vẫn tiếp tục?"
  - Thành công → `status='ready'` → chuyển `/decks/{id}`.
- Bộ đề `ready` vẫn vào lại trang đối chiếu để sửa bất cứ lúc nào (nút "Sửa đề" ở trang bộ đề).
- **Import lại file đã sửa**: ở trang bộ đề có "Thay bằng file mới" → chạy lại wizard, lưu đè (cảnh báo: thống kê ôn tập của các câu bị đổi sẽ mất; khớp câu cũ–mới theo stem đã chuẩn hoá để giữ thống kê khi có thể).

---

## 9. CHẾ ĐỘ HỌC

### 9.1 Trang bộ đề `/decks/[deckId]`
- Đầu trang: tên, môn, tổng số câu, % đã làm, % đúng.
- Danh sách chương dạng thẻ: tên, số câu, thanh tiến độ (đã làm/đúng), nút **"Luyện tập"**.
- Các nút lớn phía trên:
  - **Luyện tập** (chọn chương — mặc định tất cả)
  - **Thi thử**
  - **Ôn câu sai** (số câu sai hiện tại, disabled nếu 0)
  - **Câu đánh dấu ★**
- Nút phụ: Sửa đề • Bảng đáp án • Đổi tên • Xoá bộ đề.

### 9.2 Dialog thiết lập phiên (gọn, có giá trị mặc định nhớ trong localStorage)
- Chọn chương (checkbox, "Chọn tất cả").
- Số câu: Tất cả / 10 / 20 / 30 / 50 / tuỳ nhập.
- Trộn thứ tự câu (mặc định bật cho Thi thử, tắt cho Luyện tập).
- Trộn phương án (mặc định tắt; câu `noShuffle` không bao giờ trộn). ⚠ Khi trộn phương án, **nhãn A/B/C/D hiển thị theo vị trí mới**, còn lưu đáp án theo key gốc.
- Thi thử: thời gian (mặc định 1 phút/câu, có thể tắt).
- Server action `startSession` tạo `study_sessions` với `questionIds` + `optionOrders` cố định → refresh trang không mất thứ tự.

### 9.3 Màn làm bài `/decks/[deckId]/study?session={id}`
- Trên: "Câu 7/20" • thanh tiến độ • (Thi thử) đồng hồ đếm ngược • nút ★ đánh dấu • nút ⚑ báo lỗi • nút thoát.
- Giữa: nội dung câu hỏi chữ to (18px mobile), 4 nút phương án **full-width**, cao ≥ 52px, nhãn chữ cái tròn bên trái.
- **Luyện tập:** chọn → khoá ngay; đúng: nút xanh + rung nhẹ/âm thanh tuỳ chọn; sai: nút chọn đỏ + đáp án đúng xanh. Hiện nhỏ "Câu gốc số 12 · Chương 2". Nút **"Câu tiếp"** to ở dưới (sticky trên mobile).
- **Thi thử:** chọn → chỉ tô viền xanh dương, có thể đổi; nút Trước/Sau; nút **"Nộp bài"**; hết giờ tự nộp.
- **Bảng điều hướng câu** (lưới ô số, mở bằng nút): xám = chưa làm, xanh/đỏ (luyện tập) hoặc xanh dương (thi thử đã chọn), ★ = đánh dấu.
- **Phím tắt desktop:** `1-4` hoặc `A-D` chọn; `Enter`/`Space` câu tiếp; `←/→` trước/sau; `S` đánh dấu sao. Ghi chú phím tắt nhỏ ở chân trang.
- **Lưu tiến độ:** mỗi lần trả lời gọi server action `submitAnswer(sessionId, questionId, chosenKey)` (không chặn UI, retry khi lỗi mạng, hàng đợi trong localStorage nếu offline). Server tự chấm (không tin client), cập nhật `session_answers` + `user_question_stats`. Thi thử: gửi từng câu như nháp, chấm khi `finishSession`.
- Thoát giữa chừng → phiên còn dở; trang bộ đề hiện "Tiếp tục phiên dở (7/20)".

### 9.4 Kết quả `/decks/[deckId]/results/[sessionId]`
- Điểm lớn: "16/20 đúng (80%)", thời gian làm, so với lần trước.
- Kết quả theo chương (nếu nhiều chương).
- Danh sách câu sai (mở rộng được): câu hỏi, bạn chọn (đỏ), đáp án đúng (xanh), nút ★, nút ⚑ báo lỗi.
- Nút: **"Làm lại các câu sai"** • "Làm phiên mới" • "Về bộ đề".

### 9.5 Ôn câu sai
- Tập câu: `user_question_stats.lastResult = false` (thuộc deck, chưa bị excluded). Làm đúng 1 lần trong chế độ này → `lastResult=true` → tự rời danh sách.

### 9.6 Báo lỗi câu hỏi
- Nút ⚑ → dialog chọn lý do (Sai đáp án / Lỗi chính tả / Sai chương / Trùng câu / Khác) + ghi chú.
- Nếu người báo **là chủ đề** → thay vì tạo report, mở thẳng dialog sửa nhanh câu đó (chọn lại đáp án ngay tại chỗ) — vì đề là của chính họ. Report chỉ dùng cho đề public (phase thư viện) và luôn hiển thị ở admin.

---

## 10. XÁC THỰC (BETTER AUTH)

- `src/lib/auth.ts`: `betterAuth({ database: drizzleAdapter(db, { provider: 'pg' }), emailAndPassword: { enabled: true, minPasswordLength: 8 }, socialProviders: { google: {...} } /* chỉ bật nếu có env */, plugins: [admin(), nextCookies()] })`. Kiểm tra lại tên hàm/plugin theo docs Better Auth hiện tại.
- Route handler `/api/auth/[...all]/route.ts` dùng `toNextJsHandler(auth)`.
- `src/lib/session.ts`:
  - `getSession()` → `auth.api.getSession({ headers: await headers() })`
  - `requireUser()` → redirect `/login?next=...` nếu chưa đăng nhập; nếu `banned` → đăng xuất + thông báo.
  - `requireAdmin()` → 404 nếu không phải admin (không lộ trang admin tồn tại).
- `proxy.ts`/`middleware.ts`: chỉ kiểm tra có cookie session để redirect sớm cho `/dashboard`, `/import`, `/decks/*`, `/admin/*`. **Kiểm tra thật luôn ở server component / server action.**
- Trang đăng ký: Họ tên, Email, Mật khẩu, Nhập lại mật khẩu. Kiểm tra `registration_open` trong `app_settings` (admin có thể tắt đăng ký).
- Trang đăng nhập: Email, Mật khẩu, "Đăng nhập với Google" (ẩn nếu chưa cấu hình), link "Chưa có tài khoản? Đăng ký".
- Lỗi hiển thị tiếng Việt (map mã lỗi Better Auth → câu tiếng Việt: sai mật khẩu, email đã tồn tại, tài khoản bị khoá...).
- Rate limit: bật rate limit có sẵn của Better Auth cho sign-in/sign-up.
- **Quên mật khẩu**: phase optional (cần Resend). Tạm thời: admin có thể đặt lại mật khẩu cho user ở trang admin.
- **Admin đầu tiên:** env `ADMIN_EMAILS="a@x.com,b@y.com"` — trong hook `databaseHooks.user.create.before` (hoặc after) nếu email thuộc danh sách thì set `role='admin'`. Thêm script `pnpm admin:promote <email>` cho user đã tồn tại.

---

## 11. TRANG ADMIN (`/admin`)

Layout riêng: sidebar (Tổng quan, Người dùng, Bộ đề, Báo lỗi, Nhật ký import, Cài đặt), header ghi "Quản trị".

1. **Tổng quan:** thẻ số liệu (tổng user, user mới 7 ngày, tổng bộ đề, tổng câu hỏi, số phiên học 7 ngày, tỉ lệ import thành công), biểu đồ đơn giản phiên học theo ngày (14 ngày) — dùng `recharts` (shadcn chart) hoặc bảng nếu muốn nhẹ.
2. **Người dùng:** bảng có tìm kiếm (email/tên), phân trang 20/trang; cột: tên, email, vai trò, số bộ đề, ngày tạo, trạng thái. Hành động: đổi vai trò (user/admin — không cho tự hạ quyền chính mình nếu là admin cuối cùng), khoá/mở khoá (kèm lý do), đặt lại mật khẩu (sinh mật khẩu tạm hiển thị 1 lần), xoá tài khoản (dialog xác nhận gõ email).
3. **Bộ đề:** bảng tất cả bộ đề: tên, chủ sở hữu, số câu, trạng thái, visibility, ngày tạo. Hành động: xem (read-only review page), xem `parseSummary`, xoá, (phase thư viện) duyệt public/gắn "nổi bật".
4. **Báo lỗi:** danh sách report, lọc theo trạng thái; mở → thấy câu hỏi + đáp án hiện tại + lý do; hành động: sửa nhanh đáp án, Đã xử lý, Bỏ qua.
5. **Nhật ký import:** bảng import_logs (user, file, thành công?, thời gian, số câu, số lỗi theo loại, phương pháp đánh dấu). Lọc "chỉ thất bại" / "nhiều lỗi (>10% câu)". Dùng để cải thiện parser.
6. **Cài đặt:** bật/tắt đăng ký, giới hạn số bộ đề/người, số câu/bộ, dung lượng file.

Mọi server action admin bắt đầu bằng `await requireAdmin()` và ghi log console có cấu trúc.

---

## 12. DANH SÁCH SERVER ACTIONS

Tất cả: validate bằng zod, gọi `requireUser()`/`requireAdmin()`, kiểm tra quyền sở hữu, trả về `{ ok: true, data } | { ok: false, error: string /* tiếng Việt */ }`.

| File | Action | Mô tả |
|---|---|---|
| deck.ts | `createDraftDeck(input)` | input: title, subject, sourceFiles, parseSummary, chapters (đã parse). Kiểm tra giới hạn. Transaction insert. Trả deckId |
| deck.ts | `appendDraftBatch(deckId, chapters)` | dùng khi payload lớn, gửi theo lô |
| deck.ts | `renameDeck`, `deleteDeck`, `replaceDeckContent(deckId, parsed)` | |
| review.ts | `saveReviewPatch(deckId, patch)` | patch: `{ questions?: Upsert[], deletedQuestionIds?: [], chapters?: Upsert[], deletedChapterIds?: [], moves?: {questionId, chapterId, orderIndex}[] }`. Server chạy `revalidate` lại để lưu `issues` chính xác |
| review.ts | `setChapterVerified(chapterId, bool)` | |
| review.ts | `finalizeDeck(deckId, { excludeErrored: boolean })` | status → ready |
| study.ts | `startSession(deckId, config)` | chọn câu, trộn (seeded RNG), tạo session |
| study.ts | `submitAnswer(sessionId, questionId, chosenKey)` | idempotent (upsert) |
| study.ts | `finishSession(sessionId)` | chấm, cập nhật stats |
| study.ts | `toggleStar(questionId)` | |
| report.ts | `createReport(...)`, `resolveReport(...)` | |
| admin.ts | `adminListUsers`, `adminSetRole`, `adminBanUser`, `adminUnbanUser`, `adminResetPassword`, `adminDeleteUser`, `adminDeleteDeck`, `adminUpdateSettings`, `adminStats` | ưu tiên dùng API có sẵn của plugin admin Better Auth cho user |

Đọc dữ liệu: dùng truy vấn trực tiếp trong Server Components (hàm trong `src/lib/queries/*.ts`), không cần API route.

---

## 13. UI/UX — QUY TẮC

- **Màu:** nền trắng / `slate-50`; chữ `slate-900`; primary `blue-600`; đúng `green-600` (nền `green-50`); sai `red-600` (nền `red-50`); cảnh báo `amber-500`; lỗi `red-500`. Hỗ trợ dark mode bằng class (tuỳ chọn, phase cuối).
- **Chữ:** Be Vietnam Pro; câu hỏi 18px mobile / 20px desktop, line-height 1.6; phương án 16–17px.
- **Kích thước chạm** ≥ 44px. Khoảng cách giữa phương án ≥ 10px.
- **Container** tối đa 720px cho màn làm bài (dễ đọc), 1200px cho trang đối chiếu/admin.
- **Trạng thái rỗng** luôn có hướng dẫn: Dashboard chưa có đề → minh hoạ + nút lớn "Tải đề cương đầu tiên" + mô tả 3 bước.
- **Trang hướng dẫn ngắn** `/huong-dan` (hoặc modal): đề cương nên có dạng "Câu 1: … A. … B. …", đáp án tô màu/highlight; ví dụ ảnh; mẹo xử lý file .doc/.pdf.
- **Loading:** skeleton cho danh sách; nút có spinner khi submit.
- **Toast** cho mọi hành động lưu/xoá/lỗi.
- **Xác nhận** trước hành động phá huỷ (xoá đề, xoá chương, thay file).
- **Accessibility:** nút phương án là `<button>` với `aria-pressed`; trạng thái đúng/sai không chỉ dựa vào màu (có icon ✓ ✗); focus ring rõ.
- **Responsive:** test ở 375px, 768px, 1280px.

---

## 14. KIỂM THỬ

### 14.1 Sinh fixture (`scripts/make-fixtures.ts`, chạy `pnpm fixtures`)
Dùng thư viện `docx` để tạo các file vào `fixtures/generated/`, mỗi file có file JSON kỳ vọng đi kèm (`*.expected.json`: số chương, số câu mỗi chương, đáp án từng câu):
1. `01-highlight-yellow.docx` — 3 chương "Chương 1/2/3", mỗi chương 10 câu, đáp án highlight vàng toàn phương án.
2. `02-color-red.docx` — đáp án chữ đỏ.
3. `03-bold.docx` — đáp án in đậm, tiêu đề câu hỏi cũng in đậm (kiểm tra baseline: stem đậm không ảnh hưởng vì chỉ xét phương án).
4. `04-underline.docx`.
5. `05-label-only.docx` — chỉ chữ "C." được tô, nội dung không tô.
6. `06-inline-options.docx` — "A. … B. …" trên 1 dòng bằng tab; "C. … D. …" dòng sau; đáp án chỉ tô 1 phần dòng.
7. `07-auto-numbering.docx` — câu hỏi và phương án dùng numbering tự động (decimal & upperLetter), đáp án tô.
8. `08-table.docx` — bảng: cột STT | Câu hỏi | A | B | C | D, ô đáp án tô nền (cellShading). (Parser cần xử lý dạng bảng: mỗi hàng là 1 câu → ở `structure.ts` thêm nhánh: nếu nhận ra bảng có header chứa A/B/C/D thì map trực tiếp theo cột.)
9. `09-answer-line.docx` — không tô màu, có dòng "Đáp án: B".
10. `10-answer-key-end.docx` — cuối mỗi chương có "Đáp án chương 1: 1-A 2-C …".
11. `11-no-chapter-restart.docx` — không có tiêu đề chương, số câu reset về 1 hai lần → 3 phần.
12. `12-no-chapter.docx` — 1 khối 40 câu.
13. `13-problems.docx` — cố tình: 1 câu không có đáp án, 1 câu 2 đáp án tô, 1 câu thiếu phương án C, nhảy số câu 12→14, 1 câu trùng.
14. `14-nfd-unicode.docx` — text tiếng Việt dạng NFD.
15. `15-soft-breaks.docx` — phương án ngăn cách bằng Shift+Enter.
16. `16-no-shuffle.docx` — có phương án "Cả A và B đều đúng", "Tất cả các đáp án trên".
17. `17-highlight-plus-color-conflict.docx` — có cả dòng "Đáp án: B" nhưng tô C → ANSWER_KEY_CONFLICT.
18. `18-question-mentions-chuong.docx` — câu hỏi có nội dung "Chương 2 của Hiến pháp quy định…" không được tách thành chương mới.

### 14.2 Unit test (Vitest, môi trường node)
- Mỗi fixture: parse → so khớp với expected (số chương, tiêu đề chương, số câu/chương, originalNumber, correctKeys, các issue code kỳ vọng).
- Test riêng: `numbering.ts` (đếm, reset level, startOverride), `styles.ts` (kế thừa basedOn), `split-inline-options.ts` (giữ định dạng theo offset, không tách nhầm "mục C. Mác"), `answer-detect.ts` (baseline, nhiều ứng viên, markingHint), `validate.ts` (từng IssueCode), `normalize.ts`, `parsePlainText` (`*` và "Đáp án:"), `shuffle.ts` (seeded, noShuffle).
- Mục tiêu: **parser coverage ≥ 90%**.
- `fixtures/real/` (gitignore): nếu thư mục có file, chạy test "smoke" chỉ in summary (không assert) — để chủ dự án tự bỏ đề cương thật vào kiểm tra.

### 14.3 E2E (Playwright, chạy local với DB test)
1. Đăng ký → đăng nhập → dashboard trống.
2. Import `01-highlight-yellow.docx` → tóm tắt đúng 30 câu/3 chương → vào đối chiếu → đổi đáp án câu 1 → hoàn tất.
3. Luyện tập chương 1 → trả lời 10 câu → kết quả → "Làm lại các câu sai".
4. Import `13-problems.docx` → hoàn tất bị chặn → bỏ qua câu lỗi → hoàn tất được.
5. Admin: khoá user → user đó bị đăng xuất/không đăng nhập được.

---

## 15. LỘ TRÌNH THỰC HIỆN (PHASES)

### Phase 0 — Khởi tạo dự án
- [x] `pnpm create next-app@latest` (TypeScript, App Router, Tailwind, ESLint, `src/`, alias `@/*`).
- [x] Cài Prettier, cấu hình script: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:e2e`, `fixtures`, `db:generate`, `db:migrate`, `db:studio`, `admin:promote`.
- [x] Khởi tạo shadcn/ui; thêm component: button, card, input, label, textarea, dialog, alert-dialog, dropdown-menu, select, checkbox, tabs, badge, progress, sheet, tooltip, sonner, skeleton, table, separator, scroll-area, popover, command.
- [x] Font Be Vietnam Pro, `lang="vi"` trên `<html>`, metadata tiếng Việt.
- [x] Layout gốc + trang landing đơn giản.
- [x] `.env.example` (mục 16.2), `.gitignore` thêm `fixtures/real/`, `.env*.local`.
- [x] Cấu hình Vitest (`environment: 'node'`).
- **Hoàn thành khi:** `pnpm dev` chạy, `pnpm build` thành công, trang chủ hiển thị tiếng Việt đúng font.

### Phase 1 — Database & Đăng nhập
- [x] Cài drizzle-orm, drizzle-kit, @neondatabase/serverless, better-auth, zod.
- [x] `src/lib/db/index.ts` (Pool neon-serverless + drizzle). `drizzle.config.ts`.
- [x] Cấu hình Better Auth + plugin admin; sinh schema auth bằng CLI; gộp với `schema.ts` nghiệp vụ (mục 5). Migration đầu tiên.
- [x] Route `/api/auth/[...all]`, `auth-client.ts`.
- [x] Trang `/login`, `/register` (form + validate client + lỗi tiếng Việt), nút đăng xuất ở header.
- [x] `session.ts` (`requireUser`, `requireAdmin`), proxy/middleware chặn route.
- [x] Hook gán admin theo `ADMIN_EMAILS`; script `promote-admin.ts`.
- [x] `app_settings` + hàm `getSetting(key, default)`; chặn đăng ký nếu `registration_open=false`.
- [x] Layout `(app)` với header: logo, "Bộ đề của tôi", "Tải đề mới", menu tài khoản (Cài đặt, Quản trị nếu admin, Đăng xuất).
- [x] Dashboard trống có empty state.
- **Hoàn thành khi:** đăng ký/đăng nhập/đăng xuất chạy; vào `/dashboard` khi chưa đăng nhập bị chuyển về `/login`; tài khoản trong `ADMIN_EMAILS` có role admin; user thường vào `/admin` thấy 404.

### Phase 2 — Parser (không UI)
- [x] `types.ts`, `patterns.ts`, `normalize.ts`.
- [x] `docx/unzip.ts`, `docx/xml.ts`, `docx/styles.ts`, `docx/numbering.ts`, `docx/extract-lines.ts`.
- [x] `split-inline-options.ts`, `structure.ts` (gồm nhánh bảng dạng cột A/B/C/D), `answer-key.ts`, `answer-detect.ts`, `validate.ts`, `index.ts` (`parseDocx`, `parsePlainText`, `reparse`, `revalidate`).
- [x] `scripts/make-fixtures.ts` + 18 fixture + expected JSON.
- [x] Unit test đầy đủ (14.2). Coverage parser ≥ 90%.
- [x] Script dev `pnpm parse <file.docx>` in tóm tắt + bảng đáp án ra terminal (giúp debug file thật).
- **Hoàn thành khi:** tất cả test xanh; `pnpm parse fixtures/generated/13-problems.docx` in đúng các issue kỳ vọng; parse file 1000 câu < 3 giây trên máy dev.

### Phase 3 — Import wizard
- [x] Worker `parser.worker.ts` + comlink + progress callback.
- [x] `/import`: FileDropzone (nhiều file, sắp xếp, chọn chế độ chương), tab "Dán văn bản", tên bộ đề, môn học.
- [x] Bước đang đọc (progress) + xử lý lỗi (`.doc`, `.pdf`, file hỏng, timeout).
- [x] Bước tóm tắt (ParseSummary card, bảng chương, chọn tay cách đánh dấu → reparse).
- [x] Server action `createDraftDeck` (+ `appendDraftBatch` khi > 300 câu: tạo deck với lô đầu, gửi các lô sau tuần tự, hiện tiến độ "Đang lưu 300/1200").
- [x] Kiểm tra giới hạn (`max_decks_per_user`, `max_questions_per_deck`).
- [x] Ghi `import_logs`.
- [x] Dashboard hiển thị danh sách bộ đề (thẻ: tên, môn, số câu, trạng thái "Cần kiểm tra"/"Sẵn sàng", tiến độ).
- **Hoàn thành khi:** import fixture 01 → thấy tóm tắt đúng → lưu → chuyển tới `/decks/{id}/review` (trang có thể còn placeholder) và DB có đúng dữ liệu.

### Phase 4 — Màn hình đối chiếu / sửa
- [x] Load deck draft (server component) → truyền vào client store zustand.
- [x] ChapterSidebar (desktop) / ChapterPicker (mobile) với số câu, khoảng số, badge lỗi, tick đã kiểm tra.
- [x] IssueFilter + tìm kiếm + nhảy tới số câu.
- [x] QuestionCard: chọn đáp án 1 chạm, toast hoàn tác, badge độ tin cậy, lý do nhận diện, danh sách issue, "Xem đoạn gốc" (SourcePreview render định dạng), chế độ sửa.
- [x] Menu thao tác câu (chuyển chương, tách, gộp, thêm/xoá phương án, bỏ qua, xoá, đổi số gốc).
- [x] Thao tác chương (đổi tên, gộp, tách tại câu, thêm, sắp xếp kéo thả — dùng `@dnd-kit`, xoá).
- [x] Chuyển hàng loạt theo khoảng số câu / chọn nhiều.
- [x] Chế độ "Bảng đáp án rút gọn" và "Danh sách gọn". Trang `/decks/[id]/answer-sheet` in được (CSS print).
- [x] Undo stack 20 bước.
- [x] Autosave patch (debounce) + chỉ báo trạng thái lưu; `saveReviewPatch` revalidate phía server.
- [x] "Hoàn tất kiểm tra" + dialog xử lý lỗi còn lại + `finalizeDeck`.
- [x] Virtualize danh sách khi > 200 câu (`@tanstack/react-virtual`) để mượt.
- **Hoàn thành khi:** với fixture 13: thấy đủ lỗi, sửa từng lỗi bằng UI, reload trang thấy thay đổi còn nguyên, hoàn tất được; với fixture 11: tách/đổi tên chương đúng; thao tác mượt trên mobile 375px.

### Phase 5 — Học & Thi
- [x] Trang bộ đề `/decks/[id]` (chương, tiến độ, các nút chế độ, "Tiếp tục phiên dở").
- [x] Dialog thiết lập phiên + `startSession` (seeded shuffle, noShuffle).
- [x] Màn làm bài: chế độ Luyện tập & Thi thử, phím tắt, bảng điều hướng, đồng hồ, ★, thoát.
- [x] `submitAnswer` (hàng đợi + retry, localStorage khi offline), `finishSession`.
- [x] Trang kết quả + "Làm lại câu sai".
- [x] Chế độ Ôn câu sai, Câu đánh dấu ★.
- **Hoàn thành khi:** làm trọn 1 phiên luyện tập và 1 phiên thi thử ở mobile & desktop; refresh giữa phiên không mất tiến độ; thứ tự phương án đã trộn giữ nguyên khi refresh; chấm điểm đúng (có test unit cho logic chấm với optionOrders).

### Phase 6 — Thống kê & báo lỗi
- [x] Tiến độ theo chương (đã làm/đúng) trên trang bộ đề và dashboard.
- [x] Báo lỗi: chủ đề → sửa nhanh tại chỗ; (đề public) → tạo report.
- [x] Trang `/settings`: đổi tên hiển thị, đổi mật khẩu.
- **Hoàn thành khi:** số liệu tiến độ khớp với số phiên đã làm; sửa nhanh đáp án từ màn làm bài cập nhật đúng.

### Phase 7 — Admin
- [x] Layout admin + guard.
- [x] Tổng quan (số liệu + biểu đồ 14 ngày).
- [x] Người dùng (tìm kiếm, phân trang, đổi role, khoá/mở, reset mật khẩu, xoá) — có bảo vệ "admin cuối cùng".
- [x] Bộ đề (danh sách, xem read-only, xem parseSummary, xoá).
- [x] Báo lỗi (danh sách, xử lý).
- [x] Nhật ký import (lọc thất bại/nhiều lỗi).
- [x] Cài đặt hệ thống.
- **Hoàn thành khi:** mọi hành động admin chạy và bị chặn với user thường (test bằng gọi server action trực tiếp khi không phải admin → lỗi).

### Phase 8 — Hoàn thiện & Deploy
- [x] Trang hướng dẫn `/huong-dan` + link ở import & empty state.
- [x] Rà soát mobile 375px toàn bộ trang; a11y cơ bản; focus states.
- [x] Trang lỗi `not-found.tsx`, `error.tsx` tiếng Việt.
- [x] SEO cơ bản (title, description, favicon, OG).
- [x] Playwright e2e 5 luồng (14.3).
- [x] Deploy Vercel (mục 16). Smoke test trên production.
- **Hoàn thành khi:** URL production hoạt động đầy đủ luồng: đăng ký → import → đối chiếu → học → admin.

### Phase 9 (tuỳ chọn) — Mở rộng
- [ ] Thư viện đề công khai: chủ đề bật "Chia sẻ công khai" → admin duyệt → người khác tìm theo môn, **"Thêm vào bộ đề của tôi"** (nhân bản), báo lỗi đến chủ đề + admin.
- [ ] Chuyển mã TCVN3/VNI → Unicode tự động (bảng map ký tự).
- [ ] Import PDF thử nghiệm bằng `pdfjs-dist` (nhận màu chữ qua operator list; highlight là annotation `Highlight` — đọc `getAnnotations()` và so vị trí với text). Gắn nhãn "Thử nghiệm".
- [ ] Quên mật khẩu qua email (Resend).
- [ ] Spaced repetition cho chế độ ôn.
- [ ] Dark mode, PWA.

---

## 16. TRIỂN KHAI VERCEL

### 16.1 Các bước
1. Đẩy code lên GitHub.
2. Vercel → **Add New Project** → import repo (Framework tự nhận Next.js).
3. Tab **Storage** của project → thêm **Neon (Postgres)** từ Marketplace → Vercel tự thêm `DATABASE_URL` (và các biến liên quan) vào env.
4. Thêm env còn lại (16.2) cho Production + Preview.
5. Migration: thêm script `"vercel-build": "pnpm db:migrate && next build"` để mỗi lần deploy tự chạy migration (drizzle-kit migrate là idempotent). Nếu muốn an toàn hơn, chạy `pnpm db:migrate` thủ công từ máy với `DATABASE_URL` production trước khi deploy.
6. Deploy. Đăng ký tài khoản bằng email trong `ADMIN_EMAILS` → tự thành admin.
7. Nếu dùng Google login: tạo OAuth Client ở Google Cloud Console, redirect URI `https://<domain>/api/auth/callback/google`.

### 16.2 Biến môi trường (`.env.example`)
```
DATABASE_URL=postgres://...
BETTER_AUTH_SECRET=          # chuỗi ngẫu nhiên ≥ 32 ký tự (openssl rand -base64 32)
BETTER_AUTH_URL=http://localhost:3000   # production: https://<domain>
NEXT_PUBLIC_APP_URL=http://localhost:3000
ADMIN_EMAILS=you@example.com
GOOGLE_CLIENT_ID=            # tuỳ chọn
GOOGLE_CLIENT_SECRET=        # tuỳ chọn
```

### 16.3 Lưu ý Vercel
- Body request của Function tối đa ~4.5MB → đã xử lý bằng parse phía client + gửi theo lô.
- Server action nặng (insert 3000 câu) → insert theo lô 200 dòng trong transaction; đặt `export const maxDuration = 60` cho route/page liên quan nếu cần.
- Region Function nên đặt gần region Neon (ví dụ cùng Singapore `sin1` / `aws-ap-southeast-1`) cho người dùng Việt Nam.

---

## 17. BẢO MẬT & GIỚI HẠN
- Mọi server action: zod validate, kiểm tra session, kiểm tra quyền sở hữu deck/question/session.
- Không bao giờ render HTML từ file; `SourcePreview` dựng từ segments (text + style object) → React tự escape.
- Giới hạn độ dài: stem ≤ 5000 ký tự, mỗi phương án ≤ 2000, ≤ 8 phương án/câu, ≤ `max_questions_per_deck`.
- Chấm điểm luôn ở server.
- Không lưu file gốc; `import_logs` không lưu nội dung câu hỏi.
- Khoá user (banned) → mọi request bị chặn ở `requireUser()`.

---

## 18. RỦI RO & CÁCH XỬ LÝ

| Rủi ro | Xử lý |
|---|---|
| File tô màu không nhất quán (vài câu tô vàng, vài câu tô xanh) | Baseline xét từng feature riêng; nhiều feature đều phân biệt → vẫn nhận; summary ghi "mixed" |
| Người làm đề in đậm cả từ khoá trong phương án sai | Ngưỡng tỉ lệ ≥ 0.5 + so sánh trong câu + trọng số bold thấp |
| Đề dùng numbering tự động phức tạp | numbering.ts + fixture 07; nếu sai, issue NUMBER_GAP sẽ lộ ra để user thấy |
| Câu hỏi dính nhau (thiếu "Câu x") | DUPLICATE_OPTION_LETTER, LONG_OPTION_SUSPECT + công cụ "Tách thành 2 câu" |
| Chữ "Chương" trong nội dung câu hỏi | Chỉ nhận heading khi dòng ngắn/heading style và không ở giữa stem; fixture 18 |
| Font cũ TCVN3 | Cảnh báo + hướng dẫn Unikey; phase 9 chuyển mã tự động |
| File .doc / .pdf | Hướng dẫn chuyển .docx; PDF ở phase 9 |
| Trộn phương án làm hỏng "Cả A và B" | NO_SHUFFLE regex + user có thể bật/tắt `noShuffle` từng câu trong màn sửa |

---

## 19. PROMPT MẪU ĐỂ GIAO CHO CLAUDE CODE

Phiên đầu:
> Đọc toàn bộ `PLAN-on-trac-nghiem.md`. Thực hiện **Phase 0** và **Phase 1**. Làm đúng checklist, chạy `pnpm lint && pnpm typecheck && pnpm test && pnpm build` sau mỗi phase, commit, tick checkbox trong file plan. Nếu API thư viện khác plan, theo docs chính thức và ghi lại vào "Ghi chú phát sinh".

Các phiên sau:
> Tiếp tục `PLAN-on-trac-nghiem.md` từ **Phase N**. Đọc lại mục liên quan (vd Phase 2 → đọc kỹ mục 6 và 14) trước khi code.

Khi có file đề cương thật:
> Mình đã bỏ file vào `fixtures/real/`. Chạy `pnpm parse` cho từng file, liệt kê các câu bị lỗi/nhận sai và sửa parser cho đúng (thêm fixture tổng hợp tái hiện lỗi đó + test), không làm hỏng test cũ.

---

## Ghi chú phát sinh
_(Claude Code ghi các quyết định/thay đổi so với plan vào đây)_

### Phase 0
- Next.js 16.4.3 (Turbopack, Tailwind v4). Template mặc định bật `cacheComponents` + `partialPrefetching` → **tắt** vì app này gần như toàn trang động theo user; giữ cấu hình đơn giản.
- shadcn/ui CLI mới mặc định style `base-nova` (Base UI) và sinh `import { cn } from "cn"` (gói npm bên thứ ba). Đã chuyển sang style `radix-nova` (Radix), tự viết `src/lib/utils.ts` (clsx + tailwind-merge) và đổi mọi import sang `@/lib/utils`; gỡ gói `cn`.
- Máy dev không có Postgres/Docker và chưa có Neon. Sẽ dùng **PGlite** (Postgres chạy trong tiến trình, lưu ở `.data/pglite`) làm DB khi `DATABASE_URL` trống; có `DATABASE_URL` thì dùng Neon như plan. Chi tiết ở Phase 1.

### Phase 1
- **DB dev fallback:** `src/lib/db/index.ts` dùng Neon `Pool` (`drizzle-orm/neon-serverless`) khi có `DATABASE_URL`; không có thì dùng **PGlite** (`.data/pglite`, tự chạy migration qua `src/instrumentation.ts`). `db` là Proxy lazy → `next build` không mở kết nối. Migration chạy bằng `pnpm db:migrate` (`scripts/migrate.ts`, dùng migrator của drizzle-orm theo driver) thay vì `drizzle-kit migrate`, để chạy được cả PGlite lẫn Neon; `vercel-build` vẫn gọi `pnpm db:migrate`.
- PGlite chỉ cho **một tiến trình** mở thư mục dữ liệu → khi `pnpm dev` đang chạy thì không chạy `pnpm admin:promote`/`db:migrate` cùng lúc (dừng dev server trước). Với DB thật (Neon) không có giới hạn này.
- **Better Auth 1.7.15:** schema auth sinh bằng `pnpm dlx auth@latest generate --config scripts/auth-cli.config.ts --output src/lib/db/auth-schema.ts` (CLI mới tên `auth`, không còn `@better-auth/cli`). Instance `betterAuth` tạo lazy (`getAuth()`), route `/api/auth/[...all]` bọc `toNextJsHandler(getAuth())`.
- **Next 16:** `proxy.ts` (đổi tên từ middleware) chỉ kiểm tra cookie bằng `getSessionCookie`; kiểm tra thật ở `requireUser()` / `requireAdmin()`.
- Chặn đăng ký khi `registration_open=false` làm bằng `hooks.before` của Better Auth cho `/sign-up/email` (email trong `ADMIN_EMAILS` vẫn đăng ký được). Gán `role='admin'` theo `ADMIN_EMAILS` trong `databaseHooks.user.create.before`.
- Rate limit dùng bộ có sẵn của Better Auth (bật ở production, lưu memory) + rule riêng cho sign-in (10/phút) và sign-up (5/phút).
- Thêm 3 `IssueCode` ngoài plan (`COUNT_MISMATCH`, `AUTO_CHAPTER`, `MULTI_ANSWER_PICKED`) để gắn cảnh báo cấp chương/cấp câu có mã riêng.

### Phase 2
- Parser nằm ở `src/lib/parser/` (thuần TS). `reparse(lines, opts)` chạy structure → answer-detect → validate; `readDocxLines()` là bước đọc docx tốn kém (cache `Line[]` để đổi `markingHint` không phải đọc lại file). Thêm `mergeResults()` để gộp nhiều file (chế độ `perFile`/`auto`).
- `ParseResult` có thêm `orphans` (tối đa 200 đoạn không thuộc câu nào, để màn hình tóm tắt/đối chiếu hiển thị); `ParseSummary` có thêm `orphanLines`, `markingStats`, `MarkingMethod.label` (nhãn tiếng Việt sẵn để hiển thị).
- Thêm 3 `IssueCode`: `COUNT_MISMATCH`, `AUTO_CHAPTER` (cấp chương), `MULTI_ANSWER_PICKED` (cảnh báo khi chọn phương án có điểm cao gấp ≥2 lần). `MANUAL_REASON` ('Bạn đã chọn thủ công') đặt ở `detectionReason` khi người dùng tự chọn đáp án → `revalidate` bỏ các issue nhận diện (MULTIPLE_ANSWERS, ANSWER_KEY_CONFLICT, MULTI_ANSWER_PICKED) của câu đó.
- **Khác plan (có chủ đích):** đoạn văn đứng sau một dòng trống ở cuối câu hỏi **không** bị nối vào phương án cuối mà được báo là "đoạn không thuộc câu hỏi nào" (minh bạch hơn việc nuốt âm thầm). Dòng `Đáp án: …` có ngưỡng chặt hơn (`Đa …` bắt buộc có dấu `:`/`-`/`=`) để không nhận nhầm câu "Đa dạng sinh học". Chương dạng chữ số La Mã bắt buộc viết hoa ("Bài viết" không bị coi là "Bài VI"). Dòng kết thúc bằng "?" không bị coi là tiêu đề chương trừ khi dùng style Heading.
- Ngưỡng baseline: `rate ≤ 0.45` như plan, nhưng nới lên 0.55 khi trung bình < 3 phương án/câu (câu Đúng/Sai chỉ có 2 phương án).
- `tsconfig` target nâng lên ES2022 (cần cờ regex `s`/`u`/lookbehind-free). Vitest config đổi thành `vitest.config.mts`.
- Fixture: `pnpm fixtures` sinh 18 file vào `fixtures/generated/` (đã commit) kèm `*.expected.json`; `fixtures.test.ts` kiểm tra số chương, số câu, số gốc, đáp án, phương pháp đánh dấu, đúng các issue kỳ vọng. Coverage parser: ~97% dòng / 88% nhánh (`pnpm test:coverage`). Parse 1000 câu < 3 giây (test hiệu năng).
- `pnpm parse <file.docx> [--hint=…] [--chapters=…] [--questions] [--json]` in tóm tắt, bảng đáp án rút gọn và danh sách issue.

### Phase 3
- **Chia lô khi lưu:** `src/lib/import/batches.ts` chia theo ≤300 câu **và** ≤~3MB JSON mỗi lô. `createDraftDeck` nhận lô đầu (+ danh sách chương), `appendDraftBatch` nối lô sau (chương được nhận diện theo `chapterIndex`, thứ tự câu nối tiếp). Lô cuối gửi `final: true` → server chạy lại `revalidate` cho cả bộ đề (`recomputeDeckIssues`) để lưu `issues` chính xác (không tin client). Nếu một lô lỗi → client gọi `abortDraftDeck` (xoá bộ đề dở, ghi `import_logs.success=false`).
- Logic nghiệp vụ nằm ở `src/lib/services/deck-service.ts` (test tích hợp bằng PGlite in-memory: `PGLITE_DIR=memory://`), `src/actions/deck.ts` chỉ là lớp mỏng `runAction()` + `getActionUser()` (trả `{ok,error}` thay vì redirect). `ActionError` ở `src/lib/action-error.ts` (không phụ thuộc session để test được).
- Next.js mặc định giới hạn body Server Action 1MB → đặt `experimental.serverActions.bodySizeLimit: '4mb'` (Vercel giới hạn ~4.5MB).
- Bảng `chapters` thêm cột `detected_from` (migration 0001) để nhớ chương tự chia theo "số câu reset"; `COUNT_MISMATCH`/`AUTO_CHAPTER` được suy ra lúc đọc thay vì lưu.
- Worker: `src/lib/workers/parser.worker.ts` (comlink) cache `Line[]` của lần import gần nhất nên đổi cách đánh dấu → `reparse` tức thì; lỗi trả về dạng `{ok:false, code, message}` (không ném qua comlink). `ParserClient` có timeout 60s và tự dựng lại worker.
- Chế độ chia chương khi nhiều file: "Mỗi file là một chương" (mặc định) hoặc "Tự nhận diện"; thêm `mergeResults(..., 'none')` gộp tất cả vào một chương.
- E2E: Playwright dùng **Microsoft Edge/Chrome có sẵn trên máy** (`channel: 'msedge'`, đổi bằng `E2E_BROWSER=chrome`) nên không phải tải trình duyệt. `E2E_DEV=1 pnpm test:e2e` chạy với `next dev`; mặc định build + start. DB e2e là PGlite riêng (`.data/pglite-e2e`, reset bởi `e2e/reset-db.mjs` trước khi server chạy). `AUTH_RATE_LIMIT=off` tắt rate limit của Better Auth trong e2e.
- Mỗi lần `shadcn add` lại thêm gói npm `cn` và import `from "cn"`: sau khi add chạy `sed -i 's#from "cn"#from "@/lib/utils"#' src/components/ui/*.tsx` và `pnpm remove cn`.

### Phase 4
- **Mô hình dữ liệu thuần** ở `src/lib/review/model.ts` (reducers bất biến: đổi đáp án, sửa, tách/gộp câu, chuyển chương, thao tác chương, `validateReview`, `diffPatch`) + 25 test. Store zustand (`components/review/review-store.tsx`) giữ `data` (hiện tại), `saved` (bản đã đồng bộ server) và `undoStack` (20 snapshot). **Autosave không theo dõi "dirty set"**: mỗi lần lưu tính `diffPatch(saved, data)` → chỉ gửi field thay đổi (câu mới gửi đủ + `source`); Hoàn tác = khôi phục snapshot, diff tự suy ra thay đổi cần gửi. `saveReviewPatch` ở server chạy trong transaction rồi `recomputeDeckIssues` (không tin issues của client). Patch chỉ đổi thứ tự/chương dùng 1 câu `UPDATE … FROM (VALUES …)`.
- Câu mới/chương mới do client sinh UUID (`crypto.randomUUID()`), server nhận làm id.
- "Tách thành 2 câu": chọn phương án mà câu 2 bắt đầu + nhập nội dung câu 2 (có thể để trống rồi sửa). "Thêm/Xoá phương án" nằm trong menu ⋮ và form sửa; sau khi sửa, **nhãn A/B/C… được gán lại theo vị trí** (sửa luôn lỗi trùng/thiếu chữ) và đáp án đi theo phương án.
- Lọc/tìm kiếm áp dụng trên **tất cả chương** (hiện kèm tên chương); không lọc thì chỉ hiện chương đang chọn. Danh sách > 150 câu dùng `@tanstack/react-virtual` (`useWindowVirtualizer`); đã test e2e với 700 câu (3 lô).
- `questionCount` của deck = số câu **chưa bị bỏ qua** (cập nhật mỗi lần lưu patch / finalize). `finalizeDeck` chặn nếu còn câu lỗi, trừ khi `excludeErrored` (đặt `excluded=true` cho các câu lỗi).
- Trang `/decks/[id]/answer-sheet` (in được, ẩn header khi in) và trang `/decks/[id]` tối thiểu đã có; trang bộ đề đầy đủ làm ở Phase 5.
- Mobile: thanh trên của màn đối chiếu chỉ `sticky` từ màn hình `sm` trở lên để không chiếm chỗ trên điện thoại.

### Phase 5
- **Chấm điểm theo key GỐC:** `session_answers.chosen_key` lưu key gốc (A/B/C/D trước khi trộn); thứ tự phương án hiển thị lưu trong `study_sessions.option_orders` (danh sách key gốc theo thứ tự hiển thị) → refresh không đổi, nhãn A/B/C/D hiển thị theo **vị trí** (`LABELS[i]`). Câu `noShuffle` không bao giờ trộn. `shuffle.ts` dùng RNG có seed (mulberry32) — có test; logic chấm ở `lib/study/grading.ts` + `study-service.ts` (test tích hợp bằng PGlite).
- **Câu có nhiều đáp án đúng** (người dùng gán 2 key): chọn **một** trong các key đúng là đúng (đơn giản hơn cho sinh viên; UI làm bài vẫn là chọn 1 phương án).
- **Luyện tập** (và Ôn câu sai / Câu ★) gửi sẵn `correctKeys` cho client để hiện kết quả tức thì (không chờ mạng) — server vẫn chấm và cập nhật thống kê, **câu trả lời đầu tiên mới được tính** (gửi lại không cộng thêm). **Thi thử không gửi đáp án xuống client**; chấm ở `finishSession` (câu chưa làm tính sai nhưng không ghi vào thống kê "câu sai").
- **Hàng đợi câu trả lời** (`lib/study/answer-queue.ts`, có test): lưu localStorage theo phiên, chỉ giữ đáp án mới nhất mỗi câu, tự gửi lại khi lỗi mạng / khi có mạng trở lại; `finish` phải xả hết hàng đợi trước khi nộp.
- Đồng hồ thi tính từ `startedAt` của server (refresh không reset); hết giờ tự nộp.
- Phím tắt dùng `useEffectEvent` (React 19.2+). Lint của eslint-config-next (react-hooks compiler rules) không chấp nhận `useCallback` có dependency suy ra khác → dùng hàm thường.
- Trang bộ đề: nút Luyện tập / Thi thử / Ôn câu sai (số câu, disabled nếu 0) / Câu ★, thẻ chương có tiến độ, banner "Tiếp tục phiên dở (7/20)", Sửa đề / Bảng đáp án / Đổi tên / Xoá. Bộ đề `draft` chỉ hiện nhắc "tiếp tục đối chiếu". "Thay bằng file mới" (8.4) sẽ làm ở Phase 8.
- Kết quả có so sánh với lần làm trước cùng kiểu (`previousPercent`), thống kê theo chương, danh sách câu sai mở rộng được, "Làm lại các câu sai" (`fromSessionId`).

### Phase 6
- **Sửa nhanh đáp án (chủ đề)** từ màn làm bài (⚑) và màn kết quả ("Sửa đáp án đúng"): `quickFixAnswer` đặt `correctKeys`, đánh dấu thủ công và chạy `regradeQuestion` — **chấm lại** mọi câu trả lời của người dùng cho câu đó (phiên luyện tập + phiên thi đã nộp; phiên thi chưa nộp sẽ được chấm theo đáp án mới khi nộp), tính lại `correct_count` của các phiên bị ảnh hưởng và dựng lại `user_question_stats` (timesAnswered/timesCorrect/lastResult) từ `session_answers` → số liệu tiến độ luôn khớp với các phiên đã làm.
- **Báo lỗi (đề public)**: `createReport` chỉ nhận cho bộ đề `visibility='public'` của người khác (hiện chưa có UI đặt public → phase 9); chủ đề gọi sẽ bị từ chối và được hướng dẫn sửa trực tiếp. Chủ đề xem/xử lý ở `/reports` (menu tài khoản → "Báo lỗi nhận được"); admin xử lý ở Phase 7.
- Trang `/settings`: đổi tên hiển thị (`authClient.updateUser`) và đổi mật khẩu (`authClient.changePassword`, `revokeOtherSessions: true`), lỗi tiếng Việt.
- Tiến độ theo chương hiển thị ở trang bộ đề (thẻ chương) và tiến độ tổng ở dashboard (thẻ bộ đề).

### Phase 7
- Quản trị thao tác user bằng **DB trực tiếp** (cùng hiệu quả với API plugin admin nhưng test được không cần session): đổi role, khoá (đặt `banned` + **xoá mọi session** của user), mở khoá, đặt lại mật khẩu (băm bằng `hashPassword` của `better-auth/crypto`, tạo mật khẩu tạm 12 ký tự hiển thị **một lần**, thu hồi session), xoá tài khoản (phải gõ lại email, cascade toàn bộ dữ liệu). Bảo vệ: không tự khoá/xoá mình, **không hạ quyền / khoá / xoá admin cuối cùng**.
- Mọi server action admin (`src/actions/admin.ts`) bắt đầu bằng `getActionAdmin()` → user thường nhận `{ok:false, error:'Bạn không có quyền…'}`, chưa đăng nhập nhận lỗi phiên; có test gọi trực tiếp từng action (`src/actions/admin.test.ts`) và e2e (khoá user → bị đăng xuất / không đăng nhập được). Mỗi thao tác ghi một dòng JSON `event:'admin'` ra log server.
- Biểu đồ phiên học 14 ngày: cột bằng CSS (không dùng recharts cho nhẹ) + bảng số liệu dự phòng (`<details>`), có `role="img"` + aria-label.
- "Nhiều lỗi (>10% câu)" trong nhật ký import tính từ `stats.issueCounts` đã lưu (NO_ANSWER, MULTIPLE_ANSWERS, TOO_FEW_OPTIONS, DUPLICATE_OPTION_LETTER, EMPTY_STEM, ANSWER_KEY_CONFLICT).
- Admin sửa đáp án câu của người khác (`quickFixAnswer(..., {asAdmin:true})`) → chấm lại các câu trả lời của **mọi** người đã làm câu đó. `regradeQuestion` giờ không còn nhận `userId`.
- Subquery tương quan trong `sql` template của drizzle phải viết cột có tiền tố bảng (drizzle bỏ tiền tố khi select một bảng) — đã gặp lỗi `owner_id = id` và sửa.

### Phase 8
- **Deploy Vercel chưa thực hiện được từ máy dev** (cần tài khoản Vercel/GitHub/Neon của chủ dự án). Đã chuẩn bị đủ: `vercel.json` (region `sin1`, build `pnpm vercel-build` = migrate + build), `README.md` có các bước 16.1, `.env.example`, `export const maxDuration = 60` cho `/import` và `/decks/[id]/review`. **Smoke test "production" làm cục bộ:** `pnpm test:e2e` mặc định chạy `next build && next start` rồi chạy toàn bộ 41 test Playwright → đều xanh. Việc còn lại cho chủ dự án: làm theo README (đẩy GitHub → import Vercel → thêm Neon → đặt env → deploy → đăng ký bằng email trong `ADMIN_EMAILS`).
- Thêm: `/huong-dan` (có ví dụ đề cương với đáp án tô vàng, danh sách kiểu đánh dấu hỗ trợ, mẹo .doc/.pdf/font cũ), `not-found.tsx` / `error.tsx` / `global-error.tsx` tiếng Việt, `robots.ts`, `sitemap.ts`, favicon `icon.svg`, skeleton loading cho dashboard.
- **`loading.tsx` chỉ đặt ở `/dashboard`**: nếu đặt ở cả nhóm `(app)`, Next bắt đầu stream trước khi `notFound()` chạy nên trang 404 trả mã HTTP 200 (nội dung vẫn là trang 404, nhưng test và SEO muốn 404 thật).
- **Thay bằng file mới** (mục 8.4 / `replaceDeckContent`): `/import?replace=<deckId>` chạy wizard như thường (tạo bộ đề nháp tạm, được phép vượt giới hạn số bộ đề 1 đơn vị), rồi `replaceDeckContent` chuyển chương/câu mới sang bộ đề cũ, **giữ thống kê + ★ của các câu có nội dung (stem đã chuẩn hoá) không đổi**, xoá các phiên học cũ và đưa bộ đề về `draft` để đối chiếu lại. Có test dịch vụ + e2e.
- **A11y/mobile tự động hoá:** e2e kiểm tra không tràn ngang ở 375/768/1280px trên mọi trang (kể cả admin) và chạy axe-core (WCAG A/AA, chỉ chặn mức serious/critical) trên các màn hình chính. Đã sửa: nhãn cho input file, link trong đoạn văn phải gạch chân, tăng tương phản (`text-slate-500→600`, nút xanh lá `700`, hover nút primary dùng `blue-700`), bỏ `richColors` của toast.
- Không làm dark mode (mục tuỳ chọn trong 13) — để Phase 9.

### Phase 9 — Import PDF (thử nghiệm) ✅
- **Đã làm** (các mục khác của Phase 9 chưa làm): `src/lib/parser/pdf/` — `extract.ts` đọc PDF bằng `pdfjs-dist` (bản `legacy`, chạy được trong Node và trong Web Worker; "worker" của pdf.js chạy cùng luồng qua `globalThis.pdfjsWorker`), `geometry.ts` là phần thuần (ma trận, gom ký tự thành dòng, bỏ số trang/tiêu đề lặp, phát hiện dòng trống). Kết quả là `Line[]` giống bộ đọc docx nên dùng chung toàn bộ pipeline (`reparse`, validate, đối chiếu…).
- **Cách suy ra định dạng:** không có API màu của pdf.js nên tự duyệt *operator list*: theo dõi ma trận văn bản / CTM / màu tô (`setFillRGBColor`) để biết vị trí và màu từng ký tự; hình chữ nhật tô màu (Word xuất highlight thành `re f`) → **nền tô** (`shading`, theo vị trí từng ký tự nên tô một phần dòng vẫn đúng); đường kẻ mỏng ngay dưới baseline → **gạch chân**; tên font chứa Bold/Italic → **đậm / nghiêng**; chú thích `Highlight` (do trình đọc PDF thêm) → nền tô. Khoảng cách lớn giữa hai cụm chữ (> 2× cỡ chữ) → `\t` để tách "A. … B. …" cùng dòng. Dòng cách nhau > 1.8× khoảng cách trung vị → `blankBefore`; dòng chữ lớn hơn ≥ 1.2× → gợi ý tiêu đề (`outlineLevel`).
- **Giới hạn đã biết (đều được báo trong giao diện):** PDF scan/ảnh (gần như không có chữ) → lỗi tiếng Việt hướng dẫn; PDF đặt mật khẩu → lỗi; bố cục 2 cột, bảng, font không có ToUnicode có thể đọc sai thứ tự/ký tự; nhãn "Thử nghiệm" ở danh sách file và cảnh báo `PDF_WARNING` ở màn tóm tắt. Khuyến nghị dùng .docx nếu còn file gốc.
- **Kiểm thử:** `scripts/make-pdf-fixtures.ts` (pdf-lib + font Arial hệ thống) sinh 8 PDF mẫu vào `fixtures/generated-pdf/` (đã commit): nhiều trang có số trang + tiêu đề lặp, chữ đỏ + đậm, gạch chân, dòng "Đáp án:", hai phương án một dòng, câu bị xuống dòng, chú thích Highlight, bản scan. `pdf.test.ts` kiểm tra như test docx; `e2e/pdf.spec.ts` chạy trong trình duyệt thật (cả bản production) — xác nhận pdf.js đóng gói được trong Web Worker của Next/Turbopack.
- Nội dung chung của fixture tách ra `scripts/fixture-content.ts` (dùng cho cả docx lẫn pdf).
- Các mục Phase 9 còn lại (thư viện đề công khai, chuyển mã TCVN3 → Unicode, quên mật khẩu qua email, spaced repetition, dark mode, PWA) **chưa làm**.
