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
 * ## 🟥 Ce NU vede fișierul ăsta — citește înainte să adaugi o aserțiune
 *
 * Citește UN fișier de migrare din 27 aprilie, care e istorie înghețată: nu se
 * mai schimbă niciodată. Deci verifică ce a scris migrarea ALEA, nu ce rulează
 * acum în bază. O migrare de mâine poate șterge trigger-ul cu totul, iar testul
 * de aici rămâne verde.
 *
 * Comparație: e fotografia contorului de la mutare, nu contorul de pe perete.
 * Bună ca să știi de unde ai plecat; inutilă ca să afli cât consumi azi.
 *
 * Măsurat pe 17 aug 2026: migrarea `un_singur_cuvant_lead` a schimbat
 * propozițiile funcției direct în bază („oportunitate" → „lead"), iar aserțiile
 * de aici, care cereau textul vechi, au rămas verzi. Exact scenariul de mai sus.
 *
 * De aceea aserțiile pe TEXTUL mesajului au fost scoase: vorbele sunt ale bazei,
 * nu ale acestui fișier. Rămân doar aserțiile pe FORMA gardului (există un
 * `RAISE EXCEPTION` pe vânzarea legată, unul pe contractul semnat), care descriu
 * ce a construit migrarea aia și e adevărat pentru totdeauna despre ea.
 *
 * Verified manually via Supabase Management API the day this trigger
 * landed (commit `baca0a3`):
 *   UPDATE stage='nonsense'  → "Etapă invalidă: nonsense"
 *   castigat→pierdut on a deal with linked sale → refuz cu mesaj în română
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
    // Forma gardului, nu vorbele lui: mesajul îl deține baza (vezi antetul).
    expect(sql).toMatch(/RAISE EXCEPTION\s+'[^']*vânzare înregistrată/);
  });

  it('checks for a signed contract on the same customer/car', () => {
    expect(sql).toMatch(/FROM public\.contracts/);
    expect(sql).toMatch(/AND status = 'signed'/);
    expect(sql).toMatch(/AND \(p_car_id IS NULL OR car_id = p_car_id\)/);
    expect(sql).toMatch(/RAISE EXCEPTION\s+'[^']*contract semnat/);
  });

  it('runs as SECURITY DEFINER with a pinned search_path', () => {
    // SECURITY DEFINER + pinned search_path is the project pattern for any
    // helper that reads cross-tenant tables (sales / contracts).
    expect(sql).toMatch(/SECURITY DEFINER/);
    expect(sql).toMatch(/SET search_path = public/);
  });
});
