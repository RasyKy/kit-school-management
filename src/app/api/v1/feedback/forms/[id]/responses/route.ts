import { created, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { submitFeedbackSchema } from '@/modules/feedback/schemas';
import { submitFeedback } from '@/modules/feedback/service';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// POST /api/v1/feedback/forms/{id}/responses (FBK-04, FBK-05, FBK-06): submit anonymously.
// ANONYMITY: never log the body, the answers, the student or the request here (docs/auth.md section 5).
export const POST = withErrors<Context>(async (req, ctx) => {
  const session = await requirePermission(req, 'feedback.submit');
  const { id } = await ctx.params;
  const { answers } = submitFeedbackSchema.parse(await req.json().catch(() => ({})));
  return created(await submitFeedback({ formId: id, studentId: session.userId, answers }));
});
