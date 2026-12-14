import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';

// FBK-05 / NFR-02 (docs/auth.md section 5): the anonymous tables must never gain a column or a
// foreign key that could tie a response to a person, a session or a time of day. This test reads the
// real migrated database, so it also catches a migration that slips such a column in.

const FORBIDDEN_COLUMN = /user|student|session|ip|agent|created|updated|time/i;
const ANONYMOUS_TABLES = ['FeedbackResponse', 'FeedbackAnswer'];

describe('feedback anonymity schema', () => {
  it('FBK-05 FeedbackResponse and FeedbackAnswer have no user, session, IP or time column', async () => {
    const columns = await db.$queryRaw<
      { table_name: string; column_name: string; data_type: string }[]
    >`
      SELECT table_name, column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY(${ANONYMOUS_TABLES})`;

    // Guard against the test passing because the tables were renamed or not found.
    expect(new Set(columns.map((c) => c.table_name))).toEqual(new Set(ANONYMOUS_TABLES));
    expect(columns.filter((c) => FORBIDDEN_COLUMN.test(c.column_name))).toEqual([]);
    // Dates only: no timestamp or time column of any name.
    expect(columns.filter((c) => /timestamp|time/i.test(c.data_type))).toEqual([]);
  });

  it('FBK-05 FeedbackResponse and FeedbackAnswer have no foreign key to User, Session or FeedbackSubmission', async () => {
    const fks = await db.$queryRaw<{ table_name: string; foreign_table: string }[]>`
      SELECT tc.table_name, ccu.table_name AS foreign_table
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu
        ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
        AND tc.table_name = ANY(${ANONYMOUS_TABLES})`;

    expect(fks.length).toBeGreaterThan(0);
    for (const fk of fks) {
      expect(['FeedbackForm', 'FeedbackResponse', 'FeedbackQuestion']).toContain(fk.foreign_table);
    }
  });

  it('FBK-05 FeedbackSubmission (the receipt) has no link to FeedbackResponse and stores a date only', async () => {
    const columns = await db.$queryRaw<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'FeedbackSubmission'`;

    expect(columns.map((c) => c.column_name).sort()).toEqual(
      ['formId', 'id', 'studentId', 'submittedDate'].sort(),
    );
    expect(columns.filter((c) => /timestamp|time/i.test(c.data_type))).toEqual([]);
  });
});
