import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { enrollStudentsSchema } from '@/modules/schedule/schemas';
import { enrollStudents } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export const POST = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'schedule.manage');
  const { id } = await ctx.params;
  const input = enrollStudentsSchema.parse(await req.json().catch(() => ({})));
  return ok(await enrollStudents(session, id, input));
});
