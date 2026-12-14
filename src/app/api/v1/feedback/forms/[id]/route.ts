import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateFormSchema } from '@/modules/feedback/schemas';
import { updateForm } from '@/modules/feedback/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// PATCH /api/v1/feedback/forms/{id}: change the title or window.
export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'feedback.manage');
  const { id } = await ctx.params;
  const input = updateFormSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateForm(session, id, input));
});
