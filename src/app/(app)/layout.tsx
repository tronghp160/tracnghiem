import { AppHeader } from '@/components/app-header';
import { isAdminUser, requireUser } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader user={{ name: user.name, email: user.email, isAdmin: isAdminUser(user) }} />
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-3 py-5 sm:px-4 sm:py-8">
        {children}
      </main>
    </div>
  );
}
