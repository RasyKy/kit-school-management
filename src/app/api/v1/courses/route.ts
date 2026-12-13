import { created, ok, withErrors } from '@/lib/api/respond';
import { requirePermission, requireSession } from '@/lib/rbac';
import { createCourseSchema, listCoursesQuerySchema } from '@/modules/schedule/schemas';
import { createCourse, listCourses } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

export const GET = withErrors(async (req) => {
  await requireSession(req);
  const query = listCoursesQuerySchema.parse(
    Object.fromEntries(new URL(req.url).searchParams.entries()),
  );
  return ok(await listCourses(query));
});

export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'schedule.manage');
  const input = createCourseSchema.parse(await req.json().catch(() => ({})));
  return created(await createCourse(session, input));
});
