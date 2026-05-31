import { describe, expect, it } from 'vitest';
import { AUDIT_ACTION_LABELS, auditActionLabel } from '../AdminAuditLog';

// Actions the system actually emits — verified against the prod admin_audit_log
// (DISTINCT action) plus the client `logAdminAudit` call sites in useAdminData.ts.
// Every one MUST resolve to a Romanian label, never the raw code. This guards
// against an emit site shipping an action that renders as e.g. "enable_feature".
const EMITTED_ACTIONS = [
  'invite_dealership',
  'accept_invite',
  'delete_invite',
  'activate_subscription',
  'deactivate_subscription',
  'extend_subscription',
  'change_plan',
  'enable_feature',
  'disable_feature',
  'delete_dealership',
] as const;

describe('audit action labels', () => {
  it('has a Romanian label for every emitted action (no raw-code fallback)', () => {
    for (const action of EMITTED_ACTIONS) {
      expect(AUDIT_ACTION_LABELS[action], `missing label for "${action}"`).toBeTruthy();
      expect(auditActionLabel(action)).not.toBe(action);
    }
  });

  it('falls back to the raw code for an unknown action', () => {
    expect(auditActionLabel('some_future_action')).toBe('some_future_action');
  });
});
