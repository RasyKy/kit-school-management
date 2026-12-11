'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { authClient } from '@/lib/auth-client';
import { messages } from '@/modules/platform/messages';

// Visiting /logout signs the user out and sends them to /login. The app shell just links here.
export default function LogoutPage() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    authClient
      .signOut()
      .catch(() => undefined) // even if the call fails, leave: the session cookie is gone or expires
      .finally(() => {
        if (cancelled) return;
        // replace() so "back" does not return to /logout, refresh() so no stale server data stays.
        router.replace('/login');
        router.refresh();
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <p
      className="text-center text-sm text-muted-foreground"
      role="status"
      data-testid="logout-status"
    >
      {messages.auth.logoutPending}
    </p>
  );
}
