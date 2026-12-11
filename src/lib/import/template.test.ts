import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { readTable } from './read';
import { buildTemplate } from './template';
import type { ColumnSpec, TemplateDefinition } from './types';

const columns: ColumnSpec[] = [
  {
    key: 'name',
    header: 'name',
    required: true,
    description: 'Full name.',
    example: 'Sok Dara',
  },
  {
    key: 'role',
    header: 'role',
    required: true,
    description: 'What the person does at KIT.',
    example: 'STUDENT',
    options: ['STUDENT', 'TEACHER', 'ADMIN'],
  },
  {
    key: 'cohort',
    header: 'cohort',
    required: false,
    description: 'Name of an existing cohort.',
    example: 'SE Year 4',
  },
];
const def: TemplateDefinition = {
  sheetName: 'Users',
  columns,
  instructions: ['Fill in one person per row.', 'Delete nothing from the header row.'],
};

async function load(data: Uint8Array): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    Buffer.from(data) as unknown as Parameters<typeof workbook.xlsx.load>[0],
  );
  return workbook;
}

describe('buildTemplate (PRT-05, SCH-12)', () => {
  it('PRT-05 puts the data sheet first with exactly the header row, then an Instructions sheet', async () => {
    const workbook = await load(await buildTemplate(def));
    expect(workbook.worksheets.map((s) => s.name)).toEqual(['Users', 'Instructions']);
    const sheet = workbook.getWorksheet('Users')!;
    expect(sheet.getRow(1).values).toEqual([undefined, 'name', 'role', 'cohort']);
    // Nothing below the header: an unedited template can never create sample records.
    expect(sheet.getRow(2).hasValues).toBe(false);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
  });

  it('PRT-05 puts a note on each header saying if it is required and giving an example', async () => {
    const sheet = (await load(await buildTemplate(def))).getWorksheet('Users')!;
    const note = (col: number) => JSON.stringify(sheet.getCell(1, col).note);
    expect(note(1)).toContain('Required. Full name. Example: Sok Dara');
    expect(note(3)).toContain('Optional. Name of an existing cohort.');
  });

  it('PRT-05 gives a column with fixed values a dropdown on every row the importer reads', async () => {
    const sheet = (await load(await buildTemplate(def))).getWorksheet('Users')!;
    for (const row of [2, 500, 2001]) {
      const validation = sheet.getCell(row, 2).dataValidation;
      expect(validation, `row ${row}`).toMatchObject({ type: 'list' });
      expect(validation.allowBlank, `row ${row} allows blank`).toBeFalsy(); // required column
      expect(validation.formulae).toEqual(['"STUDENT,TEACHER,ADMIN"']);
    }
    expect(sheet.getCell(2, 1).dataValidation).toBeUndefined();
    expect(sheet.getCell(2002, 2).dataValidation).toBeUndefined();
  });

  it('PRT-05 the Instructions sheet explains every column with an example and the allowed values', async () => {
    const help = (await load(await buildTemplate(def))).getWorksheet('Instructions')!;
    const text = JSON.stringify(help.getSheetValues());
    for (const line of def.instructions) expect(text).toContain(line);
    for (const c of columns) {
      expect(text).toContain(c.description);
      expect(text).toContain(c.example);
    }
    expect(text).toContain('STUDENT, TEACHER, ADMIN');
    expect(text).toContain('"Yes"');
    expect(text).toContain('"No"');
  });

  it('PRT-05 round trip: the importer reads its own template as a valid, empty file', async () => {
    const table = await readTable(
      { name: 'template.xlsx', bytes: await buildTemplate(def) },
      columns,
    );
    expect(table.rows).toEqual([]);
    expect(table.ignoredColumns).toEqual([]);
  });

  it('PRT-05 round trip: rows typed under the template header are read back', async () => {
    const workbook = await load(await buildTemplate(def));
    const sheet = workbook.getWorksheet('Users')!;
    sheet.getRow(2).values = ['Sok Dara', 'STUDENT', 'SE Year 4']; // 0-based: column A first
    const file = new Uint8Array((await workbook.xlsx.writeBuffer()) as ArrayBuffer);

    const { rows } = await readTable({ name: 'filled.xlsx', bytes: file }, columns);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells).toEqual({ name: 'Sok Dara', role: 'STUDENT', cohort: 'SE Year 4' });
  });

  it('PRT-05 contains no real data: only the made-up examples from the column specs', async () => {
    const workbook = await load(await buildTemplate(def));
    const everything = JSON.stringify(workbook.worksheets.map((s) => s.getSheetValues()));
    expect(everything).not.toMatch(/@/); // no email addresses at all
  });
});
