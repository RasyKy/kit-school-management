import { ApiError } from '@/lib/api/errors';
import { noStore, ok, withErrors } from '@/lib/api/respond';
import { MAX_IMPORT_BYTES } from '@/lib/import';
import { requirePermission } from '@/lib/rbac';
import { messages } from '@/modules/platform/messages';
import { importUsers } from '@/modules/platform/user-import';

export const dynamic = 'force-dynamic';

function fileProblem(message: string): ApiError {
  return new ApiError('VALIDATION', message, { fieldErrors: { file: [message] }, formErrors: [] });
}

// POST /api/v1/users/import: multipart form with `file` (.xlsx or .csv) and `dryRun`.
// dryRun=true checks every row and saves nothing; otherwise the OK rows are created. The answer
// can contain temporary passwords, so it is never cached.
export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'users.manage');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw fileProblem(messages.users.importNotMultipart);
  }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0)
    throw fileProblem(messages.users.importFileRequiredApi);
  if (file.size > MAX_IMPORT_BYTES) throw fileProblem(messages.users.importTooBig);

  const dryRun = form.get('dryRun') === 'true';
  const bytes = new Uint8Array(await file.arrayBuffer());
  return noStore(ok(await importUsers(session, { name: file.name, bytes }, dryRun)));
});
