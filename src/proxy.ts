import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

// Optimistic check only: redirect early when there is no session cookie at all.
// The real authorisation check always happens in server components / server actions.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL('/login', request.url);
  url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/import/:path*',
    '/decks/:path*',
    '/settings/:path*',
    '/reports/:path*',
    '/admin/:path*',
  ],
};
