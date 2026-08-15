import { describe, expect, it } from 'vitest';
import { AUDIT_ACTION_LABELS, auditActionLabel } from '../AdminAuditLog';

// Every audit action the system emits, across ALL sources. Each MUST resolve to
// a Romanian label, never the raw code. Verified against:
//   • prod admin_audit_log (DISTINCT action)
//   • client logAdminAudit call sites in useAdminData.ts (subscription/dealer/feature)
//   • invitaţiile de dealer — SCOASE din produs pe 14 aug 2026, dar cele 20 de
//     rânduri deja scrise rămân în jurnal şi trebuie să se citească pe româneşte
//     (`invite_dealership`, `invite_dealership_resend`, `accept_invite`,
//     `delete_invite`). Nimic nu le mai emite; etichetele nu se şterg.
//   • saas-team RPCs in migration 20260528130000 (grant/revoke_saas_admin, entity 'user')
//   • useSetSupportStatus in useAdminSupport.ts (set_support_status, entity 'support_ticket')
// When adding a new emit site anywhere (esp. an edge function), add the action here.
const EMITTED_ACTIONS = [
  'invite_dealership',
  'invite_dealership_resend',
  'accept_invite',
  'delete_invite',
  'activate_subscription',
  'deactivate_subscription',
  'extend_subscription',
  'change_plan',
  'enable_feature',
  'disable_feature',
  'delete_dealership',
  'grant_saas_admin',
  'revoke_saas_admin',
  'set_support_status',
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
