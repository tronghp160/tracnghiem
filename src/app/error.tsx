'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center" role="alert">
      <TriangleAlert className="size-14 text-amber-500" aria-hidden />
      <h1 className="text-2xl font-bold">Có lỗi xảy ra</h1>
      <p className="text-slate-600">Xin lỗi, trang này gặp sự cố. Bạn thử tải lại nhé — dữ liệu đã lưu của bạn vẫn an toàn.</p>
      {error.digest ? <p className="text-xs text-slate-500">Mã lỗi: {error.digest}</p> : null}
      <div className="flex flex-wrap justify-center gap-2">
        <Button className="h-11" onClick={reset}>
          Thử lại
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href="/dashboard">Về bộ đề của tôi</Link>
        </Button>
      </div>
    </main>
  );
}
