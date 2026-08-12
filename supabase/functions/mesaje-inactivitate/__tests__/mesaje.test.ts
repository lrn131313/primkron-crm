import { describe, expect, it } from 'vitest';

import {
  compuneMesajul,
  dataRomaneste,
  intoarcerea,
  inventarul,
  PRAGURI,
  type RandDeScris,
  ziuaStergerii,
} from '../mesaje';

/**
 * Cele cinci mesaje care încearcă să aducă dealerul înapoi.
 *
 * 🟥 De ce există fişierul ăsta: funcţiile de margine (`supabase/functions/`)
 * nu intrau nici în `tsc`, nici în Vitest — măsurat ca gaură a proiectului.
 * Textele astea ajung la clienţi reali şi conţin DATE şi PROMISIUNI. O dată
 * greşită cu o zi sau o promisiune despre arhivă unde nu trebuie sunt exact
 * felul de greşeli pe care nu le vezi până le citeşte clientul.
 */

const CICLU = '2026-06-01T14:33:03.000Z';

const rand = (peste: Partial<RandDeScris> = {}): RandDeScris => ({
  dealership_id: 'f-1',
  nume_firma: 'Auto Test SRL',
  ciclu_din: CICLU,
  zile_inactiv: 14,
  ziua: 14,
  sarite: [],
  email_patron: 'patron@exemplu.ro',
  nume_patron: 'Ion Popescu',
  plan_code: 'premium',
  masini: 47,
  clienti: 213,
  contracte: 18,
  facturi: 5,
  ...peste,
});

describe('ziua ştergerii — 90 de zile de la pornirea numărătorii', () => {
  it('cade exact la 90 de zile, nu la 89 sau 91', () => {
    const zile = (ziuaStergerii(CICLU).getTime() - new Date(CICLU).getTime()) / 86400000;
    expect(zile).toBe(90);
  });

  /* Toate mesajele de la 60 încolo scriu data. Trebuie să fie ACEEAŞI dată în
     toate — altfel omul primeşte două termene diferite şi nu ştie pe care să-l
     creadă. */
  it('toate mesajele care pomenesc data scriu aceeaşi zi', () => {
    const data = dataRomaneste(ziuaStergerii(CICLU));
    for (const ziua of [60, 83, 89]) {
      const m = compuneMesajul(rand({ ziua }));
      expect(m).not.toBeNull();
      const tot = [m?.subiect, ...(m?.paragrafe ?? [])].join(' ');
      expect(tot).toContain(data);
    }
  });

  it('data e scrisă româneşte, nu ca un calculator', () => {
    expect(dataRomaneste(new Date('2026-08-30T00:00:00Z'))).toBe('30 august 2026');
  });
});

describe('inventarul — nu înşirăm zerouri', () => {
  it.each([
    [
      { masini: 47, clienti: 213, contracte: 18, facturi: 5 },
      '47 mașini, 213 clienți, 18 contracte și 5 facturi',
    ],
    [{ masini: 0, clienti: 7, contracte: 2, facturi: 0 }, '7 clienți și 2 contracte'],
    [{ masini: 1, clienti: 0, contracte: 0, facturi: 0 }, '1 mașină'],
    [{ masini: 0, clienti: 1, contracte: 0, facturi: 0 }, '1 client'],
  ])('%o → „%s”', (numere, asteptat) => {
    expect(inventarul(numere)).toBe(asteptat);
  });

  /* Zero peste tot: nu scriem „0 mașini". Lista de valoare goală înseamnă că
     mesajul trebuie să vorbească despre cont, nu despre inventar. */
  it('firma fără nimic nu primeşte o listă de zerouri', () => {
    expect(inventarul({ masini: 0, clienti: 0, contracte: 0, facturi: 0 })).toBe('');
    const m = compuneMesajul(rand({ masini: 0, clienti: 0, contracte: 0, facturi: 0 }));
    expect(m?.paragrafe.join(' ')).not.toContain('0 mașini');
  });
});

describe('ce spune fiecare mesaj', () => {
  /* 🟥 Decizia ownerului: arhiva EXISTĂ din ziua 14, dar despre ea vorbim abia
     din ziua 60. La 14 zile omul e cel mai uşor de recâştigat, iar un mesaj
     despre arhivă concurează cu cel despre reactivare. */
  it.each([14, 30])('mesajul de ziua %i NU pomeneşte arhiva', (ziua) => {
    const m = compuneMesajul(rand({ ziua }));
    expect([m?.subiect, m?.titlu, ...(m?.paragrafe ?? [])].join(' ').toLowerCase()).not.toContain(
      'arhiv'
    );
  });

  it.each([60, 83, 89])('mesajul de ziua %i spune unde e arhiva şi până când', (ziua) => {
    const m = compuneMesajul(rand({ ziua }));
    const tot = m?.paragrafe.join(' ') ?? '';
    expect(tot.toLowerCase()).toContain('arhiv');
    expect(tot).toContain('primkron.ro');
  });

  /* Avertismentele contractuale pleacă indiferent de dezabonare. Altfel cineva
     se dezabonează la ziua 30 şi îşi pierde datele fără nicio veste. */
  it.each([
    [14, false],
    [30, false],
    [60, false],
    [83, true],
    [89, true],
  ])('ziua %i: contractual=%s', (ziua, asteptat) => {
    expect(compuneMesajul(rand({ ziua }))?.contractual).toBe(asteptat);
  });

  /* 🟥 Ziua 90 spune „s-a şters". O trimite cine chiar şterge, nu un calendar. */
  it('ziua 90 nu se compune aici', () => {
    expect(compuneMesajul(rand({ ziua: 90 }))).toBeNull();
  });

  it('o zi care nu e prag nu produce niciun mesaj', () => {
    for (const ziua of [1, 13, 15, 45, 88, 120]) {
      expect(compuneMesajul(rand({ ziua }))).toBeNull();
    }
  });

  it('fiecare prag din listă are ori mesaj, ori un motiv să n-aibă', () => {
    for (const prag of PRAGURI) {
      const m = compuneMesajul(rand({ ziua: prag }));
      if (prag === 90) expect(m).toBeNull();
      else expect(m).not.toBeNull();
    }
  });

  it('foloseşte prenumele, nu numele întreg', () => {
    expect(compuneMesajul(rand({ nume_patron: 'Ion Popescu' }))?.paragrafe[0]).toBe('Bună, Ion,');
  });

  it('fără nume, salută fără să lase un gol', () => {
    for (const nume of [null, '', '   ']) {
      expect(compuneMesajul(rand({ nume_patron: nume }))?.paragrafe[0]).toBe('Bună,');
    }
  });

  /* Un nume cu `<script>` în el n-are ce căuta nescăpat într-un e-mail HTML. */
  it('numele nu poate injecta HTML', () => {
    const m = compuneMesajul(rand({ nume_patron: '<script>rau()</script>' }));
    expect(m?.paragrafe[0]).not.toContain('<script>');
    expect(m?.paragrafe[0]).toContain('&lt;script&gt;');
  });

  it('fiecare mesaj are UN singur buton', () => {
    for (const ziua of [14, 30, 60, 83, 89]) {
      expect(compuneMesajul(rand({ ziua }))?.buton).toBe('Reia abonamentul');
    }
  });
});

describe('unde îl trimitem înapoi', () => {
  it.each([
    ['basic', 'https://primkron.ro/plata?plan=silver'],
    ['premium', 'https://primkron.ro/plata?plan=gold'],
    ['enterprise', 'https://primkron.ro/plata?plan=platinum'],
  ])('planul „%s” duce la %s', (cod, asteptat) => {
    expect(intoarcerea(cod, 'https://primkron.ro')).toBe(asteptat);
  });

  /* Fără plan cunoscut nu ghicim: mai bine o alegere în plus decât un link care
     îi ia alţi bani decât se aştepta. */
  it.each([null, 'saas_admin', 'ceva-inventat'])('planul „%s” cade pe lista de planuri', (cod) => {
    expect(intoarcerea(cod, 'https://primkron.ro')).toBe('https://primkron.ro/planuri');
  });
});
