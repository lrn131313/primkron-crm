import { execFileSync } from 'node:child_process';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Invalidări care nu nimeresc nimic.
 *
 * ## Ce se vedea
 *
 * Apeși comutatorul „Trimite facturile pe bune". Apare notificarea verde. Dar
 * comutatorul rămâne stins și textul de sub el spune în continuare „ești pe
 * probă". Dai refresh — abia atunci se mută.
 *
 * Nu era un comutator stricat. Salvarea reușise; ecranul citea în continuare
 * copia veche, fiindcă nimeni nu-i spusese s-o arunce.
 *
 * ## De ce
 *
 * Interogarea se înregistrează cu `['spv-settings', '<id-dealer>']`. Invalidarea
 * chema `queryKeys.spvSettings()` — fără id — care dădea
 * `['spv-settings', undefined]`. TanStack compară element cu element, vede
 * `undefined` lângă id, și renunță. Fără eroare, fără avertisment.
 *
 * E ca și cum ai striga într-o clasă „Popescu, cel fără prenume!". Există un
 * Popescu Ion, dar nu se ridică nimeni.
 *
 * ## Ce păzesc testele de mai jos
 *
 * Primul grup fixează REGULA, măsurată pe un `QueryClient` adevărat, ca să nu
 * ne mai bazăm pe ce credem că face biblioteca.
 *
 * Al doilea e cel care contează pe termen lung: scanează codul, găsește fiecare
 * `queryKeys.ceva()` chemat fără argument, și cere ca rezultatul să nu conțină
 * `undefined`. Adică: dacă mâine cineva invalidează o cheie nouă fără argument
 * și cheia aia n-a fost pregătită, testul pică AICI — nu peste trei luni, când
 * un dealer se plânge că ecranul nu se mișcă.
 */

const RADACINA = process.cwd();

describe('cum potrivește TanStack cheile — măsurat, nu presupus', () => {
  const invalidata = (cheieInterogare: unknown[], cheieFiltru: readonly unknown[]) => {
    const qc = new QueryClient();
    qc.setQueryData(cheieInterogare, 'ceva');
    qc.invalidateQueries({ queryKey: cheieFiltru });
    return qc.getQueryState(cheieInterogare)?.isInvalidated;
  };

  it('🟥 o cheie cu `undefined` NU nimerește interogarea cu id', () => {
    // Cauza exactă a comutatorului care nu se mișca.
    expect(invalidata(['spv-settings', 'abc-123'], ['spv-settings', undefined])).toBe(false);
  });

  it('✅ prefixul scurt nimerește interogarea cu id', () => {
    expect(invalidata(['spv-settings', 'abc-123'], ['spv-settings'])).toBe(true);
  });

  it('✅ cheia completă nimerește interogarea ei', () => {
    expect(invalidata(['spv-settings', 'abc-123'], ['spv-settings', 'abc-123'])).toBe(true);
  });
});

describe('cheile chemate fără argument se scurtează la prefix', () => {
  /** Numele fiecărei chei invalidate FĂRĂ argument, oriunde în `src/`. */
  const chemateFaraArgument = (): string[] => {
    const iesire = execFileSync(
      'grep',
      [
        '-rhoE',
        'queryKeys\\.[a-zA-Z]+\\(\\)',
        '--include=*.ts',
        '--include=*.tsx',
        `${RADACINA}/src`,
      ],
      { encoding: 'utf8', maxBuffer: 40 * 1024 * 1024 }
    );
    const nume = new Set<string>();
    for (const linie of iesire.split('\n')) {
      const m = linie.match(/^queryKeys\.([a-zA-Z]+)\(\)$/);
      if (m) nume.add(m[1]);
    }
    return [...nume].sort();
  };

  it('găsește chei chemate fără argument (altfel testul nu păzește nimic)', () => {
    // Control negativ pe unealta însăşi: dacă `grep` nu mai găseşte nimic —
    // pentru că s-a schimbat structura, nu pentru că s-a reparat codul —
    // testul de mai jos ar trece degeaba.
    expect(chemateFaraArgument().length).toBeGreaterThan(5);
  });

  it('🟥 niciuna nu produce `undefined` în cheie', () => {
    const vinovate: string[] = [];

    for (const nume of chemateFaraArgument()) {
      const construieste = (queryKeys as Record<string, unknown>)[nume];
      if (typeof construieste !== 'function') continue;
      const cheie = (construieste as () => readonly unknown[])();
      if (cheie.some((bucata) => bucata === undefined)) vinovate.push(nume);
    }

    // Mesajul spune exact ce ai de făcut, ca să nu trebuiască să reciteşti
    // comentariul de sus: cheia trece prin `prefixSauIntreaga` în `queryKeys.ts`.
    expect(
      vinovate,
      'Chei invalidate fără argument care ies cu `undefined`, deci nu nimeresc nimic: ' +
        `${vinovate.join(', ')}. Treci-le prin \`prefixSauIntreaga\` în src/lib/queryKeys.ts.`
    ).toEqual([]);
  });
});
