import { ApiError } from '@/lib/api/errors';
import { ImportFileError } from '@/lib/import';

/**
 * A file that cannot be imported at all (wrong type, wrong headers, too big, too many rows) is
 * 400 VALIDATION with the reasons under `details.fieldErrors.file`, like any other bad input.
 */
export function importFileApiError(err: ImportFileError): ApiError {
  return new ApiError('VALIDATION', err.message, {
    fieldErrors: { file: err.messages },
    formErrors: [],
  });
}

/** A request without a usable `file` part: the same 400, same place. */
export function missingFileApiError(message: string): ApiError {
  return new ApiError('VALIDATION', message, { fieldErrors: { file: [message] }, formErrors: [] });
}
