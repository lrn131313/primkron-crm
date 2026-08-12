import { describe, expect, it } from 'vitest';

import {
  cateRanduri,
  dataRomaneste,
  deCeNuSeSterge,
  type FirmaStearsa,
  html,
  mesajulDeZiua90,
  scapaHtml,
} from '../stergere';

const FIRMA: FirmaStearsa = {
  denumire: 'Auto Ardeal SRL',
  cui: 'RO12345678',
  emailPatron: 'patron@example.ro',
  randuri: 3514,
  mese: 54,
  fisiere: 75,
  conturiSterse: 2,
};

const ACUM = '2026-08-12T07:00:00.000Z';

describe('mesajulDeZiua90', () => {
  it('spune ce s-a întâmplat, cu numele firmei în subiect', () => {
    expect(mesajulDeZiua90(FIRMA, ACUM).subiect).toBe('Datele Auto Ardeal SRL au fost șterse');
  });

  it('spune data ştergerii', () => {
    expect(mesajulDeZiua90(FIRMA, ACUM).corp[0]).toContain('12 august 2026');
  });

  it('spune cifrele, nu vorbe — omul trebuie să ştie cât a pierdut', () => {
    const corp = mesajulDeZiua90(FIRMA, ACUM).corp.join(' ');
    expect(corp).toContain('3514');
    expect(corp).toContain('54');
    expect(corp).toContain('75');
  });

  it('spune pe faţă că nu există copie de rezervă', () => {
    expect(mesajulDeZiua90(FIRMA, ACUM).corp.join(' ')).toContain('nu există copie de rezervă');
  });

  it('spune că îi rămâne contul — altfel omul crede că a pierdut şi accesul', () => {
    expect(mesajulDeZiua90(FIRMA, ACUM).corp.join(' ')).toContain(
      'Contul dumneavoastră de autentificare rămâne'
    );
  });

  it('spune că a plecat şi arhiva, ca să nu o mai caute', () => {
    expect(mesajulDeZiua90(FIRMA, ACUM).corp.join(' ')).toContain('Arhiva');
  });

  it('nu-l îmbie înapoi: fără buton de plată, fără „reia abonamentul"', () => {
    const corp = mesajulDeZiua90(FIRMA, ACUM).corp.join(' ').toLowerCase();
    expect(corp).not.toContain('reia abonamentul');
    expect(corp).not.toContain('plătește');
    expect(corp).not.toContain('/plata');
  });

  it('pomeneşte conturile colegilor doar când chiar au fost şterse', () => {
    expect(mesajulDeZiua90(FIRMA, ACUM).corp.join(' ')).toContain('Conturile colegilor');
    expect(mesajulDeZiua90({ ...FIRMA, conturiSterse: 0 }, ACUM).corp.join(' ')).not.toContain(
      'Conturile colegilor'
    );
  });

  it('o firmă fără denumire nu iese cu un gol în mijlocul frazei', () => {
    const m = mesajulDeZiua90({ ...FIRMA, denumire: null, cui: null }, ACUM);
    expect(m.subiect).toBe('Datele firma dumneavoastră au fost șterse');
    expect(m.corp[0]).not.toContain('  ');
  });

  it('o firmă fără CUI nu scrie „CUI null"', () => {
    expect(mesajulDeZiua90({ ...FIRMA, cui: null }, ACUM).corp[0]).not.toContain('CUI');
  });
});

describe('html', () => {
  it('scrie toate paragrafele', () => {
    const m = mesajulDeZiua90(FIRMA, ACUM);
    const h = html(m);
    for (const p of m.corp) expect(h).toContain(p.slice(0, 25));
  });

  it('numele firmei nu poate injecta cod', () => {
    const m = mesajulDeZiua90({ ...FIRMA, denumire: '<script>rau()</script>' }, ACUM);
    expect(html(m)).not.toContain('<script>rau()</script>');
    expect(html(m)).toContain('&lt;script&gt;');
  });

  it('e o pagină întreagă, cu diacritice care se văd', () => {
    const h = html(mesajulDeZiua90(FIRMA, ACUM));
    expect(h.startsWith('<!doctype html>')).toBe(true);
    expect(h).toContain('charset="utf-8"');
  });
});

describe('scapaHtml', () => {
  it('închide cele patru semne primejdioase', () => {
    expect(scapaHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
});

describe('cateRanduri', () => {
  it('adună socoteala pe mese', () => {
    expect(cateRanduri({ cars: 3, customers: 5, invoice_lines: 2 })).toBe(10);
  });

  it('o socoteală goală dă zero, nu NaN', () => {
    expect(cateRanduri({})).toBe(0);
  });

  it('o valoare stricată nu otrăveşte totalul', () => {
    expect(cateRanduri({ a: 3, b: Number.NaN } as Record<string, number>)).toBe(3);
  });
});

describe('deCeNuSeSterge', () => {
  it('spune TOATE piedicile deodată, nu doar prima', () => {
    const t = deCeNuSeSterge(['Arhiva nu e gata.', 'Avertismentul de la ziua 83 n-a plecat.']);
    expect(t).toContain('Arhiva nu e gata.');
    expect(t).toContain('ziua 83');
  });

  it('fără piedici, nu spune nimic', () => {
    expect(deCeNuSeSterge([])).toBe('');
  });
});

describe('dataRomaneste', () => {
  it('scrie data ca un om', () => {
    expect(dataRomaneste('2026-08-12T10:00:00Z')).toBe('12 august 2026');
  });

  it('o dată stricată nu strică mesajul', () => {
    expect(dataRomaneste('nu e o dată')).toBe('');
  });
});
