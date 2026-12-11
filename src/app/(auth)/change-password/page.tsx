import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getValidSession } from '@/lib/session';
import { ChangePasswordForm } from './change-password-form';

// Reached by redirect from the proxy while mustChangePassword is true (PRT-03), or on purpose.
export default async function ChangePasswordPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fchange-password');

  return <ChangePasswordForm required={session.mustChangePassword} />;
}
