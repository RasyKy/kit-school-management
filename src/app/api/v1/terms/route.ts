import { created, ok, withErrors } from '@/lib/api/respond';
import { requirePermission, requireSession } from '@/lib/rbac';
import { createTermSchema } from '@/modules/schedule/schemas';
import { createTerm, listTerms } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

// GET /terms: any signed-in user may read the academic terms.
export const GET = withErrors(async (req) => {
  await requireSession(req);
  return ok(await listTerms());
});

// POST /terms: create a term and optionally make it current.
export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'schedule.manage');
  const input = createTermSchema.parse(await req.json().catch(() => ({})));
  return created(await createTerm(session, input));
});
