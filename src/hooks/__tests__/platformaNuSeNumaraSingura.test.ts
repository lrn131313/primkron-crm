import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Platforma nu se numără pe ea însăşi ca al 12-lea client.
 *
 * # De ce e un risc
 *
 * De pe 11 aug 2026, PRIMKRON e un rând în `dealerships`. Aşa poate emite
 * facturi de abonament folosind seria, numerotarea şi e-Factura pe care le
 * foloseşte fiecare dealer — fără un modul de facturare paralel, care ar fi
 * însemnat săptămâni ca să obţinem ce avem deja.
 *
 * Preţul: nefiltrat, rândul apare în „total dealeri", în lista de dealeri şi în
 * raportul tău de venituri. Adică exact acolo unde te uiţi ca să ştii cum merge
 * afacerea.
 *
 * Comparaţie: brutarul care-şi pune pâinea lui de acasă în raportul de vânzări.
 * Nu fură nimic — dar cifra nu mai spune câţi clienţi are.
 *
 * # De ce un test care citeşte fişierul ca text
 *
 * Fiindcă greşeala nu e într-o interogare, ci în URMĂTOAREA. Cineva adaugă a
 * cincea listă de dealeri peste şase luni şi uită filtrul; nici `tsc`, nici
 * testele obişnuite n-ar spune nimic, iar cifra ar creşte în tăcere cu unu.
 *
 * Clasa asta de bug — o listă de locuri ţinută de mână care rămâne în urmă — a
 * fost măsurată de şapte ori în proiectul ăsta într-o săptămână. Testul nu ţine
 * o listă: se uită la FIECARE interogare pe `dealerships` din fişier şi cere ori
 * filtrul, ori o ţintire pe un singur rând (`.eq('id', …)`), care n-are nevoie
 * de el.
 */

const RADACINA = path.resolve(__dirname, '../../..');
const SURSA = readFileSync(path.join(RADACINA, 'src/hooks/useAdminData.ts'), 'utf-8');

/**
 * Fiecare interogare care porneşte de la `dealerships`, luată până la capătul
 * instrucţiunii.
 *
 * Capătul e primul `;` care urmează — lanţurile PostgREST sunt o singură
 * instrucţiune, oricâte rânduri ar avea.
 */
function interogarilePeDealerships(sursa: string): string[] {
  const bucati: string[] = [];
  const ancora = ".from('dealerships')";
  let i = sursa.indexOf(ancora);
  while (i !== -1) {
    const capat = sursa.indexOf(';', i);
    bucati.push(sursa.slice(i, capat === -1 ? sursa.length : capat));
    i = sursa.indexOf(ancora, i + ancora.length);
  }
  return bucati;
}

describe('listele din admin', () => {
  const interogari = interogarilePeDealerships(SURSA);

  it('control: chiar există interogări de verificat', () => {
    // Fără asta, o redenumire a tabelului ar goli lista şi testul de mai jos ar
    // trece pe gol — verdele cel mai periculos.
    expect(interogari.length).toBeGreaterThanOrEqual(4);
  });

  it('🟥 fiecare listă de dealeri sare peste platformă', () => {
    const fara = interogari.filter((q) => {
      const tinteșteUnRand = /\.eq\('id',/.test(q) || /\.delete\(\)/.test(q);
      return !tinteșteUnRand && !q.includes('is_platform');
    });

    expect(fara).toEqual([]);
  });

  it('filtrul e scris o singură dată, ca valoare cu nume', () => {
    // `.eq('is_platform', false)` scris de mână în cinci locuri e cinci şanse
    // să se scrie `true` din greşeală. Constanta se citeşte ca o frază.
    expect(SURSA).toMatch(/const FARA_PLATFORMA = false;/);
    expect(SURSA).not.toMatch(/\.eq\('is_platform',\s*(true|false)\)/);
  });
});
