import type { ReactNode } from 'react';
import { ShellLayout } from '@/components/layout/shell-layout';

// Every portal page (dashboard, schedule, feedback, announcements) sits inside the app shell (D-01).
export default function PortalLayout({ children }: { children: ReactNode }) {
  return <ShellLayout>{children}</ShellLayout>;
}
