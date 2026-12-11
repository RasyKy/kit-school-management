import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getValidSession } from '@/lib/session';
import { safeNextPath } from '@/lib/safe-redirect';
import { LoginForm } from './login-form';

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams;
  const destination = safeNextPath(next);

  // Already signed in: skip the form. Same check as the proxy and the API guard, so a user who is
  // deactivated or timed out sees the form instead of bouncing between /login and a protected page.
  const session = await getValidSession(await headers());
  if (session) redirect(session.mustChangePassword ? '/change-password' : destination);

  return <LoginForm next={destination} />;
}
