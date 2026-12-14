import Image from 'next/image';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/portal/messages';

const t = messages.shell;

// The KIT logo next to the product name. `size` "lg" is the login page, "md" the sidebar, "sm" the
// phone top bar. The logo is decorative here (the name is the text), so its alt text is empty.
export function BrandMark({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const px = size === 'lg' ? 64 : size === 'md' ? 44 : 32;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <Image
        src="/kit-logo.png"
        alt=""
        width={px}
        height={px}
        priority
        className="shrink-0 rounded-full bg-card ring-2 ring-gold/70"
      />
      <div className="min-w-0 leading-tight">
        <p
          className={cn(
            'font-heading font-semibold tracking-tight',
            size === 'lg' ? 'text-2xl' : size === 'md' ? 'text-lg' : 'text-base',
          )}
        >
          {t.brandShort}
        </p>
        {size !== 'sm' ? (
          <p className="text-xs tracking-wide text-gold uppercase">{t.brandTagline}</p>
        ) : null}
      </div>
    </div>
  );
}
