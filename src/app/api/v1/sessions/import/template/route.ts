import { withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { buildSessionImportTemplate } from '@/modules/platform/timetable-import';

export const dynamic = 'force-dynamic';

// GET /api/v1/sessions/import/template: the Excel file to fill in (header row plus an Instructions sheet).
export const GET = withErrors(async (req) => {
  await requirePermission(req, 'schedule.manage');
  const bytes = await buildSessionImportTemplate();
  return new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="kit-timetable-template.xlsx"',
    },
  });
});
