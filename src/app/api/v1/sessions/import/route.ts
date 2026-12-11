import { missingFileApiError } from '@/lib/api/import-errors';
import { noStore, ok, withErrors } from '@/lib/api/respond';
import { MAX_IMPORT_BYTES } from '@/lib/import';
import { requirePermission } from '@/lib/rbac';
import { messages } from '@/modules/platform/messages';
import { importTimetable } from '@/modules/platform/timetable-import';

export const dynamic = 'force-dynamic';

// POST /api/v1/sessions/import: multipart form with `file` (.xlsx or .csv), optional `termId`
// (default: the current term) and `dryRun`. dryRun=true checks every row, including clashes, and
// saves nothing; otherwise the OK rows are saved.
export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'schedule.manage');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw missingFileApiError(messages.users.importNotMultipart);
  }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    throw missingFileApiError(messages.users.importFileRequiredApi);
  }
  if (file.size > MAX_IMPORT_BYTES) throw missingFileApiError(messages.users.importTooBig);

  const termValue = form.get('termId');
  const termId =
    typeof termValue === 'string' && termValue.trim() !== '' ? termValue.trim() : undefined;
  const dryRun = form.get('dryRun') === 'true';
  const bytes = new Uint8Array(await file.arrayBuffer());
  return noStore(
    ok(await importTimetable(session, { name: file.name, bytes }, { dryRun, termId })),
  );
});
