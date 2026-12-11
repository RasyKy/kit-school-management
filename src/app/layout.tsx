import type { Metadata } from 'next';
import './globals.css';
import { Geist } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  // Pages set `title` and get "Rooms | KIT School System".
  title: { default: 'KIT School System', template: '%s | KIT School System' },
  description: 'Student portal, class schedule and anonymous class feedback for KIT.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={cn('font-sans', geist.variable)}>
      <body>
        {children}
        {/* Toasts for non-blocking feedback ("Room saved"). Light only until a theme provider exists. */}
        <Toaster theme="light" />
      </body>
    </html>
  );
}
