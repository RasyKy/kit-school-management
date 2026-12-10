import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { safeNextPath } from '@/lib/safe-redirect';
import { LoginForm } from './login-form';

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams;
  const destination = safeNextPath(next);

  // Already signed in: skip the form. This is a real session check (the proxy only sees the cookie).
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect(destination);

  return <LoginForm next={destination} />;
}
