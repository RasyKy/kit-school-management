import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateSectionSchema } from '@/modules/schedule/schemas';
import { getSection, updateSection } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export const GET = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'timetable.view_own');
  const { id } = await ctx.params;
  return ok(await getSection(session, id));
});

export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'schedule.manage');
  const { id } = await ctx.params;
  const input = updateSectionSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateSection(session, id, input));
});
