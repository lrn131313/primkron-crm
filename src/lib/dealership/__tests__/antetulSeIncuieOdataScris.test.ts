import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Antetul de pe factură se completează O DATĂ şi rămâne.
 *
 * # Hotărârea ownerului (20 aug 2026)
 *
 * *„Avem nevoie sa stim ca odata setate niste date, ele raman acolo neputand fi
 * modificate. Daca vor modificari la firma sau facturi/documente, ne cauta pe
 * noi."*
 *
 * # Ce se vedea înainte
 *
 * Probat pe bază ca PROPRIETAR real, după onboarding terminat: adresa, numărul
 * din registrul comerţului, capitalul social, contul bancar, telefonul şi
 * e-mailul se puteau rescrie oricând. Doar denumirea şi CUI-ul erau încuiate.
 * Adică tot antetul care se tipăreşte pe cele 23 de facturi de maşină.
 *
 * # De ce proba se uită la migrare
 *
 * Regula trăieşte în PL/pgSQL, unde `tsc` n-are ce vedea. Registrul migrărilor
 * garantează că discul şi baza sunt acelaşi lucru, deci ultima migrare care
 * (re)scrie funcţia E funcţia vie. Purtarea a fost măsurată pe bază, nu aici.
 *
 * ⚠️ Comentariile se taie ÎNTÂI — şi `--`, şi bloc. Migrarea povesteşte ce era
 * greşit, deci scrie chiar textul vechi.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');

function migrareaVie(simbol: string): string {
  const potrivite = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(MIGRARI, f), 'utf8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  return readFileSync(path.join(MIGRARI, potrivite[potrivite.length - 1]), 'utf8');
}

const faraComentarii = (sql: string) =>
  sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');

const LACAT = '_antetul_firmei_se_incuie_odata_scris';
const sql = faraComentarii(migrareaVie(LACAT));

/** Fiecare câmp care se tipăreşte pe antetul facturii, cu numele lui din bază. */
const CAMPURI_DE_PE_FACTURA = [
  'company_name',
  'cui',
  'reg_commerce',
  'address',
  'city',
  'county',
  'postal_code',
  'phone',
  'email',
  'capital_social',
];

describe('lacătul antetului de firmă', () => {
  it.each(CAMPURI_DE_PE_FACTURA)('🟥 `%s` e păzit', (camp) => {
    expect(sql).toMatch(
      new RegExp(`new\\.${camp}\\s+is\\s+distinct\\s+from\\s+old\\.${camp}`, 'i')
    );
  });

  it('🟥 şi contul bancar de pe factură — primul, nu toate', () => {
    // Al doilea şi al treilea cont se pot adăuga oricând: nu schimbă ce scrie pe
    // hârtie, iar conturile multiple sunt o funcţie livrată.
    expect(sql).toMatch(/bank_accounts\s*->\s*0/);
  });

  it('🟥 un câmp GOL se poate completa — altfel jumătate din dealeri rămân blocaţi', () => {
    /* Măsurat înainte de a pune lacătul: 4 din 6 dealeri n-aveau capital social,
       iar doi n-aveau nimic completat. Încuiate goale, n-ar mai fi putut emite
       nicio factură (poarta `antetul_legal_lipsa` cere capitalul) şi n-ar fi
       avut nicio cale de reparaţie. */
    expect(sql).toMatch(/coalesce\(trim\(old\.address\), ''\)\s*<>\s*''/);
    expect(sql).toMatch(/old\.capital_social is not null and old\.capital_social > 0/);
  });

  it('🟥 marcajele de la provizionare numără drept GOL', () => {
    // Un CUI `TEMP_…` sau o denumire „Companie nouă" nu sunt date reale — dacă
    // le-am trata ca scrise, dealerul s-ar naşte încuiat cu ele pe factură.
    expect(sql).toMatch(/TEMP\\_%/);
    expect(sql).toMatch(/Companie nouă/);
  });

  it('🟥 uşa de scăpare e echipa Primkron, şi doar ea', () => {
    // „Daca vor modificari la firma sau facturi/documente, ne cauta pe noi."
    expect(sql).toMatch(/is_saas_admin\s*\(/);
    expect(sql).toMatch(/office@primkron\.ro/);
  });

  it('cât ţine onboarding-ul, omul îşi corectează liber ce a greşit la tastat', () => {
    expect(sql).toMatch(/onboarding_progress[\s\S]{0,120}is_complete/);
  });

  it('🟥 declanşatorul e chiar PUS pe masă — nu doar scris', () => {
    // Un paznic angajat fără tură nu păzeşte nimic.
    const text = migrareaVie(LACAT);
    expect(text).toMatch(
      /create trigger \w+\s+before update on public\.dealerships[\s\S]{0,160}_antetul_firmei_se_incuie_odata_scris/i
    );
  });
});
