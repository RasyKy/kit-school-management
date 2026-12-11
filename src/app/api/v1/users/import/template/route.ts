import { withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { buildUserImportTemplate } from '@/modules/platform/user-import';

export const dynamic = 'force-dynamic';

// GET /api/v1/users/import/template: the Excel file to fill in (header row plus an Instructions sheet).
export const GET = withErrors(async (req) => {
  await requirePermission(req, 'users.manage');
  const bytes = await buildUserImportTemplate();
  return new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="kit-users-template.xlsx"',
    },
  });
});
