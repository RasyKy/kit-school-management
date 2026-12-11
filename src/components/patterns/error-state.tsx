import { TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type ErrorStateProps = {
  title: string;
  description?: string;
  /** Usually a "Try again" button. Optional. */
  action?: ReactNode;
  className?: string;
};

// A page or panel that failed to load. role="alert" makes screen readers announce it. Never put a
// raw server message, a stack trace or request data in `description`: use a fixed sentence.
export function ErrorState({ title, description, action, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-8 text-center',
        className,
      )}
      data-testid="error-state"
    >
      <TriangleAlertIcon className="size-8 text-destructive" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium text-destructive">{title}</p>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
