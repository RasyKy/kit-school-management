import { withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { unenrollStudent } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; studentId: string }> };

export const DELETE = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'schedule.manage');
  const { id, studentId } = await ctx.params;
  await unenrollStudent(session, id, studentId);
  return new Response(null, { status: 204 });
});
