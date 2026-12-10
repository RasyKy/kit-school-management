import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KIT School System',
  description: 'Student portal, class schedule and anonymous class feedback for KIT.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
