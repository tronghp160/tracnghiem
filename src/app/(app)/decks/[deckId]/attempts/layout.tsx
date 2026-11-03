import { requireUser, isAdminUser } from '@/lib/session';
import { LmsHeader } from '@/components/lms/lms-header';

export default async function AttemptsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  return (
    <div className="lms-attempt-screen lms min-h-screen bg-[var(--lms-page)] font-sans text-[var(--lms-text)] antialiased">
      <LmsHeader
        user={{
          name: user.name,
          email: user.email,
          isAdmin: isAdminUser(user),
        }}
      />
      <main className="mx-auto w-full max-w-[1280px] px-3 py-4 sm:px-4 sm:py-6">
        {children}
      </main>
    </div>
  );
}
