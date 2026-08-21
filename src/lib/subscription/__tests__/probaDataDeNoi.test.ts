import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { eProbaDataDeNoi, MOTIV_ACORDAT, MOTIV_PLATA } from '../probaDataDeNoi';

/**
 * „E o probă DATĂ de noi, şi încă merge?"
 *
 * # 🟥 Ce se vedea
 *
 * În panou stătea un card „N trial expiră în <7 zile", plus un filtru „Trial"
 * în lista de dealeri. Amândouă căutau starea `trial`. Numai că drumul prin
 * care un om din Primkron dă un plan din panou scrie starea `active`, nu
 * `trial`.
 *
 * Măsurat pe bază, 21 aug 2026: **ZERO** rânduri cu `status = 'trial'` în toată
 * baza. Deci: dai o probă de 40 de zile, cardul arată 0, iar apăsarea lui duce
 * într-o listă goală. Un paznic angajat fără tură — a şaptea oară aici.
 *
 * # Ce se întreabă acum
 *
 * CALEA pe care a intrat dreptul de acces, un CUVÂNT scris de bază:
 * „acordat" (l-a dat un om din Primkron) vs „plata" (a răspuns casa de marcat).
 *
 * Când dealerul plăteşte pe site, baza mută SINGURĂ motivul pe „plata" — deci
 * semnul „Manual" se stinge fără să-l şteargă nimeni. Asta a cerut ownerul:
 * „daca au platit dupa pe site sa nu mai apara ca manual".
 */

const zile = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

describe('eProbaDataDeNoi', () => {
  it('🟥 planul dat de noi, care încă merge, E o probă', () => {
    expect(
      eProbaDataDeNoi({ motiv: MOTIV_ACORDAT, status: 'active', current_period_end: zile(3) })
    ).toBe(true);
  });

  it('🟥 după ce plăteşte pe site nu mai e „manual" — baza mută motivul', () => {
    expect(
      eProbaDataDeNoi({ motiv: MOTIV_PLATA, status: 'active', current_period_end: zile(3) })
    ).toBe(false);
  });

  it('proba TERMINATĂ nu mai e o probă care expiră — e una expirată', () => {
    expect(
      eProbaDataDeNoi({ motiv: MOTIV_ACORDAT, status: 'active', current_period_end: zile(-1) })
    ).toBe(false);
  });

  it('starea `expired` bate orice, oricât de departe ar fi ziua de final', () => {
    expect(
      eProbaDataDeNoi({ motiv: MOTIV_ACORDAT, status: 'expired', current_period_end: zile(30) })
    ).toBe(false);
  });

  it('un rând vechi, fără motiv scris, NU e o probă de-a noastră', () => {
    /* „Nu ştiu pe ce cale a intrat" nu se citeşte „e de la noi". Toate cele 6
       rânduri din bază erau aşa, măsurat 21 aug 2026. */
    expect(eProbaDataDeNoi({ motiv: null, status: 'active', current_period_end: zile(3) })).toBe(
      false
    );
  });

  it('fără abonament, nicio probă', () => {
    expect(eProbaDataDeNoi(null)).toBe(false);
    expect(eProbaDataDeNoi(undefined)).toBe(false);
  });
});

describe('🟥 regula din cod şi cea din bază nu se despart', () => {
  /* Aceeaşi întrebare trăieşte în două limbi: TypeScript (ecranul) şi PL/pgSQL
     (cardul din panou). Nu se pot împărţi un fişier, deci se ţin faţă în faţă
     aici. Proba citeşte migrarea, nu o copie a ei. */
  const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');

  const migrareaVie = (simbol: string): string => {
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
  };

  const sql = migrareaVie('e_proba_data_de_noi');

  it('baza compară acelaşi CUVÂNT ca ecranul', () => {
    expect(sql).toMatch(new RegExp(`p_motiv[^=]*=\\s*'${MOTIV_ACORDAT}'`));
  });

  it('🟥 rubrica goală se citeşte „nu", nu „nu ştiu"', () => {
    /* Măsurat pe bază, 21 aug 2026: cu `p_motiv = 'acordat'` gol-pe-gol, regula
       întorcea NULL, iar întrebarea „cine NU e în probă?" ieşea cu 0 din 6
       dealeri. Ecranul, în schimb, răspunde `false` pe acelaşi rând — două
       răspunsuri diferite la aceeaşi întrebare. `coalesce` scoate „nu ştiu".

       Controlul negativ: scoate `coalesce` din migrare şi proba asta cade. */
    expect(sql).toMatch(/coalesce\(\s*p_motiv\s*,\s*''\s*\)\s*=\s*'acordat'/i);
    expect(eProbaDataDeNoi({ motiv: null, status: 'active', current_period_end: zile(3) })).toBe(
      false
    );
  });

  it('baza întreabă „mai e deschisă uşa?" cu funcţia porţii, nu cu una a ei', () => {
    expect(sql).toMatch(/abonamentul_da_acces\(p_status,\s*p_period_end\)/);
  });

  it('🟥 cardul din panou numără prin regulă, nu după starea `trial`', () => {
    /* Controlul negativ care contează: dacă cineva pune la loc `status = 'trial'`,
       cardul redevine mut şi proba asta cade. Se citeşte migrarea care scrie
       PANOUL — nu cea care scrie regula; regula nu numără pe nimeni. */
    /* Şi niciun contor din panou nu se mai uită la starea moartă: nici cardul
       de alertă, nici pătratul „În probă" din capul paginii. Comentariile
       POVESTESC bugul, deci se taie întâi — altfel paza se sperie de descrierea
       hoţului. */
    const migrari = readdirSync(MIGRARI)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const ultimaCare = (simbol: string) =>
      migrari
        .filter((f) =>
          readFileSync(path.join(MIGRARI, f), 'utf8').includes(`FUNCTION public.${simbol}(`)
        )
        .pop();
    const stats = readFileSync(
      path.join(MIGRARI, ultimaCare('admin_dashboard_stats') as string),
      'utf8'
    )
      .split('\n')
      .map((r) => r.replace(/--.*$/, ''))
      .join('\n');
    expect(stats).not.toMatch(/s\.status\s*=\s*'trial'/);
    expect(stats).toMatch(/e_proba_data_de_noi\(s\.motiv,\s*s\.status,\s*s\.current_period_end\)/);
    expect(stats.match(/e_proba_data_de_noi/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
