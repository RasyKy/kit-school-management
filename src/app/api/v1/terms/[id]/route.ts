import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateTermSchema } from '@/modules/schedule/schemas';
import { updateTerm } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// PATCH /terms/{id}: edit a term and optionally make it current.
export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'schedule.manage');
  const { id } = await ctx.params;
  const input = updateTermSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateTerm(session, id, input));
});
