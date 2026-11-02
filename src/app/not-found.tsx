import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <SearchX className="size-14 text-slate-500" aria-hidden />
      <h1 className="text-2xl font-bold">Không tìm thấy trang này</h1>
      <p className="text-slate-600">Đường dẫn có thể đã sai, hoặc nội dung đã bị xoá / không thuộc về tài khoản của bạn.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild className="h-11">
          <Link href="/dashboard">Về bộ đề của tôi</Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href="/">Về trang chủ</Link>
        </Button>
      </div>
    </main>
  );
}
