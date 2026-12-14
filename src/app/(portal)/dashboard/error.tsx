'use client';

import { ErrorState } from '@/components/patterns/error-state';
import { Button } from '@/components/ui/button';
import { messages } from '@/modules/portal/messages';

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      <ErrorState
        title={messages.dashboard.loadError}
        action={
          <Button variant="outline" onClick={reset}>
            {messages.dashboard.retry}
          </Button>
        }
      />
    </main>
  );
}
