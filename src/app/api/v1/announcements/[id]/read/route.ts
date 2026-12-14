import { withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { markAnnouncementRead } from '@/modules/portal/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// POST /api/v1/announcements/{id}/read (PRT-13): the caller opened it. 204, also when repeated; 404
// when the caller is not in the audience.
export const POST = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'announcements.read');
  const { id } = await ctx.params;
  await markAnnouncementRead(session, id);
  return new Response(null, { status: 204 });
});
