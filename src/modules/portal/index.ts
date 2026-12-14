// PUBLIC SURFACE of the portal module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
// Day-0 stubs return fixture data and never touch the database.
import type { components } from '@/lib/api/schema';
import { latestAnnouncementsFor } from './service';

export type Announcement = components['schemas']['Announcement'];

// Announcements visible to that user (audience rules applied), pinned first, expired hidden.
// Real since D-03. Never throws for an unknown or deactivated user: they simply see none.
export async function getLatestAnnouncements(
  userId: string,
  limit: number,
): Promise<Announcement[]> {
  return latestAnnouncementsFor(userId, limit);
}
