import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateUserSchema } from '@/modules/platform/schemas';
import { getUser, updateUser } from '@/modules/platform/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// GET /api/v1/users/{id}
export const GET = withErrors<Context>(async (req, ctx) => {
  await requirePermission(req, 'users.manage');
  const { id } = await ctx.params;
  return ok(await getUser(id));
});

// PATCH /api/v1/users/{id}: edit, change role, deactivate or reactivate.
export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'users.manage');
  const { id } = await ctx.params;
  const input = updateUserSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateUser(session, id, input));
});
