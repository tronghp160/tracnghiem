import { AppHeader } from '@/components/app-header';
import { isAdminUser, requireUser } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="group flex min-h-screen flex-col group-has-[.lms-attempt-screen]:block">
      <div className="app-header-container group-has-[.lms-attempt-screen]:hidden">
        <AppHeader user={{ name: user.name, email: user.email, isAdmin: isAdminUser(user) }} />
      </div>
      <main className="app-main-container mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-3 py-5 group-has-[.lms-attempt-screen]:m-0 group-has-[.lms-attempt-screen]:flex-initial group-has-[.lms-attempt-screen]:max-w-none group-has-[.lms-attempt-screen]:p-0 sm:px-4 sm:py-8">
        {children}
      </main>
    </div>
  );
}
