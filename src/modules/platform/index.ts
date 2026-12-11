// PUBLIC SURFACE of the platform module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
import { countUsers as countActiveUsers, type UserCounts } from './service';

export type { UserCounts };

/** Active users by role plus the total (D's dashboard and setup checklist). Deactivated users are not counted. */
export async function countUsers(): Promise<UserCounts> {
  return countActiveUsers();
}
