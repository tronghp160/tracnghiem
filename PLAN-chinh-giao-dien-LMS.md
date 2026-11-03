# PLAN CHỈNH GIAO DIỆN PHẦN HỌC / THI SANG KIỂU "TRANG THI TRỰC TUYẾN CỦA TRƯỜNG" (LMS)

> Dự án **ÔnNhanh** đã được xây dựng xong theo `PLAN-on-trac-nghiem.md` (Next.js App Router + TypeScript + Tailwind/shadcn + Drizzle/Neon + Better Auth, deploy Vercel).
> Tài liệu này chỉ mô tả **một đợt chỉnh sửa**: đổi giao diện & cách làm bài của phần **Luyện tập / Thi thử / Kết quả** sang kiểu trang thi trực tuyến của các trường đại học (hệ thống LMS dựng trên Moodle), theo mockup **"Ý tưởng A · Kiểu LMS của trường"** người dùng đã chọn.
>
> Người thực thi: **agent của Google Antigravity, model Gemini 3.8 Flash, mức High**. Đọc hết mục 0–2 trước khi đụng vào code.

---

## 0. HƯỚNG DẪN CHO AGENT (BẮT BUỘC)

### 0.1 Cách làm việc trong Antigravity
1. Đặt file này ở thư mục gốc repo với tên `PLAN-chinh-giao-dien-LMS.md`. Mỗi conversation mới: đọc lại mục 0 + mục của bước đang làm.
2. Dùng chế độ **Planning**. Trước khi code mỗi bước (R0…R7 ở mục 7), tạo artifact **Task List** + **Implementation Plan** cho riêng bước đó và chờ người dùng duyệt.
3. **Mỗi bước = một conversation mới.** Không gộp nhiều bước.
4. Làm trên nhánh git riêng **`feat/lms-ui`** (tạo ở bước R0). Không commit thẳng vào `main`. Mỗi bước xong: `git commit -m "lms-ui R<n>: <mô tả>"`.
5. Sau mỗi bước có giao diện: mở **browser của Antigravity** tại `http://localhost:3000`, chụp screenshot ở **1280×800** và **375×812**, đặt cạnh wireframe Phụ lục A, liệt kê chỗ lệch và sửa trước khi báo xong.
6. Cuối mỗi bước chạy: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` (nếu repo dùng npm/yarn thì dùng lệnh tương ứng — xem `package.json`). Phải xanh hết. Tick `- [x]` trong file này + ghi "Nhật ký tiến độ" ở cuối.

### 0.2 Quy tắc
1. **Không phá chức năng đang chạy.** Không sửa: parser (`src/lib/parser/**`), import, màn đối chiếu, admin, đăng nhập — trừ khi bước R6 (tuỳ chọn) yêu cầu đổi style. Nếu buộc phải sửa file dùng chung, ghi lý do vào "Ghi chú phát sinh".
2. **Code thật đã có quyền ưu tiên hơn plan.** Plan này viết dựa trên *giả định* code giống `PLAN-on-trac-nghiem.md`. Ở bước R0 phải khảo sát code thật; chỗ nào khác (tên file, tên bảng, tên action), **làm theo code thật** và ghi vào `docs/lms-ui-audit.md`.
3. **Migration chỉ được THÊM** (thêm cột có default/nullable, thêm bảng). Không đổi tên, không xoá cột/bảng, không đổi kiểu dữ liệu. Dữ liệu cũ (các phiên học đã có) phải còn xem được.
4. **Không chạy migrate lên DB production.** Chỉ chạy trên DB dev/branch Neon. Production do người dùng tự quyết ở bước R7.
5. **Không bịa API.** Trước khi dùng hàm của Next.js / Drizzle / shadcn / Better Auth, đọc docs chính thức bằng browser hoặc xem cách code hiện tại đang dùng.
6. Không xoá/skip test để cho xanh. Không để TODO rỗng, không dùng dữ liệu giả trong code thật.
7. Chữ hiển thị: **tiếng Việt có dấu**, dùng đúng thuật ngữ ở mục 3.0. Code/biến/comment: tiếng Anh.
8. Giao diện **bám đúng mục 3, mục 4 và Phụ lục A**. Không tự thêm gradient, bóng đổ lớn, bo góc to, emoji, animation.
9. Chỉ học **bố cục & cách tương tác** của kiểu LMS. Không dùng logo, tên, icon hay file CSS của Moodle hoặc của trường nào. Tên web vẫn là "ÔnNhanh".
10. Lỗi lặp lại 2 lần cùng một cách sửa → dừng, đọc kỹ lỗi, tìm nguyên nhân gốc, giải thích cho người dùng rồi mới sửa tiếp.
11. Mỗi file ≤ ~400 dòng; tách component nhỏ.

---

## 1. BỐI CẢNH & PHẠM VI

### 1.1 Hiện tại (theo plan cũ — cần xác minh ở R0)
- Trang bộ đề `/decks/[deckId]`: thẻ chương, nút Luyện tập / Thi thử / Ôn câu sai / Câu đánh dấu ★.
- Màn làm bài `/decks/[deckId]/study?session=…`: 1 câu/màn, 4 nút phương án to full-width, Luyện tập chấm ngay khi bấm, nút "Câu tiếp", bảng điều hướng ô số.
- Kết quả `/decks/[deckId]/results/[sessionId]`: điểm lớn, danh sách câu sai.
- Bảng `study_sessions`, `session_answers`, `user_question_stats`; actions `startSession`, `submitAnswer`, `finishSession`, `toggleStar`.

### 1.2 Mục tiêu
Sinh viên mở màn làm bài thấy **giống hệt cảm giác thi trên trang của trường**:
- Header xanh đậm + breadcrumb + tiêu đề bài.
- Mỗi câu = **ô thông tin bên trái** ("Câu hỏi 3 · Chưa trả lời · Đạt điểm 1,00 · ⚑ Đặt cờ") + **khung đề nền xanh nhạt** ("Chọn một:", radio **a. b. c. d.**, "Xoá lựa chọn của tôi").
- Sidebar phải: **Thời gian còn lại** + **Điều hướng bài thi** (lưới ô số, nửa dưới tô xám khi đã trả lời, góc đỏ khi đặt cờ) + **Kết thúc bài làm…**
- Nút **Trang trước / Trang tiếp**; tuỳ chọn nhiều câu một trang.
- Quy trình nộp như trường: **Kết thúc bài làm… → Tóm tắt bài làm → Nộp bài và kết thúc → Xem lại bài làm** (bảng "Bắt đầu vào lúc / Thời gian thực hiện / Điểm …").
- Luyện tập: chọn rồi bấm **Kiểm tra** mới chấm (thay vì chấm ngay khi chạm).

### 1.3 Trong phạm vi
| Có | Ghi chú |
|---|---|
| Trang bộ đề (khối bắt đầu làm bài, bảng chương, lịch sử lượt làm bài) | mục 3.1 |
| Dialog thiết lập lượt làm bài | mục 3.2 |
| Màn làm bài (desktop + mobile, practice + exam) | mục 3.3 |
| Trang Tóm tắt bài làm | mục 3.4 |
| Trang Xem lại bài làm (thay trang Kết quả) | mục 3.5 |
| Sửa nhanh đáp án, Ôn câu sai, Câu đặt cờ | mục 3.6–3.7 |
| Thêm cột DB cần thiết, action mới | mục 5 |
| Chuyển hướng URL cũ sang URL mới | mục 6 |
| (Tuỳ chọn) đổi style toàn web sang khung LMS | bước R6 |

### 1.4 Ngoài phạm vi
Parser, import, màn đối chiếu (chức năng), admin (chức năng), auth, deploy config.

---

## 2. BƯỚC KHẢO SÁT CODE HIỆN CÓ (làm ở R0 — bắt buộc trước mọi thay đổi)

Tạo file `docs/lms-ui-audit.md` gồm các bảng sau, điền từ **code thật**:

1. **Route liên quan:** đường dẫn file `page.tsx`/`layout.tsx` của: trang bộ đề, màn làm bài, trang kết quả; query param đang dùng.
2. **Component liên quan:** danh sách file trong thư mục kiểu `src/components/study/` (hoặc tên khác), mỗi file làm gì, được import ở đâu (`grep`).
3. **Schema:** định nghĩa thật của `study_sessions`, `session_answers`, `user_question_stats` (copy đoạn Drizzle). Đánh dấu cột nào **đã có**, cột nào **cần thêm** so với mục 5.1.
4. **Server actions & queries:** tên hàm, tham số, chỗ gọi. Ghi rõ logic chấm hiện tại nằm ở đâu, có xử lý `optionOrders` (trộn phương án) không.
5. **State client:** store zustand / hook đang dùng cho phiên làm bài; hàng đợi offline (nếu có).
6. **Style hiện tại:** font, file `globals.css`, theme shadcn, các biến màu.
7. **Test hiện có** liên quan phần học (unit + e2e), lệnh chạy.
8. **Bảng đối chiếu tên:** `Tên trong plan này` → `Tên thật trong code` (vd `submitAnswer` → `answerQuestion`).
9. **Rủi ro** phát hiện được (vd logic chấm nằm ở client, không có `slot`, đồng hồ tính ở client…).

Báo cáo file này cho người dùng và **chờ duyệt** rồi mới sang R1. Từ R1 trở đi, mọi chỗ plan gọi tên khác code thật thì dùng bảng đối chiếu ở mục 8 của audit.

---

## 3. THIẾT KẾ MÀN HÌNH (chi tiết)

> Wireframe có kích thước & màu ở **Phụ lục A**. Màu & chữ ở **mục 4**.

### 3.0 Thuật ngữ trên giao diện (dùng đúng các chữ này)
| Khái niệm | Chữ hiển thị |
|---|---|
| Một lần làm | **Lượt làm bài** (vd "Lượt làm bài 3") |
| Ô số câu bên phải | **Điều hướng bài thi** |
| Đánh dấu câu | **Đặt cờ** / **Bỏ đặt cờ** |
| Trạng thái câu (khi đang làm) | **Chưa trả lời** / **Đã trả lời** / **Đã lưu câu trả lời** |
| Trạng thái câu (sau khi chấm) | **Đúng** / **Sai** / **Không trả lời** |
| Điểm câu | **Đạt điểm 1,00** (khi đang làm) → **Đạt 1,00 trên 1,00** / **Đạt 0,00 trên 1,00** (sau khi chấm) |
| Chuyển trang | **Trang trước** / **Trang tiếp** |
| Kết thúc | **Kết thúc bài làm…** → trang **Tóm tắt bài làm** → **Nộp bài và kết thúc** |
| Sau khi nộp | **Xem lại bài làm** |
| Đồng hồ | **Thời gian còn lại** |
| Xoá chọn | **Xoá lựa chọn của tôi** |
| Luyện tập: chấm 1 câu | nút **Kiểm tra** |

Số thập phân dùng **dấu phẩy** kiểu Việt Nam (`1,00`, `8,50`). Viết helper `formatScore(n)` → `n.toFixed(2).replace('.', ',')`.

### 3.1 Trang bộ đề `/decks/[deckId]` (kiểu trang "bài kiểm tra" của LMS)
Bố cục khung LMS (header xanh đậm + breadcrumb + tiêu đề trang). Nội dung:
1. **Tiêu đề**: tên bộ đề (H1), dòng phụ: môn học · số câu · số chương.
2. **Khối "Bắt đầu làm bài"** (khung trắng viền xám):
   - 4 nút dạng nút LMS (cao 40px, bo 4px):
     - **Luyện tập** (primary xanh `#0F6CBF`)
     - **Thi thử** (secondary viền xám)
     - **Ôn câu sai (18)** (secondary; disabled nếu 0)
     - **Câu đã đặt cờ (6)** (secondary; disabled nếu 0)
   - Nếu có lượt `in_progress`: một hộp thông báo nền `#FFF8E1` viền `#F0D58C`: "Bạn có một lượt làm bài chưa hoàn thành (Thi thử Chương 1 – 2, đang ở câu 7/40)." + nút primary **Tiếp tục lượt làm bài** + link "Bỏ lượt này".
3. **Bảng "Các chương"** (table LMS: header nền `#F3F4F6`, dòng kẻ `#E5E7EB`): cột `Chương` | `Số câu` | `Đã làm` | `Tỉ lệ đúng` | nút nhỏ `Luyện tập`.
4. **Bảng "Tóm tắt các lượt làm bài trước"** — giống bảng lịch sử attempt của LMS: cột `Lượt` | `Loại` (Luyện tập/Thi thử…) | `Trạng thái` ("Đã xong · Đã nộp vào Thứ Ba, 3 tháng 11 2026, 15:42") | `Điểm / 10,00` | link **Xem lại**. Mới nhất ở trên, phân trang 10 dòng.
   - Dưới bảng: "Điểm cao nhất: **8,50 / 10,00**".
5. Link phụ ở cuối: Sửa đề · Bảng đáp án · Đổi tên · Xoá bộ đề.

### 3.2 Dialog thiết lập lượt làm bài
Mở khi bấm Luyện tập / Thi thử / Ôn câu sai / Câu đặt cờ. Dùng shadcn `Dialog`, style phẳng kiểu LMS (bo 4px, tiêu đề 18px).
| Trường | Luyện tập (mặc định) | Thi thử (mặc định) |
|---|---|---|
| Chương (checkbox + "Chọn tất cả") | tất cả | tất cả |
| Số câu: Tất cả / 10 / 20 / 30 / 40 / 50 / tuỳ nhập | Tất cả | 40 |
| Số câu mỗi trang: 1 / 5 / 10 / Tất cả | 1 | 1 |
| Trộn thứ tự câu | tắt | bật |
| Trộn phương án | tắt | tắt |
| Giới hạn thời gian (phút, ô số; trống = không giới hạn) | trống | = số câu × 1 phút (vd 40 phút) |
| Cách chấm (chỉ đọc, giải thích) | "Chấm ngay từng câu khi bấm Kiểm tra" | "Chấm khi nộp bài" |
- Lựa chọn cuối cùng được nhớ trong `localStorage` theo `deckId+mode` (bọc try/catch).
- Nút **Bắt đầu làm bài** → server action `startSession` → redirect `/decks/{deckId}/attempts/{sessionId}?page=0`.
- Ôn câu sai / Câu đặt cờ: ẩn trường Chương & Số câu, hiển thị "Gồm 18 câu bạn trả lời sai gần nhất".

### 3.3 Màn LÀM BÀI `/decks/[deckId]/attempts/[sessionId]?page=N`

#### 3.3.1 Bố cục desktop (≥ 1024px) — xem wireframe Phụ lục A.1
```
┌──────────────────── Header xanh đậm #1E3A5F, cao 56px ─────────────────────┐
│ ÔnNhanh                                         Nguyễn Văn A  (NA)          │
└────────────────────────────────────────────────────────────────────────────┘
 Trang chủ / Bộ đề của tôi / Chủ nghĩa xã hội khoa học / Lượt làm bài 3
 Thi thử Chương 1 – 2 · Chủ nghĩa xã hội khoa học                (H1 24px)
┌─ cột chính (flex 1) ───────────────────────────────┐ ┌─ sidebar 300px ───┐
│ ┌info 150px┐ ┌─ khung đề nền #E7F3F5 ───────────┐ │ │ Thời gian còn lại │
│ │Câu hỏi 3 │ │ Nội dung câu hỏi…                 │ │ │   0:42:15 (đỏ)    │
│ │Chưa trả  │ │ Chọn một:                         │ │ ├───────────────────┤
│ │lời       │ │ ○ a. ……                           │ │ │ Điều hướng bài thi│
│ │Đạt điểm  │ │ ● b. ……                           │ │ │ [1][2][3][4][5][6]│
│ │1,00      │ │ ○ c. ……                           │ │ │ [7]…   (7 cột)    │
│ │⚑ Đặt cờ  │ │ ○ d. ……                           │ │ │ Đã trả lời 13/40  │
│ └──────────┘ │ Xoá lựa chọn của tôi              │ │ │ Kết thúc bài làm… │
│              └───────────────────────────────────┘ │ └───────────────────┘
│ [Trang trước]                         [Trang tiếp] │
└────────────────────────────────────────────────────┘
```
- Container `max-width: 1280px`, padding ngang 24px, khoảng cách cột 20px.
- Sidebar **sticky** (`top: 16px`) để lưới điều hướng luôn nhìn thấy khi cuộn trang nhiều câu.
- Khi `questionsPerPage > 1`: cột chính xếp nhiều **QuestionBlock** chồng nhau, cách nhau 16px; mỗi block có `id="q{slot}"` để nhảy tới.

#### 3.3.2 QuestionBlock = QuestionInfoBox (trái) + QuestionFormulation (phải)
**QuestionInfoBox** (rộng 150px, nền `#F8FAFC`, viền `1px #D1D5DB`, bo 4px, padding 12px, chữ 13px):
1. `Câu hỏi` + số **in đậm 20px** (`slot`).
2. Trạng thái (màu `#4B5563`):
   - Exam: `Chưa trả lời` | `Đã trả lời`.
   - Practice: `Chưa trả lời` | `Đã trả lời` (chưa bấm Kiểm tra) | `Đúng` (chữ xanh `#15803D`) | `Sai` (chữ đỏ `#B91C1C`) sau khi Kiểm tra.
3. Điểm: đang làm → `Đạt điểm 1,00`; đã chấm → `Đạt 1,00 trên 1,00`.
4. Nút link **⚑ Đặt cờ** (icon cờ viền đỏ; khi đã đặt: icon tô đỏ + chữ **Bỏ đặt cờ**). Bấm → cập nhật ngay ô số bên phải (góc đỏ) + gọi `toggleFlag` (optimistic).
5. (Chỉ chủ đề) link nhỏ **Sửa câu này** → mở dialog sửa nhanh (mục 3.6).

**QuestionFormulation** (flex 1, nền `#E7F3F5`, viền `1px #BEE3E8`, bo 4px, padding 18px 20px):
1. Nội dung câu hỏi: 16px, line-height 1.6, giữ xuống dòng (`white-space: pre-line`).
2. Dòng `Chọn một:` (14px `#374151`). Nếu câu có nhiều đáp án đúng (`correctKeys.length > 1`): `Chọn một hoặc nhiều:` và dùng checkbox thay radio.
3. Danh sách phương án: mỗi phương án là `<label>` chứa `<input type="radio" name="q{slot}">` (18×18) + text `a. Nội dung` (chữ cái **thường**, có dấu chấm, giống LMS). Toàn bộ dòng bấm được (padding 8px 10px, bo 4px, hover nền `rgba(255,255,255,.6)`, đang chọn nền `#FFFFFF`).
   - Nhãn chữ cái theo **vị trí hiển thị** (sau khi trộn), lưu theo key gốc.
4. Link **Xoá lựa chọn của tôi** (chỉ hiện khi đã chọn và câu chưa bị khoá).
5. **Practice**: nút **Kiểm tra** (secondary, cao 36px) bên dưới. Disabled khi chưa chọn. Bấm → server chấm → khoá câu (radio disabled) → hiện **PracticeFeedback** ngay dưới khung:
   - Đúng: hộp nền `#ECFDF3` viền `#A7F3D0`: "✓ Câu trả lời của bạn đúng."
   - Sai: hộp nền `#FEF2F2` viền `#FECACA`: "✗ Câu trả lời của bạn chưa đúng." + dòng **"Câu trả lời đúng là: b. Tuyên ngôn của Đảng Cộng sản"**.
   - Trong khung đề: phương án đúng có icon ✓ xanh ở cuối dòng; phương án sai mà user chọn có icon ✗ đỏ (không chỉ dựa vào màu).
   - Dòng nhỏ dưới phản hồi: "Câu số 12 trong file gốc · Chương 2".
6. **Exam**: không có nút Kiểm tra, không có phản hồi. Chọn là lưu.

#### 3.3.3 PageNav (dưới cột chính)
- Trái: **Trang trước** (secondary; ẩn ở trang đầu).
- Phải: **Trang tiếp** (primary `#0F6CBF`); ở trang cuối đổi thành **Kết thúc bài làm…** (primary).
- Chuyển trang = `router.push('?page=N')` (shallow, không reload server) + cuộn lên đầu + cập nhật `currentPage` (gọi `savePosition`, debounce 500ms).

#### 3.3.4 Sidebar
**TimerBlock** (chỉ hiện khi có `timeLimitSec`): khung trắng viền xám; nhãn `Thời gian còn lại` 13px; số `H:MM:SS` 26px đậm, `font-variant-numeric: tabular-nums`, màu `#B91C1C`.
- Thời gian tính từ `startedAt + timeLimitSec - now` (lấy giờ server khi load trang để tránh lệch đồng hồ: trang trả `serverNow`, client tính offset).
- Còn 5 phút: khung đổi nền `#FEF2F2` + toast "Còn 5 phút".
- Hết giờ: khoá toàn bộ, gọi `finishSession` tự động, redirect sang trang Xem lại bài làm với thông báo "Đã hết thời gian. Bài làm đã được nộp tự động."

**NavigationBlock** "Điều hướng bài thi": lưới **7 cột**, gap 6px.
- Mỗi **NavButton**: cao 40px, nền trắng, viền `1px #9CA3AF`, bo 3px; nửa trên là số (12px, dòng cao 20px); **nửa dưới** là dải trạng thái:
  | Trạng thái | Nửa dưới |
  |---|---|
  | Chưa trả lời | trống |
  | Đã trả lời (exam / practice chưa Kiểm tra) | xám `#6B7280` |
  | Practice đã Kiểm tra — Đúng | xanh `#16A34A` |
  | Practice đã Kiểm tra — Sai | đỏ `#DC2626` |
- Câu đang xem (thuộc trang hiện tại): viền `2px #111827`, số in đậm.
- Đặt cờ: tam giác đỏ ở góc trên phải (CSS border trick 10px `#DC2626`).
- `aria-label` = "Câu 7, đã trả lời, đã đặt cờ". Bấm → chuyển tới trang chứa câu đó và cuộn tới `#q{slot}`.
- Dưới lưới: `Đã trả lời 13/40 câu` + link **Kết thúc bài làm…** (→ trang Tóm tắt).

#### 3.3.5 Mobile (< 1024px) — Phụ lục A.2
- Header thu gọn (44px), breadcrumb ẩn, H1 16px.
- Sidebar biến mất; thay bằng **thanh dính trên cùng** (sticky, nền trắng, viền dưới): trái `Câu 3/40`, giữa đồng hồ (nếu có), phải nút **Điều hướng** (icon lưới) → mở `Sheet` từ dưới lên chứa NavigationBlock (lưới 6 cột, ô cao 44px) + link Kết thúc bài làm….
- QuestionInfoBox chuyển thành **dải ngang** phía trên khung đề: `Câu hỏi 3 · Chưa trả lời · Đạt điểm 1,00 · ⚑ Đặt cờ` (wrap được).
- Phương án: dòng cao tối thiểu 48px, chữ 16px.
- PageNav dính dưới đáy (sticky bottom), hai nút chia đôi chiều ngang, cao 48px.

#### 3.3.6 Lưu bài & đồng bộ
- Chọn phương án → cập nhật store (zustand) ngay → gọi `saveAnswer(sessionId, questionId, chosenKey | null)` (debounce 300ms theo từng câu). Trạng thái InfoBox đổi `Đã lưu câu trả lời` khi server trả ok.
- Lỗi mạng: giữ hàng đợi trong `localStorage` (`pending:{sessionId}`), retry mỗi 5s và khi `online`; hiện thanh vàng nhỏ "Mất kết nối — câu trả lời sẽ được lưu khi có mạng lại".
- Refresh trang: server render lại từ DB (`session_answers`) → không mất gì. Thứ tự câu & phương án cố định theo `questionIds`/`optionOrders`.
- Mở cùng lượt ở 2 tab: chấp nhận "lần lưu sau cùng thắng", không cần khoá.
- Phím tắt desktop: `1–4` / `A–D` chọn phương án của **câu đang focus** (câu đầu tiên trên trang nếu 1 câu/trang); `←/→` trang trước/tiếp; `F` đặt cờ; `Enter` = Kiểm tra (practice). Ghi chú phím tắt nhỏ ở chân trang (ẩn trên mobile). Không bắt phím khi đang focus ô input.
- Rời trang khi exam đang chạy và còn câu đang chờ lưu → `beforeunload` cảnh báo.

### 3.4 Trang TÓM TẮT BÀI LÀM `/decks/[deckId]/attempts/[sessionId]/summary`
Giống trang "Summary of attempt" của LMS. Phụ lục A.3.
- H2 `Tóm tắt bài làm`.
- Bảng: cột `Câu hỏi` | `Trạng thái`; mỗi dòng 1 câu: số câu là **link** quay lại đúng câu đó; trạng thái `Đã trả lời` / `Chưa trả lời` (chữ đỏ `#B91C1C`); câu đặt cờ có icon cờ đỏ cạnh số. Practice: thêm cột `Kết quả` (Đúng/Sai/—).
- Dưới bảng, căn giữa:
  - Nút secondary **Quay lại bài làm** (về trang đang dở).
  - Dòng `Thời gian còn lại 0:12:03` (nếu có giới hạn).
  - Đoạn chữ: "Bài làm sẽ được nộp tự động khi hết thời gian."
  - Nút primary **Nộp bài và kết thúc**.
- Bấm Nộp → `AlertDialog`: tiêu đề **Xác nhận**; nội dung "Sau khi nộp, bạn sẽ không thể thay đổi câu trả lời cho lượt làm bài này." + nếu còn câu chưa trả lời: "Bạn còn **27 câu chưa trả lời**." (đỏ) + nếu có cờ: "**2 câu** đang đặt cờ." → nút **Hủy** / **Nộp bài và kết thúc** → `finishSession` → redirect trang Xem lại bài làm.

### 3.5 Trang XEM LẠI BÀI LÀM `/decks/[deckId]/attempts/[sessionId]/review`
Giống trang "Review attempt" của LMS. Phụ lục A.4.
1. **ReviewSummaryTable** (bảng 2 cột, nhãn cột trái căn phải, nền nhãn `#F3F4F6`):
   | Nhãn | Giá trị ví dụ |
   |---|---|
   | Bắt đầu vào lúc | Thứ Ba, 3 tháng 11 2026, 15:00 |
   | Trạng thái | Đã xong |
   | Kết thúc lúc | Thứ Ba, 3 tháng 11 2026, 15:38 |
   | Thời gian thực hiện | 38 phút 12 giây |
   | Điểm | 32,00/40,00 |
   | Điểm (thang 10) | **8,00** trên 10,00 (**80**%) |
   | Nhận xét | ≥ 8: "Rất tốt! Bạn đã nắm chắc phần này." · 5–8: "Khá ổn, hãy ôn lại các câu sai." · < 5: "Cần ôn thêm. Hãy dùng chế độ Ôn câu sai." |
   - Định dạng ngày giờ: `Intl.DateTimeFormat('vi-VN', { weekday:'long', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Ho_Chi_Minh' })`.
2. **Bộ lọc**: `Tất cả` · `Chỉ câu sai` · `Chỉ câu đặt cờ` · `Chỉ câu chưa trả lời` (tabs nhỏ).
3. Danh sách tất cả câu theo dạng **QuestionBlock chế độ review** (hiện hết trên một trang, virtualize nếu > 100 câu):
   - InfoBox: `Câu hỏi 7` · `Đúng`/`Sai`/`Không trả lời` · `Đạt 1,00 trên 1,00` · cờ (chỉ hiển thị) · nút **⚑ Báo lỗi / Sửa câu**.
   - Khung đề: radio disabled; phương án user chọn vẫn được tick; phương án đúng nền `#ECFDF3` + ✓; phương án sai user chọn nền `#FEF2F2` + ✗.
   - Hộp **phản hồi** màu vàng nhạt kiểu LMS (nền `#FCEFDC`, viền `#F5D6A8`, chữ `#7C4A03`): "Câu trả lời đúng là: b. Tuyên ngôn của Đảng Cộng sản" + dòng nhỏ "Câu số 12 trong file gốc · Chương 2".
   - Nút **★ Lưu vào câu đặt cờ** (để ôn sau, ghi vào `user_question_stats.starred`).
4. Sidebar (sticky) **Điều hướng bài thi** ở chế độ review: nửa dưới ô xanh = đúng, đỏ = sai, trống = không trả lời; bấm ô → cuộn tới câu. Dưới lưới: link **Kết thúc xem lại** (về trang bộ đề).
5. Cuối trang: nút primary **Làm lại các câu sai** (tạo lượt mode `wrong_review` chỉ gồm câu sai của lượt này) + secondary **Làm lượt mới** + link **Về bộ đề**.

### 3.6 Sửa nhanh & báo lỗi từ màn làm bài
- Chủ đề bấm "Sửa câu này" / "Báo lỗi / Sửa câu" → `Dialog` hiển thị câu + 4 phương án dạng radio để **chọn lại đáp án đúng**, ô sửa nội dung, link "Mở trong trang đối chiếu".
  - Khi đổi đáp án trong lúc **lượt đang chạy**: lưu vào `questions`, các lượt đã nộp **không chấm lại**; lượt đang chạy dùng đáp án mới khi nộp. Hiện toast "Đã cập nhật đáp án Câu 12 (file gốc)".
- Người không phải chủ đề (đề public — phase sau) → dialog báo lỗi tạo `question_reports`.

### 3.7 Ôn câu sai & câu đặt cờ
- Ôn câu sai: tập câu `user_question_stats.lastResult = false` của deck (không excluded). Làm theo mode practice. Kiểm tra đúng → `lastResult = true` → lần sau không còn trong danh sách.
- Câu đặt cờ: tập câu `user_question_stats.starred = true` + câu đang `flagged` trong các lượt gần nhất (union, bỏ trùng). Mode practice.

### 3.8 Quy tắc chấm (server, thuần hàm, có unit test)
- `gradeAnswer(question, chosenKeys)`: 1 đáp án → đúng khi trùng; nhiều đáp án → đúng khi **trùng toàn bộ tập** (không chấm điểm từng phần).
- `finishSession`: chấm mọi câu chưa chấm, `correctCount`, `scoreOn10 = round(correct / total * 10, 2)`, cập nhật `user_question_stats` (timesAnswered, timesCorrect, lastResult, lastAnsweredAt) **chỉ cho câu đã trả lời**. Idempotent (gọi 2 lần không cộng 2 lần).
- Practice `checkAnswer`: chấm 1 câu, set `checked = true`, cập nhật stats ngay; không cho đổi đáp án sau khi checked.


---

## 4. PHONG CÁCH & DESIGN TOKENS (chỉ áp dụng trong khu vực làm bài)

### 4.1 Phong cách
Phẳng, nghiêm túc, giống cổng học tập trực tuyến của trường: header xanh đậm, breadcrumb, khối trắng viền xám, nút bo góc nhỏ, bảng kẻ dòng. Không gradient, bóng đổ tối đa `0 1px 2px rgba(0,0,0,.06)`, không emoji, bo góc **4px** (ô số 3px).

**Phạm vi áp dụng:** tạo layout riêng cho khu vực làm bài, bọc toàn bộ trong `<div className="lms …">`. Các trang khác của web giữ nguyên giao diện cũ (trừ khi làm R6).

### 4.2 Design tokens — khai báo trong `src/styles/lms.css`, **gói trong class `.lms`** (không đặt ở `:root` để không làm đổi màu các trang cũ)
| Token | Giá trị | Dùng cho |
|---|---|---|
| `--lms-header` | `#1E3A5F` | thanh header trên cùng |
| `--lms-header-text` | `#FFFFFF` / phụ `#CBD5E1` | chữ trên header |
| `--lms-page` | `#F3F4F6` | nền trang |
| `--lms-surface` | `#FFFFFF` | khối, bảng, card |
| `--lms-border` | `#D1D5DB` | viền khối |
| `--lms-border-strong` | `#9CA3AF` | viền ô điều hướng, nút secondary |
| `--lms-text` | `#1F2937` | chữ chính |
| `--lms-text-muted` | `#4B5563` | chữ phụ (đạt chuẩn tương phản 4.5:1 trên nền trắng và nền `#F8FAFC`) |
| `--lms-primary` | `#0F6CBF` | nút chính, link |
| `--lms-primary-hover` | `#0A4F8C` | hover |
| `--lms-info-bg` | `#F8FAFC` | ô thông tin câu hỏi |
| `--lms-q-bg` | `#E7F3F5` | khung nội dung câu hỏi |
| `--lms-q-border` | `#BEE3E8` | viền khung câu hỏi |
| `--lms-answered` | `#6B7280` | nửa dưới ô số đã trả lời |
| `--lms-correct` / `--lms-correct-bg` / `--lms-correct-border` | `#15803D` / `#ECFDF3` / `#A7F3D0` | đúng |
| `--lms-wrong` / `--lms-wrong-bg` / `--lms-wrong-border` | `#B91C1C` / `#FEF2F2` / `#FECACA` | sai, đồng hồ, chưa trả lời |
| `--lms-flag` | `#DC2626` | cờ |
| `--lms-feedback-bg` / `--lms-feedback-border` / `--lms-feedback-text` | `#FCEFDC` / `#F5D6A8` / `#7C4A03` | hộp "Câu trả lời đúng là…" |
| `--lms-notice-bg` / `--lms-notice-border` | `#FFF8E1` / `#F0D58C` | hộp thông báo vàng |
| `--lms-warn` | `#B45309` | cảnh báo (màn đối chiếu) |
- shadcn/ui: **không sửa theme gốc**. Trong `.lms` ghi đè lại các biến của shadcn (`--primary`, `--radius: 0.25rem`, `--border`, `--ring`…) cho khớp bảng trên → Dialog/Sheet/AlertDialog mở trong khu vực làm bài sẽ cùng tông. Lưu ý: Dialog/Sheet render qua portal ra ngoài `.lms` → thêm `className="lms"` vào `DialogContent`/`SheetContent`/`AlertDialogContent` của khu vực này (hoặc bọc wrapper riêng), kiểm tra bằng mắt.
- Dark mode: **không làm** ở bản chính (trang thi của trường thường chỉ có nền sáng).

### 4.3 Chữ
- Font **Noto Sans** (qua `next/font/google`, subset `vietnamese`, khai báo `variable: '--font-lms'`) chỉ áp dụng trong `.lms`. Cỡ: body 15px; câu hỏi 16px (desktop) / 17px (mobile), line-height 1.6; phương án 15–16px; H1 24px (mobile 18px) weight 600; tiêu đề khối 15px weight 600; chữ phụ 13px.
- Số đồng hồ, điểm: `font-variant-numeric: tabular-nums`.

### 4.4 Thành phần dùng chung (`src/components/lms/`)
- **LmsHeader**: cao 56px (mobile 44px), nền `--lms-header`; trái: chữ "ÔnNhanh" 17px đậm (link về dashboard) + menu ngang "Bộ đề của tôi", "Tải đề mới" (ẩn trên mobile, vào menu hamburger); phải: tên người dùng + avatar tròn 34px chữ viết tắt (nền trắng chữ xanh đậm) → dropdown Cài đặt / Quản trị (admin) / Đăng xuất.
- **Breadcrumb**: 13px, link màu primary không gạch chân, ngăn bằng " / ".
- **Block**: nền trắng, viền `--lms-border`, bo 4px, padding 14px; tiêu đề tuỳ chọn 15px đậm.
- **LmsButton**: `primary` (nền primary chữ trắng), `secondary` (nền trắng viền `--lms-border-strong` chữ `--lms-text`), `danger`; cao 40px (mobile 44–48px), padding ngang 18px, bo 4px, chữ 14px weight 500.
- **Bảng**: header nền `#F3F4F6` chữ 13px đậm; dòng kẻ `#E5E7EB`; hover dòng `#F9FAFB`; bảng rộng bọc `overflow-x: auto`.
- Các màn khác (dashboard, import, đối chiếu, admin) **giữ nguyên** trong đợt này. Chỉ khi làm bước R6 (tuỳ chọn) mới chuyển chúng sang khung LMS.

### 4.5 Kích thước & bố cục
- **Kích thước chạm** ≥ 44px trên mobile (dòng phương án ≥ 48px).
- **Container** tối đa 1280px cho màn làm bài (có sidebar), 1200px cho trang khác; cột đọc nội dung câu hỏi không vượt ~760px.

---

## 5. THAY ĐỔI DỮ LIỆU & SERVER ACTIONS

### 5.1 Cột cần THÊM (migration additive — chỉ thêm những cột code thật chưa có)
```ts
// study_sessions — thêm:
attemptNumber: int null              // lượt thứ mấy của user trên deck (backfill bằng ROW_NUMBER theo startedAt)
title: text null                     // "Thi thử Chương 1 – 2" — null thì UI tự dựng từ mode + chương
questionsPerPage: int not null default 1     // 1 | 5 | 10 | 0 (= tất cả)
currentPage: int not null default 0
pointsPerQuestion: numeric(6,2) not null default 1
state: text not null default 'in_progress'   // 'in_progress' | 'finished' | 'abandoned'
                                             // backfill: finishedAt != null → 'finished'
scoreOn10: numeric(5,2) null                 // backfill từ correctCount/totalCount cho phiên đã xong

// session_answers — thêm:
slot: int null                       // vị trí câu trong lượt (1..N); backfill theo thứ tự trong questionIds
flagged: boolean not null default false
checked: boolean not null default false     // practice: đã bấm "Kiểm tra"
// chosenKey: nếu code đang lưu 1 chữ cái, giữ nguyên; câu nhiều đáp án lưu dạng "A,C" (chuỗi sắp xếp)
// isCorrect: cho phép null (chưa chấm) — nếu đang NOT NULL thì CHỈ được nới thành nullable
```
- Viết migration bằng `drizzle-kit generate`, **đọc lại file SQL sinh ra** để chắc chắn không có `DROP`/`RENAME`.
- Viết script backfill `scripts/backfill-lms.ts` (chạy được nhiều lần không hỏng — idempotent). Chạy trên DB dev.
- **Tạo sẵn đủ dòng `session_answers`** (slot 1..N, chosenKey null) ngay khi `startSession` cho lượt mới → lưới điều hướng & trang Tóm tắt chỉ cần đọc 1 bảng. Lượt cũ không có dòng → query xử lý "thiếu dòng = chưa trả lời".

### 5.2 Server actions (sửa action cũ nếu được, thêm action mới nếu cần)
Tất cả: validate zod, `requireUser()`, kiểm tra session thuộc user, trả `{ ok: true, data } | { ok: false, error: string }` (error tiếng Việt).

| Action | Mô tả |
|---|---|
| `startSession(deckId, config)` | thêm `questionsPerPage`, `title`, tính `attemptNumber`, tạo sẵn N dòng `session_answers`. Mỗi user chỉ có **1 lượt `in_progress` / deck**: nếu đã có → trả `{ ok:false, error, existingSessionId }` để UI hỏi "Tiếp tục hay bỏ lượt cũ?" |
| `saveAnswer(sessionId, questionId, chosenKeys: string[] \| null)` | thay/bọc `submitAnswer` cũ. Upsert. Từ chối nếu lượt đã `finished`, quá giờ (+10 giây ân hạn) hoặc câu đã `checked` |
| `toggleFlag(sessionId, questionId)` | đặt / bỏ cờ |
| `checkAnswer(sessionId, questionId)` | chỉ practice: chấm 1 câu, set `checked`, cập nhật `user_question_stats`, trả `{ isCorrect, correctKeys, correctDisplay }` (`correctDisplay` = "b. Tuyên ngôn của Đảng Cộng sản" theo **nhãn hiển thị** sau khi trộn) |
| `savePosition(sessionId, page)` | lưu `currentPage` |
| `finishSession(sessionId)` | chấm câu chưa chấm, tính `correctCount`, `scoreOn10`, `state='finished'`, cập nhật stats chỉ cho câu đã trả lời và chưa `checked`. **Idempotent.** |
| `abandonSession(sessionId)` | `state='abandoned'` |
| `quickFixAnswer(questionId, correctKeys)` | chủ đề sửa đáp án từ màn làm bài / xem lại (nếu code cũ đã có action sửa câu thì gọi lại action đó) |

### 5.3 Query đọc (Server Component, file `src/lib/queries/attempt.ts`)
- `getAttemptPage(sessionId, page)` → `{ session, deck, questionsOfPage[], navItems[] (slot, answered, flagged, checked, isCorrect), serverNow, pageCount }`. Chỉ trả `correctKeys` cho câu đã `checked` hoặc khi lượt đã `finished` (**không lộ đáp án khi đang thi**).
- `getAttemptSummary(sessionId)`, `getAttemptReview(sessionId)`, `getDeckAttempts(deckId, userId, page)`.

### 5.4 Hàm thuần (`src/lib/attempt/`, có unit test)
`gradeAnswer`, `scoreOn10`, `formatScore` (`8.5` → `"8,50"`), `formatDuration` (→ "38 phút 12 giây"), `formatDateTimeVi` (`Intl.DateTimeFormat('vi-VN', { weekday:'long', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Ho_Chi_Minh' })`), `pageOfSlot`, `slotsOfPage`, `pageCount`, `navState`, `remainingSeconds(startedAt, limitSec, serverNow, clientNow)`, `displayLetter(index)` (0 → "a").

---

## 6. ROUTE MỚI & TƯƠNG THÍCH NGƯỢC

| Route mới | Thay cho |
|---|---|
| `/decks/[deckId]/attempts/[sessionId]?page=N` | `/decks/[deckId]/study?session=…` |
| `/decks/[deckId]/attempts/[sessionId]/summary` | (mới) |
| `/decks/[deckId]/attempts/[sessionId]/review` | `/decks/[deckId]/results/[sessionId]` |

- Route cũ **giữ file** nhưng chỉ còn `redirect()` sang route mới (giữ link cũ trong lịch sử trình duyệt / bookmark không bị hỏng).
- `src/app/(app)/decks/[deckId]/attempts/layout.tsx`: bọc `.lms` + font + LmsHeader + Toaster riêng (nếu cần). Không dùng header cũ của app trong khu vực này để giống trang thi.
- Lượt cũ (tạo trước đợt này): mở được ở cả màn làm bài (nếu còn `in_progress`) và trang Xem lại. Thiếu dữ liệu nào thì hiển thị "—", không crash.

---

## 7. LỘ TRÌNH TỪNG BƯỚC

### R0 — Khảo sát & chuẩn bị
- [x] `git checkout -b feat/lms-ui`.
- [x] Chạy app local, đăng nhập, làm thử 1 lượt luyện tập + 1 lượt thi thử theo giao diện cũ; chụp screenshot "trước".
- [x] Viết `docs/lms-ui-audit.md` theo mục 2.
- [x] Đảm bảo test hiện có đang xanh (ghi kết quả vào audit).
- **Xong khi:** người dùng duyệt audit.

### R1 — Nền tảng giao diện LMS
- [x] `src/styles/lms.css`: tokens mục 4.2 trong `.lms`, ghi đè biến shadcn trong `.lms`. Import trong layout khu vực làm bài.
- [x] Font Noto Sans (`next/font/google`, subset vietnamese, weight 400/500/600/700, `variable: '--font-lms'`).
- [x] `src/components/lms/`: `LmsHeader`, `Breadcrumb`, `Block`, `LmsButton`, `LmsTable` (mục 4.4).
- [x] Bổ sung chuỗi giao diện mục 3.0 vào file chuỗi tiếng Việt hiện có (nếu chưa có thì tạo `src/lib/i18n/vi.ts`).
- [x] Trang demo tạm `/dev/lms` (chỉ hiện khi `NODE_ENV=development`) bày các component để chụp so sánh; xoá ở R7.
- **Xong khi:** screenshot `/dev/lms` đúng màu/chữ; các trang cũ không đổi gì (chụp dashboard so với "trước").

### R2 — Dữ liệu & logic
- [x] Migration additive mục 5.1 + đọc lại SQL + chạy trên DB dev.
- [x] `scripts/backfill-lms.ts` + chạy + kiểm tra lượt cũ.
- [x] Hàm thuần mục 5.4 + unit test (gồm chấm với `optionOrders`, câu nhiều đáp án, idempotent).
- [x] Actions mục 5.2, queries mục 5.3 (đặc biệt: không trả đáp án khi đang thi).
- **Xong khi:** test xanh; gọi thử action bằng test hoặc script, dữ liệu DB đúng.

### R3 — Màn làm bài desktop (Thi thử)
- [x] Route & layout mục 6.
- [x] `QuestionBlock` = `QuestionInfoBox` + `QuestionFormulation` (mục 3.3.2), radio thật trong label, nhãn a/b/c/d theo vị trí hiển thị.
- [x] `NavigationBlock` + `NavButton` (mục 3.3.4): 7 cột, nửa dưới xám khi đã trả lời, viền đậm câu đang xem, tam giác đỏ khi đặt cờ, aria-label đầy đủ.
- [x] `TimerBlock`: tính theo `serverNow`, cảnh báo 5 phút, hết giờ tự nộp.
- [x] `PageNav`: Trang trước / Trang tiếp / Kết thúc bài làm… ; `?page=` + `savePosition`.
- [x] Nhiều câu/trang (`questionsPerPage`) + nhảy tới `#q{slot}`.
- [x] Lưu bài (mục 3.3.6): optimistic, debounce 300ms, "Đã lưu câu trả lời", hàng đợi offline, `beforeunload`, phím tắt.
- [x] Route cũ `/study` redirect sang route mới.
- **Xong khi:** screenshot 1280px khớp Phụ lục A.1; refresh giữ nguyên đáp án, cờ, trang.

### R4 — Luyện tập & Mobile
- [x] Practice: nút **Kiểm tra**, `PracticeFeedback`, khoá câu sau khi kiểm tra, ✓/✗ trong khung đề, "Câu số 12 trong file gốc · Chương 2".
- [x] Ô điều hướng practice: xanh = đúng, đỏ = sai sau khi Kiểm tra.
- [x] Mobile (mục 3.3.5): thanh dính trên (Câu x/N, đồng hồ, nút Điều hướng), `Sheet` lưới 6 cột, InfoBox dạng dải ngang, PageNav dính đáy, dòng phương án ≥ 48px.
- **Xong khi:** screenshot 375px khớp Phụ lục A.2; làm trọn 1 lượt luyện tập trên mobile.

### R5 — Tóm tắt, Xem lại, Trang bộ đề, Dialog
- [ ] Trang Tóm tắt bài làm (mục 3.4) + AlertDialog xác nhận nộp.
- [ ] Trang Xem lại bài làm (mục 3.5) thay trang Kết quả; route `/results/...` cũ redirect sang.
- [ ] Trang bộ đề (mục 3.1): khối Bắt đầu làm bài, hộp lượt dở + "Bỏ lượt này", bảng chương, bảng **Tóm tắt các lượt làm bài trước**, "Điểm cao nhất".
  - Trang bộ đề nằm ngoài layout `.lms` → bọc nội dung trang trong `.lms` riêng (hoặc chuyển vào layout LMS) — chọn cách ít ảnh hưởng nhất, ghi lại.
- [ ] Dialog thiết lập lượt (mục 3.2) + nhớ lựa chọn trong localStorage (try/catch).
- [ ] Sửa nhanh đáp án (mục 3.6), Ôn câu sai & Câu đặt cờ (mục 3.7) chạy trên màn mới.
- **Xong khi:** đi trọn luồng: Trang bộ đề → Thi thử → Kết thúc bài làm… → Tóm tắt → Nộp → Xem lại → Làm lại các câu sai; screenshot khớp A.3, A.4, A.5.

### R6 (tuỳ chọn — chỉ làm khi người dùng yêu cầu) — Đồng bộ phong cách toàn web
- [ ] Chuyển `.lms` + tokens lên toàn app; thay header cũ bằng LmsHeader (menu "Bộ đề của tôi", "Tải đề mới"); dashboard, import, đối chiếu, admin dùng Block/LmsButton/LmsTable. **Không đổi chức năng.**
- **Xong khi:** chụp lại mọi trang ở 1280 & 375, không vỡ bố cục.

### R7 — Kiểm thử, dọn dẹp, bàn giao
- [ ] Xoá trang `/dev/lms`, component cũ không còn được import (kiểm tra bằng grep trước khi xoá).
- [ ] E2E Playwright (mục 8.2).
- [ ] Chạy checklist kiểm thử thủ công (mục 8.3) trên browser của Antigravity.
- [ ] Push nhánh `feat/lms-ui` → Vercel tạo **Preview deployment** (dùng DB branch của Neon nếu có). Gửi link preview cho người dùng xem.
- [ ] Viết hướng dẫn ngắn cho người dùng: cách chạy migration + backfill trên production **khi họ đồng ý**, rồi merge vào `main`.
- **Xong khi:** người dùng duyệt bản preview.

---

## 8. KIỂM THỬ

### 8.1 Unit test (Vitest)
Tất cả hàm ở mục 5.4; `finishSession` idempotent; chấm đúng khi phương án đã trộn (nhãn hiển thị "b" ↔ key gốc "D"); câu nhiều đáp án; `getAttemptPage` không trả `correctKeys` khi lượt đang thi chưa checked.

### 8.2 E2E (Playwright)
1. **Thi thử:** tạo lượt 10 câu, 1 câu/trang, giới hạn 1 phút → chọn đáp án câu 1–3 → đặt cờ câu 3 (ô số 3 có góc đỏ) → refresh, mọi thứ còn nguyên → bấm ô số 7 nhảy đúng câu → Kết thúc bài làm… → Tóm tắt thấy "Chưa trả lời" đỏ ở câu 4–10 → Nộp → Xem lại có bảng điểm "Đạt … trên …".
2. **Hết giờ:** dùng `page.clock` của Playwright tua thời gian → tự nộp → sang Xem lại với thông báo hết giờ.
3. **Luyện tập:** chọn sai → Kiểm tra → thấy "Câu trả lời đúng là: …", radio bị khoá, ô điều hướng đỏ → Kết thúc → Xem lại → "Làm lại các câu sai" tạo lượt mới chỉ gồm câu sai.
4. **Mobile 375px:** mở Sheet Điều hướng, chọn câu, nút Trang tiếp dính đáy.
5. **Link cũ:** mở `/decks/x/study?session=y` và `/decks/x/results/y` → được chuyển sang route mới.

### 8.3 Checklist kiểm thử thủ công (agent tự chạy bằng browser, đánh dấu từng dòng)
- [ ] Header xanh đậm `#1E3A5F`, breadcrumb, H1 đúng chữ.
- [ ] Ô thông tin trái rộng 150px, nền `#F8FAFC`; khung đề nền `#E7F3F5` viền `#BEE3E8`.
- [ ] Phương án hiển thị "a. … b. … c. … d." chữ thường, có radio tròn; bấm cả dòng chọn được; Tab/phím mũi tên chạy được.
- [ ] "Xoá lựa chọn của tôi" chỉ hiện khi đã chọn.
- [ ] Đặt cờ ↔ Bỏ đặt cờ, ô số đổi ngay.
- [ ] Lưới 7 cột, ô đang xem viền đen 2px, ô đã trả lời nửa dưới xám.
- [ ] Đồng hồ đỏ, đếm đúng sau refresh, cảnh báo 5 phút.
- [ ] Trang tiếp ở trang cuối đổi thành "Kết thúc bài làm…".
- [ ] Tóm tắt: link số câu quay lại đúng câu; xác nhận nộp nêu đúng số câu chưa trả lời & số câu đặt cờ.
- [ ] Xem lại: ngày giờ tiếng Việt múi giờ Việt Nam, điểm dùng dấu phẩy (8,00), ✓/✗ + chữ Đúng/Sai (không chỉ màu), hộp vàng "Câu trả lời đúng là…".
- [ ] Mobile 375px: không cuộn ngang, nút ≥ 44px, Sheet điều hướng mở/đóng được.
- [ ] Đang thi: xem nguồn trang / network không thấy đáp án đúng.
- [ ] Các trang khác (dashboard, import, đối chiếu, admin) vẫn y như trước (khi không làm R6).

---

## 9. PROMPT MẪU CHO ANTIGRAVITY (mỗi dòng = một conversation mới)

| Bước | Prompt |
|---|---|
| R0 | `Đọc PLAN-chinh-giao-dien-LMS.md mục 0, 1, 2. Thực hiện bước R0: tạo nhánh, khảo sát code và viết docs/lms-ui-audit.md. Chưa sửa code. Xong thì báo cáo để tôi duyệt.` |
| R1 | `Đọc mục 0, 4, Phụ lục A và docs/lms-ui-audit.md. Thực hiện bước R1. Không làm thay đổi giao diện các trang cũ.` |
| R2 | `Đọc mục 0, 5 và docs/lms-ui-audit.md. Thực hiện bước R2. Migration chỉ được thêm cột, đọc lại SQL trước khi chạy, chỉ chạy trên DB dev.` |
| R3 | `Đọc mục 0, 3.3, 4, 6 và Phụ lục A.1. Thực hiện bước R3. Xong chụp screenshot 1280px so với Phụ lục A.1.` |
| R4 | `Đọc mục 0, 3.3.2, 3.3.5 và Phụ lục A.2. Thực hiện bước R4. Chụp screenshot 375px so với A.2.` |
| R5 | `Đọc mục 0, 3.1, 3.2, 3.4–3.7 và Phụ lục A.3–A.5. Thực hiện bước R5.` |
| R7 | `Đọc mục 0, 7 (R7), 8. Thực hiện bước R7. Không chạy migrate production, chỉ hướng dẫn tôi.` |

Tình huống:
- Giao diện lệch: `Mở <url> bằng browser, chụp màn hình, so với Phụ lục A.<n>. Liệt kê từng điểm khác (màu, kích thước, vị trí, chữ) rồi sửa hết.`
- Agent sửa lan man: `Dừng lại. Chỉ làm đúng các checkbox còn trống của bước R<n>. Chạy git diff, hoàn tác thay đổi ngoài phạm vi.`
- Lỗi mãi không hết: `Đọc kỹ toàn bộ lỗi, tìm nguyên nhân gốc, kiểm tra docs chính thức, giải thích cho tôi trước khi sửa.`
- Một trang cũ bị đổi giao diện ngoài ý muốn: `Trang <url> bị đổi style. Tìm CSS/biến nào bị rò ra ngoài .lms và sửa cho trang đó trở lại như trước.`

---

## PHỤ LỤC A — WIREFRAME GIAO DIỆN (bám sát khi code)

> Mockup tương tác người dùng đã duyệt: "Ý tưởng A · Kiểu LMS của trường". Kích thước tính bằng px.

### A.1 Màn làm bài — desktop 1280px (Thi thử, 1 câu/trang, đang ở câu 3)
```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│█ ÔnNhanh   Bộ đề của tôi   Tải đề mới                         Nguyễn Văn A   (NA) █ │ 56px, nền #1E3A5F
└──────────────────────────────────────────────────────────────────────────────────────┘
   Trang chủ / Bộ đề của tôi / Chủ nghĩa xã hội khoa học / Lượt làm bài 3            13px
   Thi thử Chương 1 – 2 · Chủ nghĩa xã hội khoa học                                  H1 24px/600

   ┌───────────────┐ ┌───────────────────────────────────────────┐   ┌────────────────────────┐
   │ Câu hỏi  3    │ │ Nội dung cơ bản của sứ mệnh lịch sử của   │   │ Thời gian còn lại      │
   │ (3 = 20px b)  │ │ giai cấp công nhân là gì?          16px   │   │ 0:42:15  (26px đỏ)     │
   │ Chưa trả lời  │ │                                           │   └────────────────────────┘
   │ Đạt điểm 1,00 │ │ Chọn một:                                 │   ┌────────────────────────┐
   │ ⚑ Đặt cờ      │ │ ○ a. Lật đổ chế độ phong kiến             │   │ Điều hướng bài thi     │
   └───────────────┘ │ ● b. Xoá bỏ chế độ TBCN, xây dựng CNXH…   │   │ ┌─┐┌─┐┌─┐┌─┐┌─┐┌─┐┌─┐ │
    150px, #F8FAFC   │ ○ c. Phát triển kinh tế thị trường        │   │ │1││2││3││4││5││6││7│ │
                     │ ○ d. Thực hiện cải cách ruộng đất         │   │ │▓││▓││ ││◥││ ││▓││▓│ │
                     │                                           │   │ └─┘└─┘└─┘└─┘└─┘└─┘└─┘ │
                     │ Xoá lựa chọn của tôi   (link gạch chân)   │   │ … đến 40 (7 cột)       │
                     └───────────────────────────────────────────┘   │ Đã trả lời 13/40 câu   │
                       nền #E7F3F5, viền #BEE3E8, padding 18/20      │ Kết thúc bài làm…      │
                                                                     └────────────────────────┘
   [ Trang trước ]                                   [ Trang tiếp ]     sidebar 300px, sticky
    secondary                                          primary #0F6CBF
```
Chú thích ô điều hướng: `▓` = nửa dưới tô xám (đã trả lời); `◥` = tam giác đỏ góc trên phải (đặt cờ); ô 3 viền đen 2px (đang xem).

### A.2 Màn làm bài — mobile 375px (Luyện tập, sau khi bấm Kiểm tra và sai)
```
┌───────────────────────────────────┐
│█ ÔnNhanh                    (NA) █│ 44px
├───────────────────────────────────┤
│ Câu 3/40      0:42:15   [▦ Điều hướng]│ thanh dính, nền trắng
├───────────────────────────────────┤
│ Câu hỏi 3 · Sai · Đạt 0,00 trên   │ InfoBox dạng dải ngang
│ 1,00 · ⚑ Đặt cờ                   │
│┌─────────────────────────────────┐│
││ Nội dung cơ bản của sứ mệnh …   ││ khung #E7F3F5
││ Chọn một:                       ││
││ ○ a. Lật đổ chế độ phong kiến   ││ dòng ≥ 48px
││ ○ b. Xoá bỏ chế độ TBCN…    ✓   ││ nền #ECFDF3
││ ● c. Phát triển KT thị trường ✗ ││ nền #FEF2F2
││ ○ d. Thực hiện cải cách RĐ      ││
│└─────────────────────────────────┘│
│┌─────────────────────────────────┐│
││✗ Câu trả lời của bạn chưa đúng. ││ hộp đỏ nhạt
││ Câu trả lời đúng là: b. Xoá bỏ… ││
│└─────────────────────────────────┘│
│ Câu số 12 trong file gốc · Chương 2│ 13px muted
├───────────────────────────────────┤
│ [ Trang trước ]  [ Trang tiếp ]   │ dính đáy, mỗi nút 1/2, cao 48px
└───────────────────────────────────┘
Bấm "Điều hướng" → Sheet từ dưới lên: tiêu đề "Điều hướng bài thi", lưới 6 cột (ô 44px),
nửa dưới ô: xanh = đúng, đỏ = sai, xám = đã trả lời chưa kiểm tra; link "Kết thúc bài làm…".
```

### A.3 Tóm tắt bài làm (desktop)
```
 Trang chủ / … / Lượt làm bài 3 / Tóm tắt
 Thi thử Chương 1 – 2 · Chủ nghĩa xã hội khoa học
 Tóm tắt bài làm                                                     (H2 20px)
 ┌──────────────┬───────────────────────┐                ┌ Điều hướng bài thi ┐
 │ Câu hỏi      │ Trạng thái            │                │ (giữ nguyên lưới)  │
 ├──────────────┼───────────────────────┤                └────────────────────┘
 │ 1            │ Đã trả lời            │
 │ 2            │ Đã trả lời            │
 │ 3            │ Chưa trả lời  (đỏ)    │
 │ 4 ⚑          │ Đã trả lời            │
 │ …            │ …                     │
 └──────────────┴───────────────────────┘
              [ Quay lại bài làm ]
           Thời gian còn lại 0:12:03
   Bài làm sẽ được nộp tự động khi hết thời gian.
             [ Nộp bài và kết thúc ]   (primary)
 → AlertDialog "Xác nhận": "Sau khi nộp, bạn sẽ không thể thay đổi câu trả lời…
   Bạn còn 27 câu chưa trả lời. 2 câu đang đặt cờ."   [Hủy] [Nộp bài và kết thúc]
```

### A.4 Xem lại bài làm (desktop)
```
 ┌──────────────────────┬──────────────────────────────────────────────┐  ┌ Điều hướng bài thi ┐
 │      Bắt đầu vào lúc │ Thứ Ba, 3 tháng 11 2026, 15:00               │  │ ô xanh = đúng      │
 │           Trạng thái │ Đã xong                                      │  │ ô đỏ = sai         │
 │         Kết thúc lúc │ Thứ Ba, 3 tháng 11 2026, 15:38               │  │ ô trống = bỏ trống │
 │  Thời gian thực hiện │ 38 phút 12 giây                              │  │ Kết thúc xem lại   │
 │                 Điểm │ 32,00/40,00                                  │  └────────────────────┘
 │     Điểm (thang 10)  │ 8,00 trên 10,00 (80%)                        │
 │            Nhận xét  │ Rất tốt! Bạn đã nắm chắc phần này.           │
 └──────────────────────┴──────────────────────────────────────────────┘
 [Tất cả] [Chỉ câu sai] [Chỉ câu đặt cờ] [Chỉ câu chưa trả lời]

 ┌───────────────┐ ┌───────────────────────────────────────────┐
 │ Câu hỏi 7     │ │ Tác phẩm nào đánh dấu sự ra đời …         │
 │ Sai           │ │ Chọn một:                                 │
 │ Đạt 0,00 trên │ │ ○ a. Hệ tư tưởng Đức                      │
 │ 1,00          │ │ ○ b. Tuyên ngôn của Đảng Cộng sản   ✓     │ ← nền xanh nhạt
 │ ⚑ Báo lỗi /   │ │ ● c. Tư bản                         ✗     │ ← nền đỏ nhạt
 │   Sửa câu     │ │ ○ d. Chống Đuyrinh                        │
 └───────────────┘ ├───────────────────────────────────────────┤
                   │ Câu trả lời đúng là: b. Tuyên ngôn của    │ ← hộp vàng #FCEFDC
                   │ Đảng Cộng sản · Câu số 12 trong file gốc  │
                   └───────────────────────────────────────────┘
 …
 [ Làm lại các câu sai ]  [ Làm lượt mới ]  Về bộ đề
```

### A.5 Trang bộ đề (desktop, rút gọn)
```
 Trang chủ / Bộ đề của tôi / Chủ nghĩa xã hội khoa học
 Chủ nghĩa xã hội khoa học                                (H1)
 Chủ nghĩa xã hội khoa học · 250 câu · 6 chương
 ┌ Bắt đầu làm bài ───────────────────────────────────────────────────────┐
 │ ┌ hộp vàng: Bạn có một lượt làm bài chưa hoàn thành (Thi thử…, câu 7/40)│
 │ │ [Tiếp tục lượt làm bài]  Bỏ lượt này                                  │
 │ [Luyện tập] [Thi thử] [Ôn câu sai (18)] [Câu đã đặt cờ (6)]             │
 └────────────────────────────────────────────────────────────────────────┘
 ┌ Các chương ────────────────────────────────────────────────────────────┐
 │ Chương | Số câu | Đã làm | Tỉ lệ đúng | [Luyện tập]                      │
 └────────────────────────────────────────────────────────────────────────┘
 ┌ Tóm tắt các lượt làm bài trước ────────────────────────────────────────┐
 │ Lượt | Loại | Trạng thái | Điểm / 10,00 | Xem lại                        │
 │ 3    | Thi thử | Đã xong · Đã nộp Thứ Ba, 3 tháng 11 2026, 15:38 | 8,00 | Xem lại │
 └────────────────────────────────────────────────────────────────────────┘
 Điểm cao nhất: 8,50 / 10,00
```

---

## Nhật ký tiến độ
- **2026-11-03 · Bước R0**:
  - Đã checkout nhánh `feat/lms-ui`.
  - Đã kiểm tra test suites: `pnpm test` (358/358 passed), `pnpm typecheck` (0 errors), `pnpm lint` (0 errors).
  - Đã chạy dev app, đăng nhập tài khoản test, import dữ liệu và chụp 8 ảnh baseline màn hình cũ (desktop 1280x800 & mobile 375x812) lưu tại `docs/screenshots/baseline/`.
  - Đã khảo sát 9 tiêu chí từ code thật và lập báo cáo chi tiết `docs/lms-ui-audit.md`.
- **2026-11-03 · Bước R1**:
  - Đã tạo `src/styles/lms.css` định nghĩa toàn bộ design tokens mục 4.2 và override biến shadcn gói trong class `.lms`.
  - Đã cấu hình font `Noto_Sans` (biến `--font-lms`) trong `src/app/layout.tsx`.
  - Đã tạo từ điển chuỗi giao diện chuẩn LMS `src/lib/i18n/vi.ts` kèm unit test `src/lib/i18n/vi.test.ts`.
  - Đã xây dựng 5 component LMS dùng chung: `Block`, `LmsButton`, `Breadcrumb`, `LmsTable`, `LmsHeader`.
  - Đã tạo trang demo tạm `/dev/lms` và chụp ảnh màn hình so sánh (1280x800 & 375x812), kiểm tra xác nhận giao diện cũ (login/dashboard) không bị đổi style ngoài ý muốn.
  - Bộ test: 28/28 test files passed (364 tests), lint clean, typecheck clean, build clean.
- **2026-11-03 · Bước R2**:
  - Đã cập nhật schema additive cho `study_sessions` và `session_answers`, sinh migration `drizzle/0002_dear_makkari.sql` và chạy `pnpm db:migrate` trên DB dev (PGlite).
  - Đã viết và chạy script backfill `scripts/backfill-lms.ts` (idempotent) cập nhật dữ liệu lịch sử.
  - Đã xây dựng bộ hàm thuần `src/lib/attempt/pure.ts` và unit test `src/lib/attempt/pure.test.ts`.
  - Đã xây dựng service `src/lib/services/attempt-service.ts`, queries `src/lib/queries/attempt.ts` và actions `src/actions/attempt.ts`. Đã viết 6 integration tests trong `src/lib/services/attempt-service.test.ts` (kiểm tra an toàn bảo mật không lộ đáp án khi đang thi, khởi tạo dense slots, tính toán thang 10, idempotent).
  - Bộ test: 30/30 test files passed (381 tests), lint 0 errors, typecheck 0 errors, build thành công.

## Ghi chú phát sinh
- Đã phát hiện trong `StudyClient` hiện tại chưa dùng Zustand store mà đang dùng React `useState` cục bộ cùng class `AnswerQueue` lưu vào `localStorage`. Khi sang các bước tiếp theo, có thể xây dựng Zustand store riêng cho màn LMS hoặc tích hợp mượt mà với `AnswerQueue`.
- Hành động sửa nhanh đáp án hiện đang được gọi là `quickFixQuestion` trong `src/actions/report.ts` (gọi service `quickFixAnswer`), không nằm trực tiếp trong `deck` hay `study` action.
- Trong `getSessionView` hiện tại, đáp án đúng (`correctKeys`) đang được gửi về client ngay từ đầu khi ở chế độ `practice`. Ở bước R2/R3, hàm `getAttemptPage` mới sẽ chỉ gửi `correctKeys` cho các câu đã bấm `Kiểm tra` (`checked = true`) để tránh lộ đáp án.
