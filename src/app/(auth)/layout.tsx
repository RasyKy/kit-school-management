import Image from 'next/image';
import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { messages } from '@/modules/platform/messages';

const t = messages.brand;

// Sign-in, sign-out and change-password pages. From `lg`: the KIT green panel on the left and the
// form on the right. On a phone: the logo above the form. The logo is decorative next to the
// school's name, so its alt text is empty.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative isolate hidden overflow-hidden bg-brand kit-glow p-12 text-brand-foreground lg:flex lg:flex-col lg:justify-between">
        <Image
          src="/kit-logo.png"
          alt=""
          width={520}
          height={520}
          className="pointer-events-none absolute -right-40 -bottom-40 -z-10 rounded-full opacity-10"
        />
        <div className="flex items-center gap-4">
          <Image
            src="/kit-logo.png"
            alt=""
            width={64}
            height={64}
            priority
            className="rounded-full bg-card ring-2 ring-gold/70"
          />
          <div>
            <p className="font-heading text-2xl font-semibold">{t.product}</p>
            <p className="text-xs tracking-widest text-gold uppercase">{t.school}</p>
          </div>
        </div>
        <div className="max-w-md space-y-6">
          <p className="font-heading text-4xl leading-tight font-semibold tracking-tight">
            {t.headline}
          </p>
          <div className="h-0.5 w-20 rounded-full kit-rule" aria-hidden="true" />
          <ul className="space-y-3 text-brand-muted-foreground">
            {t.points.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span className="flex size-6 items-center justify-center rounded-full bg-gold text-gold-foreground">
                  <CheckIcon className="size-3.5" aria-hidden="true" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-brand-muted-foreground">{t.copyright}</p>
      </aside>

      <main className="flex items-center justify-center bg-background p-4 sm:p-8">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex flex-col items-center gap-3 text-center lg:hidden">
            <Image
              src="/kit-logo.png"
              alt=""
              width={72}
              height={72}
              priority
              className="rounded-full ring-2 ring-gold/70"
            />
            <div>
              <p className="font-heading text-xl font-semibold">{t.product}</p>
              <p className="text-xs tracking-widest text-muted-foreground uppercase">{t.school}</p>
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
