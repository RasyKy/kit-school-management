import { ok, withErrors } from '@/lib/api/respond';
import { requireSession } from '@/lib/rbac';
import { getDashboard } from '@/modules/portal/service';

export const dynamic = 'force-dynamic';

// GET /api/v1/dashboard: what this user sees on their home page. Any signed-in user; the shape
// depends on their permissions (docs/openapi.yaml StudentDashboard, TeacherDashboard, AdminDashboard).
export const GET = withErrors(async (req) => {
  const session = await requireSession(req);
  return ok(await getDashboard(session));
});
