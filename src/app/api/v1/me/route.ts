import { ok, withErrors } from '@/lib/api/respond';
import { requireSession } from '@/lib/rbac';
import { getMe } from '@/modules/platform/service';

export const dynamic = 'force-dynamic';

// GET /api/v1/me: the signed-in user's profile. Works while a password change is still pending.
export const GET = withErrors(async (req) => {
  const session = await requireSession(req, { allowPasswordChangePending: true });
  return ok(await getMe(session));
});
