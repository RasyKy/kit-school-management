import type { Metadata } from 'next';
import './globals.css';
import { Inter } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';

// One typeface for everything: Inter, a plain, widely used screen font with a normal zero. Variable
// weight, self-hosted by next/font (no package). Rules and sizes: docs/design/DESIGN.md "Typography".
const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  // Pages set `title` and get "Rooms | KIT School System".
  title: { default: 'KIT School System', template: '%s | KIT School System' },
  description: 'Student portal, class schedule and anonymous class feedback for KIT.',
  icons: { icon: '/kit-logo.png' },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={cn('font-sans antialiased', inter.variable)}>
      <body>
        {children}
        {/* Toasts for non-blocking feedback ("Room saved"). Light only until a theme provider exists. */}
        <Toaster theme="light" />
      </body>
    </html>
  );
}
