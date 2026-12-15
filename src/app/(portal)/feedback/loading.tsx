import { LoadingState } from '@/components/patterns/loading-state';
import { messages } from '@/modules/feedback/messages';

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <LoadingState label={messages.student.loading} />
    </main>
  );
}
