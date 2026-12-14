import Image from 'next/image';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/portal/messages';

const t = messages.shell;

// The KIT logo next to the product name, on one line: the sidebar, the phone top bar and the phone
// menu. The logo is decorative here (the name is the text), so its alt text is empty.
export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <Image
        src="/kit-logo.png"
        alt=""
        width={32}
        height={32}
        priority
        className="size-8 shrink-0 rounded-full ring-1 ring-border"
      />
      <p className="truncate text-base font-semibold tracking-tight text-foreground">
        {t.brandShort}
      </p>
    </div>
  );
}
