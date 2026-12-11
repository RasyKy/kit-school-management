import { created, list, noStore, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { createUserSchema, listUsersQuerySchema } from '@/modules/platform/schemas';
import { createUser, listUsers } from '@/modules/platform/service';

export const dynamic = 'force-dynamic';

// GET /api/v1/users: list, filter and search users.
export const GET = withErrors(async (req) => {
  await requirePermission(req, 'users.manage');
  const query = listUsersQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const { data, ...meta } = await listUsers(query);
  return list(data, meta);
});

// POST /api/v1/users: create a user with a temporary password (shown once).
export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'users.manage');
  const input = createUserSchema.parse(await req.json().catch(() => ({})));
  return noStore(created(await createUser(session, input)));
});
