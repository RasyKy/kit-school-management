import type { Metadata } from 'next';
import './globals.css';
import { Atkinson_Hyperlegible_Next } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';

// One typeface for everything: Atkinson Hyperlegible Next, made by the Braille Institute so that
// look-alike characters stay distinct (I l 1, O 0, b d). That matters here: student IDs (KIT26001),
// room codes (B201) and times are read all day. Variable weight 200-800, self-hosted by next/font.
// Rules and reasons: docs/design/DESIGN.md "Typography".
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  // Pages set `title` and get "Rooms | KIT School System".
  title: { default: 'KIT School System', template: '%s | KIT School System' },
  description: 'Student portal, class schedule and anonymous class feedback for KIT.',
  icons: { icon: '/kit-logo.png' },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={cn('font-sans antialiased', atkinson.variable)}>
      <body>
        {children}
        {/* Toasts for non-blocking feedback ("Room saved"). Light only until a theme provider exists. */}
        <Toaster theme="light" />
      </body>
    </html>
  );
}
