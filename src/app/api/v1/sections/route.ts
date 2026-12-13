import { created, list, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { createSectionSchema, listSectionsQuerySchema } from '@/modules/schedule/schemas';
import { createSection, listSections } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

export const GET = withErrors(async (req) => {
  const session = await requirePermission(req, 'timetable.view_own');
  const query = listSectionsQuerySchema.parse(
    Object.fromEntries(new URL(req.url).searchParams.entries()),
  );
  const result = await listSections(session, query);
  return list(result.sections, {
    page: query.page,
    pageSize: query.pageSize,
    total: result.total,
  });
});

export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'schedule.manage');
  const input = createSectionSchema.parse(await req.json().catch(() => ({})));
  return created(await createSection(session, input));
});
