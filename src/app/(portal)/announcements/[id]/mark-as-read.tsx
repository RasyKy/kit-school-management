'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

// PRT-13: an announcement counts as read once its page is open. Renders nothing; asks the server
// to mark it, then refreshes the page data so the menu count and the lists drop it. Opening the
// page again does nothing (it is already read), and repeating the request is harmless.
export function MarkAsRead({ id, read }: { id: string; read: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (read) return;
    let cancelled = false;
    void fetch(`/api/v1/announcements/${id}/read`, { method: 'POST' })
      .then((response) => {
        if (response.ok && !cancelled) router.refresh();
      })
      .catch(() => undefined); // offline: it stays unread and is marked on the next visit
    return () => {
      cancelled = true;
    };
  }, [id, read, router]);

  return null;
}
