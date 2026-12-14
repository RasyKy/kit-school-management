import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type PageHeaderProps = {
  title: string;
  description?: string;
  /** The ONE primary action of the screen (a default-variant Button). Other actions are outline or ghost. */
  action?: ReactNode;
  className?: string;
};

// Top of every page: the title, an optional sentence, and the primary action. On a phone the action
// drops under the title so nothing is squeezed. See docs/design/DESIGN.md "Page anatomy".
export function PageHeader({ title, description, action, className }: PageHeaderProps) {
  return (
    <header
      className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', className)}
      data-testid="page-header"
    >
      <div className="min-w-0 space-y-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
        <div className="h-0.5 w-12 rounded-full kit-rule" aria-hidden="true" />
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
