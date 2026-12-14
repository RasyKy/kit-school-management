import { LoadingState } from '@/components/patterns/loading-state';
import { messages } from '@/modules/portal/messages';

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <LoadingState label={messages.announcements.loading} />
    </main>
  );
}
