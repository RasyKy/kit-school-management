import { describe, expect, it } from 'vitest';
import {
  changePasswordFormSchema,
  changePasswordSchema,
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
} from './schemas';

type Issue = { path: PropertyKey[]; message: string };
const issues = (result: { success: boolean; error?: { issues: Issue[] } }) =>
  result.success ? [] : result.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`);

describe('createUserSchema (PRT-05)', () => {
  const student = {
    name: 'Sok Dara',
    email: 'sok.dara@kit.example',
    role: 'STUDENT',
    studentCode: 'kit26001',
  };

  it('PRT-05 accepts a student with a code and cleans the values (trim, lower-case email, upper-case code)', () => {
    const parsed = createUserSchema.parse({
      ...student,
      name: '  Sok Dara ',
      email: '  Sok.Dara@KIT.example ',
      cohortId: 'c1',
    });
    expect(parsed).toEqual({
      name: 'Sok Dara',
      email: 'sok.dara@kit.example',
      role: 'STUDENT',
      studentCode: 'KIT26001',
      cohortId: 'c1',
    });
  });

  it('PRT-05 accepts teachers and admins without a student code or cohort', () => {
    for (const role of ['TEACHER', 'ADMIN']) {
      expect(createUserSchema.safeParse({ name: 'A', email: 'a@kit.example', role }).success).toBe(
        true,
      );
    }
  });

  it('PRT-05 a student needs a student code', () => {
    const noCode: Record<string, unknown> = { ...student };
    delete noCode.studentCode;
    expect(issues(createUserSchema.safeParse(noCode))).toEqual([
      'studentCode: Students need a student code.',
    ]);
  });

  it('PRT-05 only students have a student code or a cohort', () => {
    const teacher = { name: 'T', email: 't@kit.example', role: 'TEACHER' };
    expect(issues(createUserSchema.safeParse({ ...teacher, studentCode: 'KIT1' }))).toContain(
      'studentCode: Only students have a student code.',
    );
    expect(issues(createUserSchema.safeParse({ ...teacher, cohortId: 'c1' }))).toContain(
      'cohortId: Only students belong to a cohort.',
    );
  });

  it('PRT-05 rejects bad email, empty or long name, bad role and unknown fields', () => {
    expect(issues(createUserSchema.safeParse({ ...student, email: 'nope' }))).toContain(
      'email: Enter a valid email address.',
    );
    expect(issues(createUserSchema.safeParse({ ...student, name: '   ' }))).toContain(
      'name: Enter the full name.',
    );
    expect(issues(createUserSchema.safeParse({ ...student, name: 'x'.repeat(121) }))).toContain(
      'name: The name must be at most 120 characters.',
    );
    expect(createUserSchema.safeParse({ ...student, role: 'JANITOR' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...student, isActive: false }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...student, studentCode: 'K'.repeat(21) }).success).toBe(
      false,
    );
  });
});

describe('updateUserSchema (PRT-05)', () => {
  it('PRT-05 accepts any single field, including clearing the code and cohort with null', () => {
    expect(updateUserSchema.safeParse({ name: 'New Name' }).success).toBe(true);
    expect(updateUserSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateUserSchema.safeParse({ studentCode: null }).success).toBe(true);
    expect(updateUserSchema.safeParse({ cohortId: null }).success).toBe(true);
    expect(updateUserSchema.safeParse({ role: 'TEACHER' }).success).toBe(true);
  });

  it('PRT-05 refuses an empty body, unknown fields (email cannot change) and bad values', () => {
    expect(issues(updateUserSchema.safeParse({}))).toEqual([
      ': Send at least one field to change.',
    ]);
    expect(updateUserSchema.safeParse({ email: 'x@kit.example' }).success).toBe(false);
    expect(updateUserSchema.safeParse({ role: 'JANITOR' }).success).toBe(false);
    expect(updateUserSchema.safeParse({ isActive: 'no' }).success).toBe(false);
    expect(updateUserSchema.safeParse({ name: '' }).success).toBe(false);
  });
});

describe('listUsersQuerySchema (PRT-05)', () => {
  it('PRT-05 defaults to page 1 with 20 per page', () => {
    expect(listUsersQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('PRT-05 converts text from the URL: numbers, booleans, trimmed search', () => {
    expect(
      listUsersQuerySchema.parse({
        page: '3',
        pageSize: '50',
        isActive: 'false',
        role: 'TEACHER',
        q: '  dara ',
        cohortId: 'c1',
      }),
    ).toEqual({
      page: 3,
      pageSize: 50,
      isActive: false,
      role: 'TEACHER',
      q: 'dara',
      cohortId: 'c1',
    });
    expect(listUsersQuerySchema.parse({ isActive: 'true' }).isActive).toBe(true);
  });

  it('PRT-05 rejects page 0, pageSize over 100, other booleans, bad roles and unknown parameters', () => {
    for (const bad of [
      { page: '0' },
      { pageSize: '101' },
      { pageSize: 'x' },
      { isActive: 'yes' },
      { role: 'JANITOR' },
      { sort: 'name' },
    ]) {
      expect(listUsersQuerySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('password schemas (PRT-03)', () => {
  it('PRT-03 the API schema needs a new password of 8 to 128 characters that differs from the current one', () => {
    const ok = { currentPassword: 'old-password', newPassword: 'new-password-1' };
    expect(changePasswordSchema.safeParse(ok).success).toBe(true);
    expect(changePasswordSchema.safeParse({ ...ok, newPassword: 'short' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, newPassword: 'x'.repeat(129) }).success).toBe(
      false,
    );
    expect(changePasswordSchema.safeParse({ ...ok, newPassword: ok.currentPassword }).success).toBe(
      false,
    );
    expect(changePasswordSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
  });

  it('PRT-03 the form schema also checks the confirmation', () => {
    const form = {
      currentPassword: 'old-password',
      newPassword: 'new-password-1',
      confirmPassword: 'new-password-1',
    };
    expect(changePasswordFormSchema.safeParse(form).success).toBe(true);
    expect(
      issues(changePasswordFormSchema.safeParse({ ...form, confirmPassword: 'other-password' })),
    ).toContain('confirmPassword: The two new passwords do not match.');
  });
});
