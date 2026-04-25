// Test-drive status state machine.
// Single source of truth — DB function `_validate_test_drive_status_transition`
// (see migrations/20260425100000_td_relax_state_machine_and_ro_activity.sql)
// must stay aligned with this table. The unit test in
// `__tests__/testDriveStateMachine.test.ts` parses the migration to assert
// parity at build time.

import type { StatusOption } from '@/components/detail-pages';

export type TestDriveStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';

export const TEST_DRIVE_STATUSES: readonly TestDriveStatus[] = [
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
] as const;

export const STATUS_OPTIONS: StatusOption[] = [
  {
    value: 'scheduled',
    label: 'Programat',
    triggerClass: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  },
  {
    value: 'completed',
    label: 'Finalizat',
    triggerClass: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  },
  {
    value: 'cancelled',
    label: 'Anulat',
    triggerClass: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  },
  {
    value: 'no_show',
    label: 'Neprezentat',
    triggerClass: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
  },
];

// `cancelled` and `no_show` are recoverable: revert to `scheduled` to undo a
// wrong-cancel / wrong-no-show. `completed` is terminal (KM + feedback already
// recorded — restoring would corrupt the audit trail).
//
// `in_progress` is server-managed (set by the `check_in_test_drive` RPC) and
// not user-selectable from the dropdown — STATUS_OPTIONS deliberately excludes
// it. The `scheduled → in_progress` transition is included here for parity
// with the DB validator so `canTransition()` returns the truth.
export const ALLOWED_STATUS_TRANSITIONS: Record<TestDriveStatus, readonly TestDriveStatus[]> = {
  scheduled: ['scheduled', 'in_progress', 'completed', 'cancelled', 'no_show'],
  in_progress: ['in_progress', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled', 'scheduled'],
  no_show: ['no_show', 'scheduled'],
};

export const TERMINAL_STATUSES: readonly TestDriveStatus[] = ['completed'];

export function isTerminalStatus(status: string | null | undefined): boolean {
  return TERMINAL_STATUSES.includes(status as TestDriveStatus);
}

export function canTransition(
  from: string | null | undefined,
  to: string | null | undefined
): boolean {
  if (!from || !to) return false;
  const allowed = ALLOWED_STATUS_TRANSITIONS[from as TestDriveStatus];
  if (!allowed) return false;
  return allowed.includes(to as TestDriveStatus);
}

export function getAvailableStatusOptions(current: string | null | undefined): StatusOption[] {
  const allowed = ALLOWED_STATUS_TRANSITIONS[(current ?? 'scheduled') as TestDriveStatus] ?? [
    'scheduled',
  ];
  return STATUS_OPTIONS.filter((o) => allowed.includes(o.value as TestDriveStatus));
}
