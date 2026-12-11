import { noStore, ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { resetUserPassword } from '@/modules/platform/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// POST /api/v1/users/{id}/reset-password: new temporary password (shown once), sessions revoked.
export const POST = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'users.manage');
  const { id } = await ctx.params;
  return noStore(ok(await resetUserPassword(session, id)));
});
