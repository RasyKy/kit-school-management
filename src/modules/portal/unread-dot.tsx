import { cn } from '@/lib/utils';
import { messages } from './messages';

// The "you have not opened this yet" marker (PRT-13): a green dot for the eye and the word
// "Unread" for screen readers, so the state is never carried by colour alone. The title next to it
// is also set in a heavier weight by the caller.
export function UnreadDot({ className }: { className?: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn('size-2 shrink-0 rounded-full bg-primary', className)}
        data-testid="announcement-unread"
      />
      <span className="sr-only">{messages.announcements.unread}</span>
    </>
  );
}
