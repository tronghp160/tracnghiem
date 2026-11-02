import Link from 'next/link';
import { FileSearch, FileUp, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';

const steps = [
  { icon: FileUp, title: 'Tải file đề cương', desc: 'File Word (.docx) có đáp án được tô màu.' },
  { icon: FileSearch, title: 'Đối chiếu nhanh', desc: 'Kiểm tra web đọc đúng câu hỏi và đáp án.' },
  { icon: GraduationCap, title: 'Luyện tập & thi thử', desc: 'Làm theo chương, ôn lại câu sai.' },
];

export function EmptyDashboard() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center rounded-2xl border border-dashed bg-white px-5 py-10 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <FileUp className="size-8" aria-hidden />
      </div>
      <h2 className="text-xl font-bold">Bạn chưa có bộ đề nào</h2>
      <p className="mt-1 max-w-md text-slate-600">
        Chỉ cần ba bước để bắt đầu ôn trắc nghiệm từ file đề cương của bạn.
      </p>
      <ol className="mt-6 grid w-full gap-3 text-left sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="rounded-xl bg-slate-50 p-4">
            <div className="mb-2 flex items-center gap-2 text-blue-600">
              <s.icon className="size-5" aria-hidden />
              <span className="text-xs font-semibold uppercase">Bước {i + 1}</span>
            </div>
            <div className="font-semibold">{s.title}</div>
            <div className="text-sm text-slate-600">{s.desc}</div>
          </li>
        ))}
      </ol>
      <Button asChild size="lg" className="mt-7 h-12 px-6 text-base">
        <Link href="/import">Tải đề cương đầu tiên</Link>
      </Button>
      <Link href="/huong-dan" className="mt-3 text-sm text-blue-600 hover:underline">
        Đề cương cần có dạng như thế nào?
      </Link>
    </div>
  );
}
