import { Wrench } from 'lucide-react';
import { AppHeader } from '@/components/app-header';
import { IosPwaInstallHint, MobileBottomNav } from '@/components/mobile-bottom-nav';
import { ImpersonationBanner, SystemAnnouncementBanner } from '@/components/system-banners';
import { getSession, isAdminUser, requireUser } from '@/lib/session';
import { getAllSettings } from '@/lib/settings';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [fullSession, settings] = await Promise.all([getSession(), getAllSettings()]);
  const impersonatedBy = (fullSession?.session as { impersonatedBy?: string | null } | undefined)?.impersonatedBy;
  const isAdmin = isAdminUser(user) || Boolean(impersonatedBy);

  if (settings.maintenance_mode && !isAdmin) {
    return (
      <div className="flex min-h-screen flex-col">
        <AppHeader user={{ name: user.name, email: user.email, isAdmin: false }} />
        <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center px-4 py-12 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <Wrench className="size-7" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold">Hệ thống đang bảo trì</h1>
          <p className="mt-2 text-slate-600">
            {settings.announcement_banner ||
              'ÔnNhanh đang tạm dừng vài phút để nâng cấp hệ thống. Dữ liệu học tập của bạn hoàn toàn an toàn, vui lòng quay lại sau ít phút nhé!'}
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="group flex min-h-screen flex-col group-has-[.lms-attempt-screen]:block">
      {impersonatedBy ? (
        <ImpersonationBanner userId={user.id} userName={user.name} userEmail={user.email} />
      ) : null}
      <div className="app-header-container group-has-[.lms-attempt-screen]:hidden">
        <AppHeader user={{ name: user.name, email: user.email, isAdmin: isAdminUser(user) }} />
        <IosPwaInstallHint />
        <SystemAnnouncementBanner
          message={settings.announcement_banner}
          tone={settings.announcement_tone}
          maintenanceMode={settings.maintenance_mode}
          isAdmin={isAdmin}
        />
      </div>
      <main className="app-main-container mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-3 py-4 pb-20 group-has-[.lms-attempt-screen]:m-0 group-has-[.lms-attempt-screen]:flex-initial group-has-[.lms-attempt-screen]:max-w-none group-has-[.lms-attempt-screen]:p-0 sm:px-4 sm:py-8 md:pb-8">
        {children}
      </main>
      <div className="app-bottom-nav-container group-has-[.lms-attempt-screen]:hidden">
        <MobileBottomNav isAdmin={isAdminUser(user)} />
      </div>
    </div>
  );
}
