import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { titlulFoii } from '@/components/admin/SablonFacturaAbonament';

/**
 * Hârtia îşi spune numele adevărat.
 *
 * ## Ce se vedea
 *
 * În capul foii scria FIX „FACTURĂ", pe orice act. Un storno — hârtia care
 * anulează o factură, cu sume negative şi cu trimitere la actul anulat — ieşea
 * din imprimantă cu acelaşi cuvânt. Adică două hârtii care spun lucruri opuse
 * arătau la fel exact în locul în care te uiţi prima dată.
 *
 * Comparaţie: chitanţa şi cererea de restituire, tipărite pe acelaşi antet.
 *
 * ## De ce contează de-abia acum
 *
 * Până pe 23 aug 2026 foaia o vedea doar staff-ul Primkron, care ştie ce a
 * apăsat. De acum o vede DEALERUL, care nu ştie — el o duce la contabil.
 */

describe('titlulFoii', () => {
  it('factura obişnuită rămâne „FACTURĂ"', () => {
    expect(titlulFoii('standard')).toBe('FACTURĂ');
  });

  it('🟥 storno-ul îşi spune numele', () => {
    expect(titlulFoii('storno')).toBe('FACTURĂ STORNO');
  });

  it('un tip necunoscut nu inventează un act nou', () => {
    expect(titlulFoii('proforma')).toBe('FACTURĂ');
  });
});

describe('foaia chiar citeşte tipul actului', () => {
  const sursa = readFileSync(
    join(process.cwd(), 'src/components/admin/SablonFacturaAbonament.tsx'),
    'utf8'
  );
  /* Comentariile POVESTESC cuvântul vechi; paza n-are voie să se sperie de
     descrierea hoţului. Se verifică ce RULEAZĂ. */
  const cod = sursa
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/\/\/.*$/, ''))
    .join('\n');

  it('🟥 titlul nu mai e scris de mână în JSX', () => {
    expect(cod).toContain('{titlulFoii(factura.invoice_type)}');
    expect(cod).not.toMatch(/>\s*FACTURĂ\s*</);
  });
});
