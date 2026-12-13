import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/feedback/messages';
import { listFormOptions } from '@/modules/feedback/service';
import { FeedbackFormsAdmin } from './feedback-forms-admin';

export const metadata: Metadata = { title: messages.forms.title };

// Feedback form administration (C-02, FBK-02). The API checks feedback.manage on every call;
// this only keeps other roles from seeing an empty admin page.
export default async function FeedbackFormsPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Ffeedback');
  if (!can(session.role, 'feedback.manage')) redirect('/dashboard');

  return <FeedbackFormsAdmin options={await listFormOptions()} />;
}
