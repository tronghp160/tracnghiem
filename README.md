# ÔnNhanh — ôn trắc nghiệm từ file đề cương

Web ôn trắc nghiệm các môn chung đại học (CNXHKH, Triết, KTCT, Tư tưởng HCM, Lịch sử Đảng, Pháp luật đại cương…) từ file đề cương `.docx` có **đáp án được tô màu / highlight / in đậm / gạch chân**.

```
Đăng nhập → Tải file .docx → Web tự tách chương, tách câu, nhận diện đáp án
→ Màn hình ĐỐI CHIẾU (kiểm tra, sửa) → Xác nhận
→ Luyện tập (chấm ngay) / Thi thử (chấm cuối) → Kết quả → Ôn lại câu sai
```

File gốc được **đọc ngay trên trình duyệt** (Web Worker), không tải lên máy chủ. Hỗ trợ **.docx** (khuyên dùng) và **PDF có chữ** (thử nghiệm — xem mục 9 trong `PLAN-on-trac-nghiem.md`, "Ghi chú phát sinh" → Import PDF).

- Kế hoạch & ghi chú quyết định: [`PLAN-on-trac-nghiem.md`](./PLAN-on-trac-nghiem.md) (mục "Ghi chú phát sinh" ở cuối).
- Hướng dẫn cho người dùng cuối: trang `/huong-dan`.

## Công nghệ

Next.js 16 (App Router, Turbopack) · TypeScript strict · Tailwind CSS v4 + shadcn/ui (Radix) · Postgres (Neon) + Drizzle ORM · Better Auth · zod · zustand · jszip + @xmldom/xmldom (đọc docx, chạy được trong Web Worker) · Vitest · Playwright.

## Chạy trên máy

```bash
pnpm install
cp .env.example .env.local   # rồi sửa BETTER_AUTH_SECRET (openssl rand -base64 32) và ADMIN_EMAILS
pnpm dev                     # http://localhost:3000
```

- **Không cần cài Postgres**: khi `DATABASE_URL` để trống, app dùng **PGlite** (Postgres chạy trong tiến trình, dữ liệu ở `.data/pglite`) và tự chạy migration lúc khởi động. PGlite chỉ cho *một* tiến trình mở thư mục dữ liệu → dừng `pnpm dev` trước khi chạy `pnpm admin:promote` / `pnpm db:migrate`.
- Có `DATABASE_URL` (Neon) → dùng Neon qua driver WebSocket; chạy `pnpm db:migrate` để áp migration.
- Tài khoản có email nằm trong `ADMIN_EMAILS` sẽ tự là **admin** khi đăng ký. Với tài khoản đã có: `pnpm admin:promote email@example.com`.

## Lệnh thường dùng

| Lệnh | Việc |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | chạy dev / build / chạy bản build |
| `pnpm lint` · `pnpm typecheck` · `pnpm test` | kiểm tra (phải xanh trước khi commit) |
| `pnpm test:coverage` | test + độ phủ của parser |
| `pnpm test:e2e` | Playwright (dùng Edge/Chrome có sẵn; `E2E_BROWSER=chrome` để đổi; `E2E_DEV=1` chạy với `next dev`) |
| `pnpm fixtures` | sinh lại 18 file `.docx` mẫu + `*.expected.json` vào `fixtures/generated/` |
| `pnpm fixtures:pdf` | sinh lại các file PDF mẫu vào `fixtures/generated-pdf/` (cần font Arial trong `C:/Windows/Fonts`, hoặc đặt `PDF_FONT_DIR`) |
| `pnpm parse file.docx|file.pdf [--hint=…] [--questions]` | in tóm tắt + bảng đáp án để debug parser với file thật |
| `pnpm db:generate` | sinh migration từ `src/lib/db/schema.ts` |
| `pnpm db:migrate` | áp migration (Neon hoặc PGlite) |
| `pnpm admin:promote <email>` | cấp quyền admin |

Đặt đề cương thật vào `fixtures/real/` (đã gitignore): `pnpm test` sẽ chạy "smoke test" in tóm tắt từng file.

## Cấu trúc

```
src/lib/parser/     bộ đọc docx → chương / câu / đáp án (TS thuần, có test, dùng cả ở Worker và Node)
src/lib/workers/    Web Worker + client (comlink)
src/lib/review/     mô hình dữ liệu màn hình đối chiếu (reducers thuần, diff → patch)
src/lib/services/   nghiệp vụ phía server (deck, review, study, question, admin) — test bằng PGlite
src/actions/        Server Actions (mỏng: xác thực + gọi service)
src/components/     UI (import, review, study, deck, admin, ui = shadcn)
src/app/            routes: (public) · (app) cần đăng nhập · admin
e2e/                Playwright
```

## Triển khai lên Vercel

1. Đẩy code lên GitHub → Vercel **Add New Project** → import repo (tự nhận Next.js; `vercel.json` đặt region `sin1`).
2. Tab **Storage** → thêm **Neon (Postgres)** từ Marketplace → Vercel tự thêm `DATABASE_URL`. Nên đặt cùng vùng Singapore (`aws-ap-southeast-1`).
3. Thêm biến môi trường (Production + Preview):
   `BETTER_AUTH_SECRET` (≥ 32 ký tự), `BETTER_AUTH_URL` = `https://<domain>`, `NEXT_PUBLIC_APP_URL` = `https://<domain>`, `ADMIN_EMAILS`, và (tuỳ chọn) `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
4. Mỗi lần deploy chạy `pnpm vercel-build` = `pnpm db:migrate && next build` (migration idempotent). Muốn an toàn hơn: chạy `pnpm db:migrate` thủ công với `DATABASE_URL` production trước khi deploy.
5. Đăng ký tài khoản bằng email trong `ADMIN_EMAILS` → tự thành admin → vào `/admin`.
6. Đăng nhập Google: tạo OAuth Client ở Google Cloud Console, redirect URI `https://<domain>/api/auth/callback/google`.

Lưu ý: body request của Function tối đa ~4.5MB → import chia lô ≤ 300 câu / ~3MB mỗi lô (đã xử lý sẵn).

## Bảo mật & giới hạn

Mọi server action: kiểm tra phiên, kiểm tra quyền sở hữu, validate bằng zod; chấm điểm ở server; không lưu file gốc; không render HTML từ file. Giới hạn (chỉnh ở `/admin/settings`): số bộ đề / người, số câu / bộ đề, dung lượng file, mở / đóng đăng ký.
