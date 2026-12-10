// PUBLIC SURFACE of the portal module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
// Day-0 stubs return fixture data and never touch the database.
import type { components } from '@/lib/api/schema';

export type Announcement = components['schemas']['Announcement'];

// STUB: owner D replaces body in ticket D-03; signature is fixed
// Announcements visible to that user (audience rules applied), pinned first, expired hidden.
export async function getLatestAnnouncements(
  userId: string,
  limit: number,
): Promise<Announcement[]> {
  void userId;
  const fixtures: Announcement[] = [
    {
      id: 'stub-announcement-1',
      title: 'Welcome to the KIT School System',
      body: 'Your timetable and class feedback now live in one place.',
      audience: 'ALL',
      cohortId: null,
      sectionId: null,
      pinned: true,
      publishedAt: '2026-12-01T02:00:00.000Z',
      expiresAt: null,
      author: { id: 'stub-admin-1', name: 'Demo Admin' },
    },
  ];
  return fixtures.slice(0, Math.max(0, limit));
}
