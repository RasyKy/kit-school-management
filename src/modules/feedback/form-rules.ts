import type { components } from '@/lib/api/schema';

// Pure rules for feedback forms (no database).

export type FormStatus = components['schemas']['FeedbackFormSummary']['status'];

/** Open means `opensAt <= now < closesAt`, the same window in which submitFeedback accepts answers. */
export function formStatus(form: { opensAt: Date; closesAt: Date }, now: Date): FormStatus {
  if (now < form.opensAt) return 'scheduled';
  return now < form.closesAt ? 'open' : 'closed';
}
