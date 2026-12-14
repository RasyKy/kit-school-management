import type { ReactNode } from 'react';
import { ShellLayout } from '@/components/layout/shell-layout';

// Every admin page sits inside the app shell (D-01).
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <ShellLayout>{children}</ShellLayout>;
}
