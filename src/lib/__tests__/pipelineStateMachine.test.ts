import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';

/**
 * Structural lint over the Slice E migration that wires the
 * `pipeline_stage_transition_check` trigger.
 *
 * Pure Vitest can't (today) hit the live DB to assert the trigger rejects
 * invalid transitions — the project has no test-DB fixture. This spec is a
 * tripwire instead: if anyone deletes / renames the trigger or relaxes the
 * won-deal guard, this test breaks before the change ships.
 *
 * Verified manually via Supabase Management API the day this trigger
 * landed (commit `baca0a3`):
 *   UPDATE stage='nonsense'  → "Etapă invalidă: nonsense"
 *   castigat→pierdut on a deal with linked sale →
 *     "Această oportunitate are o vânzare înregistrată..."
 */

const MIGRATION_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../supabase/migrations/20260427100000_pipeline_state_machine_trigger.sql'
);

const sql = readFileSync(MIGRATION_PATH, 'utf-8');

describe('pipeline_stage_transition_check trigger (INV-55)', () => {
  it('attaches the trigger to sales_pipeline.stage on UPDATE', () => {
    expect(sql).toMatch(/CREATE TRIGGER pipeline_stage_transition_check/);
    expect(sql).toMatch(/BEFORE UPDATE OF stage ON public\.sales_pipeline/);
  });

  it('drops any stale version of the trigger first', () => {
    expect(sql).toMatch(/DROP TRIGGER IF EXISTS pipeline_stage_transition_check/);
  });

  it('validates against every known pipeline stage value', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(
        sql.includes(`'${stage.value}'`),
        `migration must list pipeline stage '${stage.value}' in the IN(...) check`
      ).toBe(true);
    }
  });

  it('rejects unknown stage values with a Romanian error', () => {
    expect(sql).toMatch(/RAISE EXCEPTION 'Etapă invalidă/);
    expect(sql).toMatch(/USING ERRCODE = 'check_violation'/);
  });

  it('blocks any move AWAY from castigat (including → pierdut)', () => {
    expect(sql).toMatch(/IF p_old_stage = 'castigat' AND p_new_stage <> 'castigat' THEN/);
  });

  it('checks for a linked active sale on the deal before allowing the move', () => {
    expect(sql).toMatch(/FROM public\.sales\s+WHERE pipeline_deal_id = p_deal_id/);
    expect(sql).toMatch(/AND deleted_at IS NULL/);
    expect(sql).toMatch(/RAISE EXCEPTION\s+'Această oportunitate are o vânzare înregistrată\./);
  });

  it('checks for a signed contract on the same customer/car', () => {
    expect(sql).toMatch(/FROM public\.contracts/);
    expect(sql).toMatch(/AND status = 'signed'/);
    expect(sql).toMatch(/AND \(p_car_id IS NULL OR car_id = p_car_id\)/);
    expect(sql).toMatch(/RAISE EXCEPTION\s+'Această oportunitate are un contract semnat\./);
  });

  it('runs as SECURITY DEFINER with a pinned search_path', () => {
    // SECURITY DEFINER + pinned search_path is the project pattern for any
    // helper that reads cross-tenant tables (sales / contracts).
    expect(sql).toMatch(/SECURITY DEFINER/);
    expect(sql).toMatch(/SET search_path = public/);
  });
});
