import ExcelJS from 'exceljs';
import { MAX_IMPORT_ROWS, type TemplateDefinition } from './types';

// Builds the downloadable template: a sheet to fill in (header row only, dropdowns where a column has
// fixed values, a note on each header) and an Instructions sheet with what each column means and an
// example. The example lives on the Instructions sheet, not in the data sheet, so an unedited
// template can never create sample records.

const HEADER_FILL = 'FFE8EEF9';

export async function buildTemplate(def: TemplateDefinition): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'KIT School System';
  workbook.created = new Date();

  // --- the sheet people fill in (first, so it is the sheet the importer reads)
  const sheet = workbook.addWorksheet(def.sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = def.columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: Math.max(16, c.header.length + 6, ...(c.options ?? []).map((o) => o.length + 4)),
  }));
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.alignment = { vertical: 'middle' };
  def.columns.forEach((c, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
    cell.border = { bottom: { style: 'thin' } };
    cell.note = `${c.required ? 'Required' : 'Optional'}. ${c.description} Example: ${c.example}`;
    if (c.options) {
      // A dropdown on every row the importer will read.
      for (let r = 2; r <= MAX_IMPORT_ROWS + 1; r++) {
        sheet.getCell(r, i + 1).dataValidation = {
          type: 'list',
          allowBlank: !c.required,
          formulae: [`"${c.options.join(',')}"`],
          showErrorMessage: true,
          errorTitle: c.header,
          error: `Choose one of: ${c.options.join(', ')}`,
        };
      }
    }
  });

  // --- instructions
  const help = workbook.addWorksheet('Instructions');
  help.getColumn(1).width = 20;
  help.getColumn(2).width = 12;
  help.getColumn(3).width = 60;
  help.getColumn(4).width = 28;
  help.getColumn(5).width = 28;
  const title = help.addRow([`How to fill in the "${def.sheetName}" sheet`]);
  title.font = { bold: true, size: 14 };
  help.addRow([]);
  for (const line of def.instructions) help.addRow([line]);
  help.addRow([]);
  const head = help.addRow(['Column', 'Required', 'What to enter', 'Example', 'Allowed values']);
  head.font = { bold: true };
  head.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
  });
  for (const c of def.columns) {
    help.addRow([
      c.header,
      c.required ? 'Yes' : 'No',
      c.description,
      c.example,
      c.options ? c.options.join(', ') : '',
    ]);
  }
  help.eachRow((row) => {
    row.alignment = { vertical: 'top', wrapText: true };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
