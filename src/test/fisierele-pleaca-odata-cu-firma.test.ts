import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Fişierele firmei pleacă odată cu firma.
 *
 * ## Ce se vedea, până pe 16 aug 2026
 *
 * Ştergeai o firmă. Rândurile ei plecau din bază. Fişierele ei — pozele
 * maşinilor, actele scanate, contractele — rămâneau pe server. Pentru
 * totdeauna. Măsurat: **4 dosare orfane, 25 de fişiere**, ale unor firme care
 * nu mai existau.
 *
 * Şi nimic nu se plângea. Trei încuietori pe acelaşi drum, toate stricate:
 *
 *   1. Declanşatorul cerea adresa proiectului din seif sub numele
 *      `supabase_url`; în seif ea stă sub `project_url`. Negăsind-o, dădea un
 *      `WARNING` pe care nu-l citeşte nimeni şi lăsa ştergerea să treacă.
 *   2. Funcţia compara cheia de server LITERĂ CU LITERĂ. Supabase are două
 *      generaţii de chei, amândouă bune; cea trimisă nu era identică cu cea
 *      primită de funcţie ⇒ 401.
 *   3. Funcţia curăţa UN SINGUR depozit (`dealership_assets`), scris de mână.
 *      Firma are fişiere în mai multe.
 *
 * Testul ăsta nu poate şterge firme adevărate, deci se uită la COD: verifică
 * să nu se întoarcă niciuna dintre cele trei greşeli.
 *
 * ⚠️ Comentariile se taie înainte de căutare. Altfel explicaţiile de mai sus
 * ar declanşa singure alarma — greşeală făcută de două ori în aceeaşi zi.
 */

const RADACINA = join(__dirname, '..', '..');

/** Codul, fără comentarii — ce face programul, nu ce scrie despre el. */
function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** La fel, pentru SQL: acolo comentariul începe cu două liniuţe. */
function doarSql(sursa: string): string {
  return sursa
    .split('\n')
    .map((linie) => linie.replace(/--.*$/, ''))
    .join('\n');
}

function citeste(caleRelativa: string): string {
  return readFileSync(join(RADACINA, caleRelativa), 'utf8');
}

const FUNCTIA = 'supabase/functions/cleanup-dealership-storage/index.ts';
const MIGRAREA = 'supabase/migrations/20260815220227_seiful_tinea_cheia_sub_alt_nume.sql';

describe('fişierele firmei pleacă odată cu firma', () => {
  describe('1. declanşatorul găseşte cheile din seif', () => {
    const cod = doarSql(citeste(MIGRAREA));

    it('caută adresa sub numele care CHIAR e în seif', () => {
      expect(cod).toContain('project_url');
    });

    it('acceptă şi numele vechi, ca să nu depindă de o literă', () => {
      expect(cod).toContain('supabase_url');
    });

    it('OPREŞTE ştergerea dacă nu are configuraţie, nu doar avertizează', () => {
      expect(cod).toMatch(/raise\s+exception/i);
      // Un `WARNING` aici a fost exact greşeala: ştergere „reuşită", fişiere orfane.
      expect(cod).not.toMatch(/raise\s+warning/i);
    });
  });

  describe('2. poarta se uită la DREPT, nu la şirul de caractere', () => {
    const sursa = citeste(FUNCTIA);
    const cod = doarCodul(sursa);

    it('cere rolul `service_role` din jeton', () => {
      expect(cod).toContain("=== 'service_role'");
    });

    it('lasă cheia publică afară — ea are alt rol', () => {
      // Controlul negativ adevărat s-a făcut pe viu (401 cu cheia publică);
      // aici păzim doar ca verificarea de rol să nu dispară din cod.
      expect(cod).toMatch(/role\s*===\s*'service_role'/);
    });

    it('nu se sprijină DOAR pe egalitatea de chei', () => {
      const doarEgalitate =
        cod.includes("=== 'service_role'") === false &&
        cod.includes("Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')");
      expect(doarEgalitate).toBe(false);
    });
  });

  describe('3. depozitele nu se mai scriu de mână', () => {
    const cod = doarCodul(citeste(FUNCTIA));

    it('întreabă baza ce fişiere are firma', () => {
      expect(cod).toContain('ce_fisiere_are_firma');
    });

    it('nu mai are niciun nume de depozit scris în cod', () => {
      // `.from('<depozit>')` pe storage — singurul nume permis e cel venit din
      // bază, adică o variabilă, nu un şir.
      const depoziteScriseDeMana = [...cod.matchAll(/storage\s*\.from\(\s*'([^']+)'\s*\)/g)].map(
        (m) => m[1]
      );
      expect(depoziteScriseDeMana).toEqual([]);
    });

    it('şterge depozit cu depozit, din ce a întors baza', () => {
      expect(cod).toMatch(/storage\.from\(\s*depozit\s*\)/);
    });
  });

  describe('4. poarta Supabase rămâne pornită', () => {
    it('nimeni n-a stins `verify_jwt` pentru funcţia asta', () => {
      // Verificarea de rol de mai sus e sigură DOAR fiindcă poarta Supabase
      // verifică semnătura înainte. Fără ea, oricine îşi scrie singur rolul.
      let config = '';
      try {
        config = citeste('supabase/config.toml');
      } catch {
        config = '';
      }
      const areOprire =
        /\[functions\.cleanup-dealership-storage\][\s\S]{0,200}?verify_jwt\s*=\s*false/.test(
          config
        );
      expect(areOprire).toBe(false);
    });
  });
});
