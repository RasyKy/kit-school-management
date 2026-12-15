'use client';

import { ErrorState } from '@/components/patterns/error-state';
import { Button } from '@/components/ui/button';
import { messages } from '@/modules/feedback/messages';

export default function FeedbackError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <ErrorState
        title={messages.student.loadError}
        description={messages.student.loadErrorDescription}
        action={
          <Button variant="outline" onClick={reset}>
            {messages.student.retry}
          </Button>
        }
      />
    </main>
  );
}
