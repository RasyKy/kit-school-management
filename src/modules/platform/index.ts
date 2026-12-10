// PUBLIC SURFACE of the platform module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
// Day-0 stubs return fixture data and never touch the database.
import type { Role } from '@/generated/prisma/enums';

export type UserCounts = Record<Role, number> & { total: number };

// STUB: owner A replaces body in ticket A-08; signature is fixed
export async function countUsers(): Promise<UserCounts> {
  return { STUDENT: 120, TEACHER: 12, ADMIN: 2, total: 134 };
}
