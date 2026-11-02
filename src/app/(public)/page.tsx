import Link from 'next/link';
import { FileUp, ListChecks, GraduationCap, FileSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';

const steps = [
  {
    icon: FileUp,
    title: '1. Tải file đề cương',
    desc: 'Kéo thả file Word (.docx) có đáp án được tô màu, highlight, in đậm hoặc gạch chân. File được đọc ngay trên máy bạn.',
  },
  {
    icon: FileSearch,
    title: '2. Đối chiếu nhanh',
    desc: 'Web tự tách chương, tách câu và nhận diện đáp án. Bạn xem lại, sửa chỗ sai chỉ với một chạm.',
  },
  {
    icon: GraduationCap,
    title: '3. Luyện tập & thi thử',
    desc: 'Làm từng chương, chấm đúng sai ngay, thi thử có giờ, ôn lại câu sai và câu đánh dấu ★.',
  },
];

export default function LandingPage() {
  return (
    <>
      <section className="mx-auto w-full max-w-3xl px-4 pb-10 pt-14 text-center sm:pt-20">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
          <ListChecks className="size-4" aria-hidden /> Dành cho các môn chung đại học
        </p>
        <h1 className="text-3xl font-bold leading-tight sm:text-5xl">
          Biến file đề cương thành <span className="text-blue-600">bộ đề trắc nghiệm</span> trong
          vài giây
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
          CNXHKH, Triết học, Kinh tế chính trị, Tư tưởng Hồ Chí Minh, Lịch sử Đảng, Pháp luật đại
          cương… Chỉ cần file Word có đáp án được tô màu.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 px-6 text-base">
            <Link href="/register">Bắt đầu miễn phí</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
            <Link href="/login">Tôi đã có tài khoản</Link>
          </Button>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-5xl gap-4 px-4 pb-16 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.title} className="rounded-xl border bg-white p-5 shadow-sm">
            <s.icon className="mb-3 size-7 text-blue-600" aria-hidden />
            <h2 className="mb-1 text-lg font-semibold">{s.title}</h2>
            <p className="text-sm leading-relaxed text-slate-600">{s.desc}</p>
          </div>
        ))}
      </section>
    </>
  );
}
