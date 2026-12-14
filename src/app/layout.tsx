import type { Metadata } from 'next';
import './globals.css';
import { Fraunces, Geist } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });
// Display face for page titles, greetings and big numbers (`font-heading`). A warm serif with an
// academic feel, next to Geist for everything else. Loaded by next/font: no package, self-hosted.
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-display' });

export const metadata: Metadata = {
  // Pages set `title` and get "Rooms | KIT School System".
  title: { default: 'KIT School System', template: '%s | KIT School System' },
  description: 'Student portal, class schedule and anonymous class feedback for KIT.',
  icons: { icon: '/kit-logo.png' },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={cn('font-sans', geist.variable, fraunces.variable)}>
      <body>
        {children}
        {/* Toasts for non-blocking feedback ("Room saved"). Light only until a theme provider exists. */}
        <Toaster theme="light" />
      </body>
    </html>
  );
}
