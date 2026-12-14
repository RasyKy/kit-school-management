import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { getAnnouncement } from '@/modules/portal/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// GET /api/v1/announcements/{id}: 404 when the caller is not in the audience.
export const GET = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'announcements.read');
  const { id } = await ctx.params;
  return ok(await getAnnouncement(session, id));
});
