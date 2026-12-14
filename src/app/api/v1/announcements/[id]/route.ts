import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateAnnouncementSchema } from '@/modules/portal/schemas';
import { deleteAnnouncement, getAnnouncement, updateAnnouncement } from '@/modules/portal/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// GET /api/v1/announcements/{id}: 404 when the caller is not in the audience.
export const GET = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'announcements.read');
  const { id } = await ctx.params;
  return ok(await getAnnouncement(session, id));
});

// PATCH: the author, or whoever holds announcements.post_all (PRT-08). Others get 403.
export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(
    req,
    'announcements.post_section',
    'announcements.post_all',
  );
  const { id } = await ctx.params;
  const body = updateAnnouncementSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateAnnouncement(session, id, body));
});

// DELETE: same rule as PATCH.
export const DELETE = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(
    req,
    'announcements.post_section',
    'announcements.post_all',
  );
  const { id } = await ctx.params;
  await deleteAnnouncement(session, id);
  return new Response(null, { status: 204 });
});
