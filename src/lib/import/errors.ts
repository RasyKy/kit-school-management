/**
 * The file as a whole cannot be imported: wrong type, too big, too many rows, wrong or missing
 * headers. Row problems are not errors, they are `error` rows in the result. A route turns this
 * into 400 VALIDATION with `details.fieldErrors.file = messages`.
 */
export class ImportFileError extends Error {
  readonly messages: string[];

  constructor(messages: string | string[]) {
    const list = Array.isArray(messages) ? messages : [messages];
    super(list.join(' '));
    this.name = 'ImportFileError';
    this.messages = list;
  }
}
