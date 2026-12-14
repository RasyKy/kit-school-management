import { created, list, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { createAnnouncementSchema, listAnnouncementsQuerySchema } from '@/modules/portal/schemas';
import { createAnnouncement, listAnnouncements } from '@/modules/portal/service';

export const dynamic = 'force-dynamic';

// GET /api/v1/announcements: the announcements this user may read, pinned first, then newest.
export const GET = withErrors(async (req) => {
  const session = await requirePermission(req, 'announcements.read');
  const query = listAnnouncementsQuerySchema.parse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  const { data, ...meta } = await listAnnouncements(session, query);
  return list(data, meta);
});

// POST /api/v1/announcements: post one. The service applies the audience rules.
export const POST = withErrors(async (req) => {
  const session = await requirePermission(
    req,
    'announcements.post_section',
    'announcements.post_all',
  );
  const input = createAnnouncementSchema.parse(await req.json().catch(() => ({})));
  return created(await createAnnouncement(session, input));
});
