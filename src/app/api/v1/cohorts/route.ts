import { created, ok, withErrors } from '@/lib/api/respond';
import { requirePermission, requireSession } from '@/lib/rbac';
import { createCohortSchema } from '@/modules/schedule/schemas';
import { createCohort, listCohorts } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

export const GET = withErrors(async (req) => {
  await requireSession(req);
  return ok(await listCohorts());
});

export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'schedule.manage');
  const input = createCohortSchema.parse(await req.json().catch(() => ({})));
  return created(await createCohort(session, input));
});
