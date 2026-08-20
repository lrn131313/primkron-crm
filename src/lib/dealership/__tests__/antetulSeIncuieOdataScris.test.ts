import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Ce completezi la configurare rămâne aşa.
 *
 * # Hotărârea ownerului (20 aug 2026)
 *
 * *„Odata ce ai completat onboarding-ul, acele date se blocheaza si nu mai pot
 * fi editate. Daca vor sa schimbe ceva, contacteaza suportul."*
 *
 * Şi, despre conturi: *„Daca vrea sa mai adauge un cont bancar, trebuie sa ne
 * contacteze deoarece noi trebuie sa mapam si pe facturi si tot. El nu va putea
 * adauga independent inca un cont bancar din setari."*
 *
 * # Ce se vedea înainte
 *
 * HardTech Motors are configurarea terminată din 5 februarie. Măsurat pe bază
 * ca proprietar real, în tranzacţii anulate: îşi putea schimba calitatea de
 * plătitor de TVA, site-ul şi reprezentantul legal, şi îşi putea adăuga singur
 * al doilea cont bancar. Toate ajung pe hârtii semnate.
 *
 * # Ce s-a schimbat faţă de prima variantă
 *
 * Prima variantă îngheţa doar rubricile DEJA SCRISE, ca să nu rămână cineva
 * blocat cu o rubrică goală. Ownerul a arătat de ce e greşit: rândurile alea
 * erau de test, iar cine rămâne cu o rubrică goală NU e blocat — echipa
 * Primkron i-o completează. Aşa că lacătul se uită acum la un singur lucru:
 * **s-a terminat configurarea?**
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

const fisiereleMigrarilor = () =>
  readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();

function migrareaVie(simbol: string): string {
  const potrivite = fisiereleMigrarilor().filter((f) =>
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

/**
 * Exact ce scrie configurarea în `dealerships`.
 *
 * Lista NU e inventată aici: e culeasă din cele două salvări din
 * `OnboardingPage.tsx` — `handleStep1` şi `handleStepDocuments`. Dacă
 * configurarea începe să ceară o rubrică nouă, ea trebuie să apară şi în lacăt,
 * altfel rămâne singura rubrică pe care dealerul o poate rescrie după.
 */
const SCRISE_LA_CONFIGURARE = [
  'company_name',
  'cui',
  'reg_commerce',
  'capital_social',
  'vat_payer',
  'address',
  'city',
  'county',
  'postal_code',
  'phone',
  'email',
  'website',
  'bank_accounts',
  'representative_name',
  'representative_title',
];

describe('lacătul datelor de configurare', () => {
  it.each(SCRISE_LA_CONFIGURARE)('🟥 `%s` e păzit', (camp) => {
    expect(sql).toMatch(new RegExp(`'${camp}'`));
  });

  it('🟥 lista trăieşte O SINGURĂ dată — ieşirea rapidă o citeşte pe aceeaşi', () => {
    /* Când erau două liste (una pentru „s-a mişcat ceva?", alta pentru mesaj),
       una rămânea în urmă. Acum ambele merg prin `v_campuri`, iar comparaţia se
       face pe `to_jsonb(old/new)`, nu pe nume scrise a doua oară. */
    for (const camp of SCRISE_LA_CONFIGURARE) {
      expect(sql.match(new RegExp(`'${camp}'`, 'g'))).toHaveLength(1);
    }
    expect(sql).toMatch(/to_jsonb\(old\)/);
    expect(sql).toMatch(/to_jsonb\(new\)/);
  });

  it('🟥 „gol" scris în două feluri nu e o schimbare', () => {
    /* HardTech n-are cod poştal în bază (`null`), dar formularul îl trimite
       drept text gol (`''`) — un `<input>` nu poate ţine „nimic". Lacătul
       compara brut, citea o schimbare şi refuza TOATĂ salvarea, inclusiv
       rubricile lăsate deschise anume pentru el (seria buletinului).
       Măsurat pe bază ca proprietar HardTech, în tranzacţie anulată. */
    expect(sql).toMatch(/jsonb_typeof\(v_a\)\s*=\s*'string'/);
    expect(sql).toMatch(/jsonb_typeof\(v_b\)\s*=\s*'string'/);
    expect(sql).toMatch(/btrim\(v_a #>> '\{\}'\)\s*=\s*''/);
    expect(sql).toMatch(/btrim\(v_b #>> '\{\}'\)\s*=\s*''/);
    // Lista goală înseamnă tot „niciun cont", nu „alte conturi".
    expect(sql).toMatch(/v_a\s*=\s*'\[\]'::jsonb/);
    expect(sql).toMatch(/v_b\s*=\s*'\[\]'::jsonb/);
    // Şi comparaţia brută, care citea `null` ≠ `''`, nu mai există.
    expect(sql).not.toMatch(/v_nou\s*->\s*v_campuri\[i\]\[1\]\s*is distinct from/);
  });

  it('🟥 conturile bancare se încuie TOATE, nu doar primul', () => {
    // „El nu va putea adauga independent inca un cont bancar din setari."
    expect(sql).not.toMatch(/bank_accounts\s*->\s*0/);
  });

  it('🟥 lacătul se uită la configurarea TERMINATĂ, nu la rubrica plină', () => {
    expect(sql).toMatch(/onboarding_progress[\s\S]{0,160}is_complete/);
    // Nicio scăpare per rubrică: „gol → se poate completa" a fost scoasă.
    expect(sql).not.toMatch(/coalesce\(trim\(old\./);
    expect(sql).not.toMatch(/old\.capital_social is not null/);
  });

  it('🟥 uşa de scăpare e echipa Primkron, şi doar ea', () => {
    expect(sql).toMatch(/is_saas_admin\s*\(/);
    expect(sql).toMatch(/office@primkron\.ro/);
  });

  it('🟥 declanşatorul e chiar PUS pe masă — şi nescos de atunci', () => {
    /* Un paznic angajat fără tură nu păzeşte nimic. Se caută prin TOATE
       migrările, în ordine, fiindcă funcţia se rescrie fără să se remonteze
       declanşatorul — ultima migrare care scrie funcţia poate să n-aibă
       `create trigger` deloc. */
    let montat = false;
    for (const f of fisiereleMigrarilor()) {
      const text = faraComentarii(readFileSync(path.join(MIGRARI, f), 'utf8'));
      if (
        /create trigger \w+\s+before update on public\.dealerships[\s\S]{0,200}_antetul_firmei_se_incuie_odata_scris/i.test(
          text
        )
      ) {
        montat = true;
      }
      if (/drop trigger[^;]*dealerships_antetul_se_incuie/i.test(text)) {
        montat = false;
      }
    }
    expect(montat).toBe(true);
  });
});
