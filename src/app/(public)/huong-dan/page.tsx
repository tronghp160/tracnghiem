import type { Metadata } from 'next';
import Link from 'next/link';
import { FileWarning, ListChecks, Palette, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Hướng dẫn chuẩn bị đề cương',
  description:
    'Đề cương cần có dạng nào để ÔnNhanh đọc đúng: cách đánh số câu, cách đánh dấu đáp án, mẹo xử lý file .doc, .pdf và font cũ.',
};

const marks = [
  { name: 'Tô nền (bút dạ quang / highlight)', note: 'Phổ biến nhất. Tô cả phương án hoặc chỉ chữ cái đầu.' },
  { name: 'Tô màu nền đoạn văn hoặc ô trong bảng', note: 'Dùng Shading / Borders and Shading.' },
  { name: 'Đổi màu chữ', note: 'Ví dụ đáp án đúng màu đỏ hoặc xanh.' },
  { name: 'In đậm, gạch chân hoặc in nghiêng', note: 'Chỉ cần đáp án đúng khác các phương án còn lại.' },
  { name: 'Ký hiệu * hoặc ✓ trước / sau phương án', note: 'Ví dụ *B. Hà Nội hoặc B. Hà Nội ✓.' },
  { name: 'Dòng "Đáp án: B" dưới mỗi câu', note: 'Không cần tô màu.' },
  { name: 'Bảng đáp án cuối chương', note: 'Ví dụ "Đáp án chương 1: 1-A 2-C 3-B …".' },
];

function Section({ icon: Icon, title, children }: { icon: typeof ListChecks; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border bg-white p-5">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <Icon className="size-6 text-blue-600" aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

export default function GuidePage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold">Chuẩn bị đề cương để ÔnNhanh đọc đúng</h1>
        <p className="mt-2 text-slate-600">
          Chỉ mất vài phút. Dù file của bạn hơi khác, ÔnNhanh luôn cho bạn đối chiếu và sửa trước khi học — nên đừng lo.
        </p>
      </div>

      <Section icon={ListChecks} title="1. Đề cương nên có dạng như thế nào?">
        <p>Mỗi câu bắt đầu bằng &quot;Câu 1&quot;, tiếp theo là các phương án A, B, C, D. Tiêu đề chương là một dòng riêng.</p>
        <div className="rounded-xl border bg-slate-50 p-4 font-mono text-sm leading-relaxed" aria-label="Ví dụ đề cương">
          <p className="font-bold">Chương 1: Nhập môn chủ nghĩa xã hội khoa học</p>
          <p>Câu 1: Chủ nghĩa xã hội khoa học là một bộ phận của chủ nghĩa nào?</p>
          <p>A. Chủ nghĩa duy tâm</p>
          <p>
            <span className="bg-yellow-300">B. Chủ nghĩa Mác – Lênin</span>
            <span className="ml-2 font-sans text-xs text-slate-600">← đáp án đúng được tô vàng</span>
          </p>
          <p>C. Chủ nghĩa duy vật cũ</p>
          <p>D. Chủ nghĩa thực dụng</p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>
            Dùng <b>file Word (.docx)</b>. Số câu, số chương trong file sẽ được giữ nguyên để bạn dễ đối chiếu.
          </li>
          <li>Các phương án có thể nằm trên nhiều dòng hoặc cùng một dòng (ngăn bằng Tab hoặc nhiều dấu cách).</li>
          <li>Đánh số tự động của Word (Câu 1, A., B., …) và bảng (STT | Câu hỏi | A | B | C | D) đều đọc được.</li>
        </ul>
      </Section>

      <Section icon={Palette} title="2. Đáp án đúng được đánh dấu thế nào?">
        <p>ÔnNhanh tự phát hiện cách bạn đánh dấu. Các kiểu được hỗ trợ:</p>
        <ul className="space-y-2">
          {marks.map((m) => (
            <li key={m.name} className="rounded-lg bg-slate-50 p-3">
              <span className="font-medium">{m.name}</span>
              <span className="block text-sm text-slate-600">{m.note}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-600">
          Nếu web nhận sai kiểu đánh dấu, ở bước tóm tắt bạn có thể chọn tay: &quot;Đáp án không đúng kiểu này?&quot; → chọn cách đánh dấu đúng.
        </p>
      </Section>

      <Section icon={FileWarning} title="3. Mẹo xử lý các loại file khác">
        <dl className="space-y-3">
          <div>
            <dt className="font-medium">File .doc (Word cũ)</dt>
            <dd className="text-slate-700">Mở bằng Word → <b>Lưu thành (Save As)</b> → chọn định dạng <b>Word Document (.docx)</b>.</dd>
          </div>
          <div>
            <dt className="font-medium">File PDF (thử nghiệm)</dt>
            <dd className="text-slate-700">
              Đọc được PDF có chữ (xuất từ Word, Google Docs…): ÔnNhanh nhận diện đáp án tô nền, đổi màu chữ, in đậm, gạch chân hoặc được đánh dấu bằng chú thích Highlight.
              Vì PDF không giữ cấu trúc như Word nên độ chính xác thấp hơn — hãy kiểm tra kỹ ở bước đối chiếu, hoặc dùng bản <b>.docx</b> nếu còn file gốc.
              PDF dạng <b>ảnh chụp / bản scan</b> và PDF đặt mật khẩu thì chưa đọc được.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Chữ bị lỗi, hiện ký tự lạ (font cũ TCVN3 / VNI)</dt>
            <dd className="text-slate-700">
              Mở file trong Word, bôi đen toàn bộ, dùng <b>Unikey → Công cụ (Ctrl+Shift+F6)</b> để chuyển mã sang <b>Unicode</b>, rồi tải lại.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Chỉ có ảnh chụp đề cương</dt>
            <dd className="text-slate-700">ÔnNhanh chưa đọc được ảnh. Hãy dùng bản Word hoặc gõ / dán văn bản vào tab &quot;Dán văn bản&quot;.</dd>
          </div>
        </dl>
      </Section>

      <Section icon={ShieldCheck} title="4. File của tôi có bị tải lên máy chủ không?">
        <p className="text-slate-700">
          <b>Không.</b> File Word được đọc ngay trên trình duyệt của bạn. Máy chủ chỉ lưu kết quả đã đọc (nội dung câu hỏi và đáp án) để bạn học ở mọi thiết bị.
        </p>
      </Section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="h-12 text-base">
          <Link href="/import">Tải đề cương của tôi</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 text-base">
          <Link href="/dashboard">Về bộ đề của tôi</Link>
        </Button>
      </div>
    </div>
  );
}
