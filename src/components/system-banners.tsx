'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, Loader2, LogOut, Megaphone, Wrench } from 'lucide-react';
import { adminStopImpersonating } from '@/actions/admin';
import { Button } from '@/components/ui/button';
import type { AnnouncementTone } from '@/lib/settings';
import { cn } from '@/lib/utils';

export function ImpersonationBanner({
  userId,
  userName,
  userEmail,
}: {
  userId: string;
  userName: string;
  userEmail: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function stop() {
    setBusy(true);
    const res = await adminStopImpersonating();
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Đã thoát chế độ đóng vai, quay lại tài khoản Admin');
    router.push(`/admin/users/${userId}`);
    router.refresh();
  }

  return (
    <div className="bg-purple-900 px-4 py-2 text-sm text-white shadow-sm" data-testid="impersonation-banner">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eye className="size-4 shrink-0 text-purple-200" aria-hidden />
          <span>
            <b>Chế độ Giám sát:</b> Bạn đang xem ứng dụng dưới tư cách <b>{userName}</b> ({userEmail})
          </span>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="h-8 bg-white text-purple-950 hover:bg-purple-100"
          disabled={busy}
          onClick={stop}
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <LogOut className="size-3.5" aria-hidden />}
          Thoát &amp; Về Quản trị
        </Button>
      </div>
    </div>
  );
}

const TONE_CLASS: Record<AnnouncementTone, string> = {
  info: 'border-blue-200 bg-blue-50 text-blue-900',
  warning: 'border-amber-300 bg-amber-50 text-amber-950',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
};

export function SystemAnnouncementBanner({
  message,
  tone = 'info',
  maintenanceMode = false,
  isAdmin = false,
}: {
  message: string;
  tone?: AnnouncementTone;
  maintenanceMode?: boolean;
  isAdmin?: boolean;
}) {
  if (!message && !(maintenanceMode && isAdmin)) return null;
  return (
    <div className="space-y-0">
      {maintenanceMode && isAdmin ? (
        <div className="border-b border-amber-300 bg-amber-100 px-4 py-1.5 text-xs font-medium text-amber-950">
          <div className="mx-auto flex max-w-[1200px] items-center gap-2">
            <Wrench className="size-3.5 shrink-0" aria-hidden />
            <span>Hệ thống đang bật Chế độ Bảo trì (chỉ Admin mới thao tác được, người dùng thường đang tạm khoá).</span>
          </div>
        </div>
      ) : null}
      {message ? (
        <div className={cn('border-b px-4 py-2 text-sm', TONE_CLASS[tone])} data-testid="system-announcement">
          <div className="mx-auto flex max-w-[1200px] items-center gap-2">
            <Megaphone className="size-4 shrink-0" aria-hidden />
            <span>{message}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
