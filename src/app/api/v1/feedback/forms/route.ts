import { created, ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { listFormsQuerySchema, openFormsSchema } from '@/modules/feedback/schemas';
import { listForms, openForms } from '@/modules/feedback/service';

export const dynamic = 'force-dynamic';

// GET /api/v1/feedback/forms: list the forms of a term.
export const GET = withErrors(async (req) => {
  await requirePermission(req, 'feedback.manage');
  const query = listFormsQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return ok(await listForms(query));
});

// POST /api/v1/feedback/forms: open forms for chosen sections or ALL sections of a term.
export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'feedback.manage');
  const input = openFormsSchema.parse(await req.json().catch(() => ({})));
  return created(await openForms(session, input));
});
