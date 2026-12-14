'use client';

import { ErrorState } from '@/components/patterns/error-state';
import { Button } from '@/components/ui/button';
import { messages } from '@/modules/portal/messages';

export default function AnnouncementsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <ErrorState
        title={messages.announcements.loadError}
        action={
          <Button variant="outline" onClick={reset}>
            {messages.announcements.back}
          </Button>
        }
      />
    </main>
  );
}
