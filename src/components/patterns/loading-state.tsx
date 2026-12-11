import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type LoadingStateProps = {
  /** Read out by screen readers while the content loads, for example "Loading rooms". */
  label: string;
  /** How many placeholder rows to draw. */
  rows?: number;
  className?: string;
};

// Skeleton rows shown while data loads (and in loading.tsx files). The label is only for assistive tech.
export function LoadingState({ label, rows = 3, className }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('space-y-3', className)}
      data-testid="loading-state"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}
