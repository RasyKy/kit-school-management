import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateCohortSchema } from '@/modules/schedule/schemas';
import { updateCohort } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'schedule.manage');
  const { id } = await ctx.params;
  const input = updateCohortSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateCohort(session, id, input));
});
