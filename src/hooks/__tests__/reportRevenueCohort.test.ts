import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';

/**
 * Cohorta de venit a rapoartelor: DOAR documentele care sunt o vânzare.
 *
 * Până pe 2026-07-27 `useSignedContracts` filtra numai pe `status = 'signed'`,
 * fără niciun filtru de tip. Orice document marcat „Semnat" intra în venit cu
 * prețul lui întreg, iar un pachet cadru + Anexa 1 numără aceeași tranzacție de
 * două ori, fiindcă anexa moștenește prețul contractului.
 *
 * Măsurat pe baza reală (într-o tranzacție dată apoi rollback): o singură
 * vânzare de 21.900 se raporta ca 58.800, și ca 3 „vânzări" în loc de 1 — deci
 * și `avgDealSize` ieșea greșit. La momentul reparării erau ZERO contracte
 * semnate, deci nicio cifră istorică nu e afectată.
 *
 * Testul citește sursa fiindcă filtrul trăiește într-un lanț de query-builder
 * Supabase, care nu poate fi apelat fără rețea. E o gardă modestă — nu verifică
 * răspunsul serverului — dar prinde exact regresia care s-a întâmplat: ștergerea
 * liniei. Se completează cu alinierea la RPC de mai jos.
 */

const SURSA = fs.readFileSync(path.join(process.cwd(), 'src/hooks/useReportData.ts'), 'utf-8');

/** Corpul lui `useSignedContracts`, până la hook-ul următor. */
function corpulCohortei(): string {
  const start = SURSA.indexOf('const useSignedContracts');
  expect(start, '`useSignedContracts` a fost redenumit — actualizează testul').toBeGreaterThan(-1);
  const end = SURSA.indexOf('\nconst use', start + 10);
  return SURSA.slice(start, end === -1 ? SURSA.length : end);
}

describe('cohorta de venit a rapoartelor', () => {
  it('filtrează pe tipurile care SUNT o vânzare, nu doar pe status', () => {
    const corp = corpulCohortei();
    expect(corp).toContain("eq('status', 'signed')");
    expect(
      corp.includes("in('document_type', SALES_CONTRACT_TYPES)"),
      'Filtrul de tip a dispărut: orice ofertă/anexă/PV marcat „Semnat" intră în venit, ' +
        'iar un pachet cadru + Anexa 1 numără aceeași vânzare de două ori.'
    ).toBe(true);
  });

  it('folosește aceeași cohortă ca RPC-ul `get_monthly_sales`', () => {
    // Graficul lunar vine din RPC, tabelele din query-ul client-side. Dacă cele
    // două liste diverg, aceeași lună arată două cifre diferite în aceeași
    // pagină — fără ca nimic să semnaleze.
    const migrari = path.join(process.cwd(), 'supabase/migrations');
    const DEF = /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?get_monthly_sales/i;

    // Migrările se aplică în ordinea numelui (prefix de timp), deci ULTIMA care
    // redefinește funcția e cea în vigoare. Corpul se taie de la definiție până
    // la următorul CREATE FUNCTION — altfel regexul ar prinde `document_type`
    // din alt RPC aflat în același fișier (exact greșeala primei variante a
    // testului: fișierul `20260611120200` redefinește 22 de funcții).
    const corpuri = fs
      .readdirSync(migrari)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => fs.readFileSync(path.join(migrari, f), 'utf-8'))
      .filter((sql) => DEF.test(sql))
      .map((sql) => {
        const start = sql.search(DEF);
        const rest = sql.slice(start + 10);
        const next = rest.search(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION/i);
        return next === -1 ? sql.slice(start) : sql.slice(start, start + 10 + next);
      });

    expect(corpuri.length, 'nu am găsit migrarea care definește get_monthly_sales').toBeGreaterThan(
      0
    );

    const corpRpc = corpuri[corpuri.length - 1];
    const tipuriInRpc = corpRpc.match(/document_type\s+IN\s*\(([^)]*)\)/i)?.[1] ?? '';
    expect(tipuriInRpc, 'RPC-ul nu mai filtrează deloc pe document_type').not.toBe('');
    for (const tip of SALES_CONTRACT_TYPES) {
      expect(tipuriInRpc, `RPC-ul nu numără „${tip}", dar query-ul client-side da`).toContain(tip);
    }
  });
});
