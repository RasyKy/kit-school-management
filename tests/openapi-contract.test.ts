import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// rbac.ts only needs getValidSession from the session module; keep the database out of this test.
vi.mock('@/lib/session', () => ({ getValidSession: vi.fn(), ABSOLUTE_SESSION_MS: 0 }));
import { PERMISSIONS } from '@/lib/rbac';

// Guards docs/openapi.yaml, the contract every module codes against. Reads the file line by line
// (no YAML dependency): the file keeps a strict layout, 2-space path keys and 4-space methods.

const text = readFileSync(join(process.cwd(), 'docs/openapi.yaml'), 'utf8');
const lines = text.split(/\r?\n/);

type Operation = { path: string; method: string; body: string };

function operations(): Operation[] {
  const ops: Operation[] = [];
  let path = '';
  let current: Operation | null = null;
  let inPaths = false;
  for (const line of lines) {
    if (/^paths:\s*$/.test(line)) inPaths = true;
    else if (/^[a-z]/.test(line)) inPaths = false;
    if (!inPaths) continue;
    const p = line.match(/^ {2}(\/\S*):\s*$/);
    if (p) {
      path = p[1]!;
      current = null;
      continue;
    }
    const m = line.match(/^ {4}(get|put|post|patch|delete):\s*$/);
    if (m) {
      current = { path, method: m[1]!, body: '' };
      ops.push(current);
      continue;
    }
    if (current) current.body += `${line}\n`;
  }
  return ops;
}

function names(section: 'schemas' | 'responses' | 'parameters'): Set<string> {
  const start = lines.findIndex((l) => l === `  ${section}:`);
  if (start < 0) throw new Error(`components.${section} not found`);
  const found = new Set<string>();
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^ {2}\S/.test(line) || /^\S/.test(line)) break; // next components section or top-level key
    const m = line.match(/^ {4}([A-Za-z0-9_]+):/);
    if (m) found.add(m[1]!);
  }
  return found;
}

const ops = operations();
const op = (operationId: string) => {
  const found = ops.find((o) => o.body.includes(`operationId: ${operationId}\n`));
  if (!found) throw new Error(`operation ${operationId} not found`);
  return found;
};

describe('openapi.yaml contract (A-06)', () => {
  it('A-06 is version 1.3.0 and lists the v1.1, v1.2 and v1.3 changes in its description', () => {
    expect(text).toMatch(/^ {2}version: 1\.3\.0$/m);
    expect(text).toContain('v1.1 (2026-12-11, ticket A-06');
    expect(text).toContain('v1.2 (2026-12-14, ticket PRT-13');
    expect(text).toContain('v1.3 (2026-12-14, tickets SCH-03 and SCH-05');
  });

  it('A-06 finds a realistic number of operations (the parser works)', () => {
    expect(ops.length).toBeGreaterThan(60);
  });

  it('A-06 every operation has x-permission and x-requirements', () => {
    const missing = ops
      .filter(
        (o) =>
          !/^ {6}x-permission: \S+/m.test(o.body) || !/^ {6}x-requirements: \[.+\]/m.test(o.body),
      )
      .map((o) => `${o.method.toUpperCase()} ${o.path}`);
    expect(missing).toEqual([]);
  });

  it('A-06 every x-permission is a known permission, public or authenticated', () => {
    const allowed = new Set<string>([...PERMISSIONS, 'public', 'authenticated']);
    const unknown = ops
      .map((o) => ({
        at: `${o.method.toUpperCase()} ${o.path}`,
        p: o.body.match(/^ {6}x-permission: (\S+)/m)?.[1],
      }))
      .filter((o) => !o.p || !allowed.has(o.p))
      .map((o) => `${o.at} -> ${o.p}`);
    expect(unknown).toEqual([]);
  });

  it('A-06 the Permission schema lists exactly the permissions in rbac.ts', () => {
    const start = lines.findIndex((l) => l === '    Permission:');
    const listed: string[] = [];
    for (let i = start + 1; i < lines.length; i++) {
      const m = lines[i]!.match(/^ {8}- (\S+)$/);
      if (m) listed.push(m[1]!);
      else if (listed.length > 0 && !/^ {8}-/.test(lines[i]!)) break;
    }
    expect([...listed].sort()).toEqual([...PERMISSIONS].sort());
  });

  it('A-06 every $ref points at a schema, response or parameter that exists', () => {
    const defined = {
      schemas: names('schemas'),
      responses: names('responses'),
      parameters: names('parameters'),
    };
    const broken: string[] = [];
    for (const m of text.matchAll(
      /#\/components\/(schemas|responses|parameters)\/([A-Za-z0-9_]+)/g,
    )) {
      if (!defined[m[1] as keyof typeof defined].has(m[2]!)) broken.push(m[0]);
    }
    expect(broken).toEqual([]);
  });
});

describe('contract v1.1 imports (PRT-05, SCH-12)', () => {
  it('PRT-05 users import takes a file and a dryRun flag and needs users.manage', () => {
    const o = op('importUsers');
    expect(`${o.method} ${o.path}`).toBe('post /users/import');
    expect(o.body).toMatch(/x-permission: users\.manage/);
    expect(o.body).toMatch(/x-requirements: \[PRT-05\]/);
    expect(o.body).toContain('multipart/form-data');
    expect(o.body).toMatch(/dryRun:/);
    expect(o.body).toContain('#/components/schemas/ImportResult');
  });

  it('PRT-05 has a downloadable Excel template route for users', () => {
    const o = op('downloadUserImportTemplate');
    expect(`${o.method} ${o.path}`).toBe('get /users/import/template');
    expect(o.body).toMatch(/x-permission: users\.manage/);
    expect(o.body).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  it('SCH-12 timetable import takes a file, a dryRun flag and an optional term, and needs schedule.manage', () => {
    const o = op('importSessions');
    expect(`${o.method} ${o.path}`).toBe('post /sessions/import');
    expect(o.body).toMatch(/x-permission: schedule\.manage/);
    expect(o.body).toMatch(/x-requirements: \[SCH-12\]/);
    expect(o.body).toMatch(/dryRun:/);
    expect(o.body).toMatch(/termId:/);
    expect(o.body).toContain('teacherEmail');
    expect(o.body).toContain('#/components/schemas/ImportResult');
  });

  it('SCH-12 has a downloadable Excel template route for the timetable', () => {
    const o = op('downloadSessionImportTemplate');
    expect(`${o.method} ${o.path}`).toBe('get /sessions/import/template');
    expect(o.body).toMatch(/x-permission: schedule\.manage/);
  });

  it('A-06 stays additive: ImportReport is unchanged and ImportResult extends it', () => {
    const report = text.slice(
      text.indexOf('    ImportReport:'),
      text.indexOf('    ImportRowResult:'),
    );
    expect(report).toContain('required: [created, skipped, errors]');
    const result = text.slice(text.indexOf('    ImportResult:'));
    expect(result).toContain("- $ref: '#/components/schemas/ImportReport'");
    expect(result).toContain('required: [dryRun, total, rows]');
  });

  it('A-06 a created user is the only place a temporary password can appear, never in values', () => {
    const row = text.slice(text.indexOf('    ImportRowResult:'), text.indexOf('    ImportResult:'));
    expect(row).toContain('temporaryPassword');
    expect(row).toContain('Never contains passwords');
  });
});

describe('contract v1.2 unread announcements (PRT-13)', () => {
  it('PRT-13 marking an announcement read is a POST that any reader may call', () => {
    const o = op('markAnnouncementRead');
    expect(`${o.method} ${o.path}`).toBe('post /announcements/{id}/read');
    expect(o.body).toMatch(/x-permission: announcements\.read/);
    expect(o.body).toMatch(/x-requirements: \[PRT-13\]/);
    expect(o.body).toContain("'204'");
    expect(o.body).toContain('#/components/responses/NotFound');
  });

  it('PRT-13 every Announcement carries a read flag', () => {
    const schema = text.slice(
      text.indexOf('    Announcement:'),
      text.indexOf('    AnnouncementCreate:'),
    );
    expect(schema).toMatch(/required: \[.*\bread\b.*\]/);
    expect(schema).toContain('read:');
  });
});

describe('contract v1.3 course delete and dry-run capacity warning (SCH-03, SCH-05)', () => {
  it('SCH-03 a course can be deleted, and 409 means it still has sections', () => {
    const o = op('deleteCourse');
    expect(`${o.method} ${o.path}`).toBe('delete /courses/{id}');
    expect(o.body).toMatch(/x-permission: schedule\.manage/);
    expect(o.body).toContain("'204'");
    expect(o.body).toContain("'409'");
    expect(o.body).toContain('#/components/responses/NotFound');
  });

  it('SCH-05 the dry-run check returns warnings without a session id', () => {
    const o = op('checkSession');
    expect(o.body).toContain('#/components/schemas/CapacityCheckWarning');
    expect(o.body).not.toContain('#/components/schemas/CapacityWarning');
    const schema = text.slice(
      text.indexOf('    CapacityCheckWarning:'),
      text.indexOf('    TimetableEntry:'),
    );
    expect(schema).not.toContain('sessionId');
    expect(schema).toMatch(/required: \[section, room, roomCapacity, enrolledCount\]/);
  });
});
