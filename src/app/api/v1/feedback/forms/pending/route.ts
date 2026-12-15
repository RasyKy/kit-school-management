import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { listPendingForms } from '@/modules/feedback/service';

export const dynamic = 'force-dynamic';

// GET /api/v1/feedback/forms/pending (FBK-03): open forms the student still has to answer.
export const GET = withErrors(async (req) => {
  const session = await requirePermission(req, 'feedback.submit');
  return ok(await listPendingForms(session.userId));
});
