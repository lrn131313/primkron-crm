import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_STATUS_TRANSITIONS,
  canTransition,
  getAvailableStatusOptions,
  isTerminalStatus,
  STATUS_OPTIONS,
  TEST_DRIVE_STATUSES,
} from '../testDriveStateMachine';

describe('testDriveStateMachine — TS surface', () => {
  it('exposes dropdown options for every user-selectable status', () => {
    // `in_progress` is server-managed (set by check_in_test_drive RPC),
    // never user-selectable from the dropdown — hence excluded from
    // STATUS_OPTIONS by design.
    const dropdownStatuses = TEST_DRIVE_STATUSES.filter((s) => s !== 'in_progress');
    for (const s of dropdownStatuses) {
      expect(STATUS_OPTIONS.find((o) => o.value === s)).toBeDefined();
    }
    expect(STATUS_OPTIONS.find((o) => o.value === 'in_progress')).toBeUndefined();
  });

  it('every status maps to a transition list including itself (idempotent)', () => {
    for (const s of TEST_DRIVE_STATUSES) {
      expect(ALLOWED_STATUS_TRANSITIONS[s]).toContain(s);
    }
  });

  it('canTransition rejects unknown statuses', () => {
    expect(canTransition('foo', 'bar')).toBe(false);
    expect(canTransition(null, 'scheduled')).toBe(false);
    expect(canTransition('scheduled', undefined)).toBe(false);
  });

  it('canTransition mirrors the allowed table', () => {
    expect(canTransition('scheduled', 'completed')).toBe(true);
    expect(canTransition('cancelled', 'scheduled')).toBe(true);
    expect(canTransition('no_show', 'scheduled')).toBe(true);
    expect(canTransition('completed', 'scheduled')).toBe(false);
    expect(canTransition('completed', 'cancelled')).toBe(false);
  });

  it('isTerminalStatus only flags completed', () => {
    expect(isTerminalStatus('completed')).toBe(true);
    expect(isTerminalStatus('cancelled')).toBe(false);
    expect(isTerminalStatus('no_show')).toBe(false);
    expect(isTerminalStatus('scheduled')).toBe(false);
  });

  it('getAvailableStatusOptions returns only legal targets', () => {
    const opts = getAvailableStatusOptions('cancelled').map((o) => o.value);
    expect(opts).toEqual(expect.arrayContaining(['cancelled', 'scheduled']));
    expect(opts).not.toContain('completed');
  });
});

// Parity check: the TS table must agree with the SQL
// `_validate_test_drive_status_transition` defined in the latest migration that
// introduces it. If a future migration relaxes/tightens the rules, this test
// fails until the TS table is updated.
describe('testDriveStateMachine — DB parity', () => {
  // Pick the latest migration that defines `_validate_test_drive_status_transition`.
  // Sort by the leading YYYYMMDDHHMMSS timestamp (Supabase convention) so the
  // test stays resilient if a migration is later renamed with a non-lex-sortable
  // prefix. If the prefix is missing, fall back to mtime, then to filename.
  const migrationsDir = join(process.cwd(), 'supabase/migrations');
  const TIMESTAMP_PREFIX = /^(\d{14})_/;

  function migrationKey(name: string): number {
    const m = name.match(TIMESTAMP_PREFIX);
    if (m) return Number(m[1]);
    return statSync(join(migrationsDir, name)).mtimeMs;
  }

  const validatorMigrations = readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .filter((name) => {
      const sql = readFileSync(join(migrationsDir, name), 'utf8');
      return /CREATE OR REPLACE FUNCTION public\._validate_test_drive_status_transition/.test(sql);
    })
    .sort((a, b) => migrationKey(a) - migrationKey(b));
  const latestMigration = validatorMigrations[validatorMigrations.length - 1];
  const migrationPath = join(migrationsDir, latestMigration);

  it('latest validator is permissive (any → any) OR matches TS table', () => {
    const sql = readFileSync(migrationPath, 'utf8');

    // The validator was made fully permissive in 20260425160000 (per user
    // requirement: agents must be able to correct status freely). Detect
    // that shape — a body that returns immediately without an IF NOT (...)
    // RAISE block. If we ever go back to a strict validator, this branch
    // falls through and re-runs the parity assertion below.
    const isPermissive =
      /CREATE OR REPLACE FUNCTION public\._validate_test_drive_status_transition[\s\S]*?BEGIN\s*(?:--[^\n]*\n\s*)*RETURN\s*;/.test(
        sql
      );
    if (isPermissive) {
      // Trivially: TS ⊆ DB when DB allows everything.
      return;
    }

    const match = sql.match(
      /CREATE OR REPLACE FUNCTION public\._validate_test_drive_status_transition[\s\S]*?IF NOT \(([\s\S]*?)\) THEN/
    );
    expect(match).not.toBeNull();
    const body = match?.[1] ?? '';

    const ruleRegex =
      /p_current_status\s*=\s*'(\w+)'\s*AND\s*p_new_status\s*(?:IN\s*\(([^)]+)\)|=\s*'(\w+)')/g;
    const dbRules: Record<string, string[]> = {};
    let m: RegExpExecArray | null;
    m = ruleRegex.exec(body);
    while (m !== null) {
      const from = m[1];
      const targets = m[2] ? m[2].split(',').map((s) => s.trim().replace(/'/g, '')) : [m[3]];
      dbRules[from] = (dbRules[from] || []).concat(targets);
      m = ruleRegex.exec(body);
    }

    // Contract: TS dropdown transitions ⊆ DB allowed transitions. DB may have
    // more (e.g. `scheduled → in_progress` is reachable only via the
    // check_in_test_drive RPC, never via dropdown). TS may NOT introduce a
    // transition the DB rejects — that would route through direct UPDATE and
    // bypass server validation.
    for (const status of TEST_DRIVE_STATUSES) {
      const tsTargets = ALLOWED_STATUS_TRANSITIONS[status].filter((t) => t !== status);
      const dbTargets = new Set((dbRules[status] || []).filter((t) => t !== status));
      for (const target of tsTargets) {
        expect(
          dbTargets.has(target),
          `TS allows "${status} → ${target}" but DB validator rejects it`
        ).toBe(true);
      }
    }
  });
});
