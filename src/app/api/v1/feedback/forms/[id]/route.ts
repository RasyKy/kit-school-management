import { ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { updateFormSchema } from '@/modules/feedback/schemas';
import { getForm, updateForm } from '@/modules/feedback/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// GET /api/v1/feedback/forms/{id} (FBK-04, FBK-06): the form and its questions. The service decides
// who may see it: admins any form, teachers their own sections, students their enrolled sections.
export const GET = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(
    req,
    'feedback.submit',
    'feedback.view_own',
    'feedback.manage',
  );
  const { id } = await ctx.params;
  return ok(await getForm(session, id));
});

// PATCH /api/v1/feedback/forms/{id}: change the title or window.
export const PATCH = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'feedback.manage');
  const { id } = await ctx.params;
  const input = updateFormSchema.parse(await req.json().catch(() => ({})));
  return ok(await updateForm(session, id, input));
});
