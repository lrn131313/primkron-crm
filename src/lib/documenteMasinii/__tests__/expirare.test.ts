import { afterEach, describe, expect, it, vi } from 'vitest';
import { stareaDocumentului, ZILE_PRAG_ALERTA, ziuaDeAzi } from '@/lib/documenteMasinii/expirare';

/**
 * Un singur ceas pentru toate ecranele.
 *
 * Înainte erau patru: două pe ora Greenwich (`toISOString()`), două pe fusul
 * browserului. Aceeași mașină — VW Tiguan, cu ITP-ul pe 16 august — apărea
 * roșie pe etichetă, portocalie pe tabloul de bord și numărată ca expirată în
 * cardurile de sus. Trei ecrane, trei verdicte, aceeași zi.
 *
 * Ceasul adevărat e în bază (vederea `v_alerte_itp_rca`). Ajutorul ăsta există
 * doar pentru locurile care NU citesc vederea — eticheta de pe fișa mașinii și
 * filtrele din Stoc. De aceea trebuie să dea exact același răspuns ca SQL-ul.
 */

afterEach(() => {
  vi.useRealTimers();
});

/** Pune ceasul calculatorului la un moment anume, dat în ora Greenwich. */
function ceasulLa(momentUtc: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(momentUtc));
}

describe('ziua de azi e ziua din România, nu a laptopului', () => {
  it('la 22:30 ora Greenwich, vara, în România e deja mâine', () => {
    // 15 aug 22:30 UTC = 16 aug 01:30 la București (UTC+3)
    ceasulLa('2026-08-15T22:30:00Z');
    expect(ziuaDeAzi()).toBe('2026-08-16');
  });

  it('la 10:00 ora Greenwich e aceeași zi', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(ziuaDeAzi()).toBe('2026-08-16');
  });

  it('iarna diferența e de două ore, nu de trei', () => {
    // 15 ian 22:30 UTC = 16 ian 00:30 la București (UTC+2)
    ceasulLa('2026-01-15T22:30:00Z');
    expect(ziuaDeAzi()).toBe('2026-01-16');
  });
});

describe('starea unui document', () => {
  it('fără dată nu există alertă', () => {
    expect(stareaDocumentului(null)).toBeNull();
    expect(stareaDocumentului('')).toBeNull();
    expect(stareaDocumentului('   ')).toBeNull();
  });

  it('o dată stricată nu inventează o stare', () => {
    expect(stareaDocumentului('nu-e-o-data')).toBeNull();
  });

  it('documentul care expiră AZI e încă bun azi', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-08-16')).toEqual({
      stare: 'expira_curand',
      zileRamase: 0,
    });
  });

  it('ieri înseamnă expirat', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-08-15')).toEqual({
      stare: 'expirat',
      zileRamase: -1,
    });
  });

  it('exact la prag încă alertează', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-09-15')).toEqual({
      stare: 'expira_curand',
      zileRamase: 30,
    });
  });

  it('cu o zi peste prag tace', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-09-16')).toEqual({
      stare: 'in_regula',
      zileRamase: 31,
    });
  });

  /* Controlul care prinde bugul de dinainte: la 01:30 ora României,
     ora Greenwich e încă ziua de IERI, deci hotarul se muta cu o zi înapoi și
     mașina care intra azi în fereastră nu apărea. */
  it('răspunsul e același la 01:30 ca la 13:00, în aceeași zi românească', () => {
    ceasulLa('2026-08-15T22:30:00Z'); // 16 aug, 01:30 la București
    const noaptea = stareaDocumentului('2026-09-15');
    ceasulLa('2026-08-16T10:00:00Z'); // 16 aug, 13:00 la București
    const ziua = stareaDocumentului('2026-09-15');
    expect(noaptea).toEqual(ziua);
  });

  it('trece peste ora din care se schimbă ora de vară', () => {
    // 25 oct 2026, ora 04:00 EEST → 03:00 EET. Ziua rămâne aceeași.
    ceasulLa('2026-10-25T00:30:00Z');
    expect(ziuaDeAzi()).toBe('2026-10-25');
  });

  it('pragul e 30, o singură dată', () => {
    expect(ZILE_PRAG_ALERTA).toBe(30);
  });
});
