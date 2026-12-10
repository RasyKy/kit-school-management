import type { AppSession } from '@/lib/rbac';

export type AuditTarget = {
  type: string; // "User", "Room", "Section", "FeedbackForm"
  id?: string;
  metadata?: Record<string, unknown>; // changed field names only, never sensitive values
};

/**
 * Record an admin action, e.g. audit(session, 'room.update', { type: 'Room', id }).
 * Call it from every state-changing admin handler from day 1.
 */
export async function audit(
  actor: Pick<AppSession, 'userId'>,
  action: string,
  target: AuditTarget,
): Promise<void> {
  // TODO(PRT-11): write an AuditLog row. No-op until then, so callers never change.
  void actor;
  void action;
  void target;
}
