import { describe, expect, it } from 'vitest';
import { CAR_STATUS_LABELS } from '@/components/layout/globalSearch/constants';
import { normalize } from '@/components/layout/globalSearch/utils';
import { carFormSchema } from '@/features/car-form/schema';
import { validateFileMagicBytes } from '@/lib/fileValidation';

/**
 * Regulile mașinilor — probate pe codul ADEVĂRAT.
 *
 * ## Ce a fost aici înainte
 *
 * 🟥 `cars-integration.test.tsx`: 54 de teste care îşi scriau ÎN ELE schemele
 * zod, harta de octeţi magici, lista de statusuri şi funcţia de căutare, apoi
 * verificau propriile copii. Capul fişierului o spunea singur: *„Constants
 * extracted from source modules for testing."*
 *
 * Copiile rămăseseră în urmă, şi nimeni n-avea cum să afle:
 *   - testul cerea eticheta `in_transit: 'Pe drum'`; aplicaţia scrie de mult
 *     **„În tranzit"**;
 *   - testul afirma „MAGIC_BYTES map covers 4 file types"; harta reală acoperă
 *     **6** (s-au adăugat GIF şi AVIF, cu decalaje, nu doar primii octeţi).
 *
 * Amândouă treceau verzi. Un test care se uită în oglindă nu vede niciodată
 * schimbarea din cameră.
 *
 * Aici se importă lucrurile reale. Dacă se schimbă, testul se schimbă cu ele
 * sau cade — şi asta e tot rostul.
 */

/** O mașină completă, cu tot ce cere schema. Se strică pe rând, câte un câmp. */
const masinaValida = {
  vin: 'WVWZZZ1KZ8W123456',
  stock_number: 'STK-001',
  make: 'Volkswagen',
  model: 'Golf',
  year: 2020,
  vehicle_condition: 'used' as const,
  // Ambele preţuri sunt obligatorii pentru intrările NOI — regulă de proiect:
  // zero pe bani nu e un preţ, e un câmp necompletat. `list_price` e preţul de
  // vânzare (euro), `price_ron` e cel de achiziţie (lei).
  list_price: 50_000,
  price_ron: 240_000,
  // Data de pe factura de achiziție — obligatorie pentru intrările NOI de pe
  // 18 aug 2026. Din ea se socotește vechimea în stoc.
  invoice_date: '2026-08-10',
};

const verifica = (schimbari: Record<string, unknown> = {}) =>
  carFormSchema.safeParse({ ...masinaValida, ...schimbari });

describe('VIN-ul mașinii', () => {
  it('acceptă un VIN de 17 caractere', () => {
    expect(verifica().success).toBe(true);
  });

  it('refuză un VIN mai scurt', () => {
    expect(verifica({ vin: 'WVWZZZ1KZ8W12345' }).success).toBe(false);
  });

  it('refuză un VIN mai lung', () => {
    expect(verifica({ vin: 'WVWZZZ1KZ8W1234567' }).success).toBe(false);
  });

  /* ISO 3779 scoate I, O şi Q din alfabetul VIN-urilor, ca să nu se confunde cu
     1 şi 0. Un VIN cu ele e o greşeală de tastare, nu o mașină. */
  it.each(['I', 'O', 'Q'])('refuză litera %s, scoasă de ISO 3779', (litera) => {
    expect(verifica({ vin: `WVWZZZ1KZ8W12345${litera}` }).success).toBe(false);
  });

  it('refuză caractere speciale', () => {
    expect(verifica({ vin: 'WVWZZZ1KZ8W12345-' }).success).toBe(false);
  });

  it('acceptă litere mici — se scriu şi aşa pe acte', () => {
    expect(verifica({ vin: 'wvwzzz1kz8w123456' }).success).toBe(true);
  });
});

describe('anul mașinii', () => {
  it('refuză un an dinaintea mașinilor', () => {
    expect(verifica({ year: 1899 }).success).toBe(false);
  });

  it('acceptă 1900', () => {
    expect(verifica({ year: 1900 }).success).toBe(true);
  });

  /* Doi ani în avans: mașinile de an-model viitor chiar se vând. Trei, nu. */
  it('acceptă anul curent + 2', () => {
    expect(verifica({ year: new Date().getFullYear() + 2 }).success).toBe(true);
  });

  it('refuză anul curent + 3', () => {
    expect(verifica({ year: new Date().getFullYear() + 3 }).success).toBe(false);
  });
});

describe('câmpurile fără de care nu se poate', () => {
  it.each(['make', 'model', 'stock_number'])('refuză %s gol', (camp) => {
    expect(verifica({ [camp]: '' }).success).toBe(false);
  });

  it('starea mașinii e ori „nouă", ori „rulată"', () => {
    expect(verifica({ vehicle_condition: 'used' }).success).toBe(true);
    expect(verifica({ vehicle_condition: 'new' }).success).toBe(true);
    expect(verifica({ vehicle_condition: 'refurbished' }).success).toBe(false);
  });
});

describe('etichetele de status', () => {
  it('fiecare status are o etichetă în română, nu goală', () => {
    const fara = Object.entries(CAR_STATUS_LABELS).filter(([, eticheta]) => !eticheta?.trim());
    expect(fara).toEqual([]);
  });

  /* 🟥 Aici cădea copia: scria „Pe drum" pentru `in_transit`. */
  it('„in_transit" se scrie „În tranzit"', () => {
    expect(CAR_STATUS_LABELS.in_transit).toBe('În tranzit');
  });

  it('acoperă cele şase stări ale unei mașini', () => {
    expect(Object.keys(CAR_STATUS_LABELS).sort()).toEqual([
      'available',
      'in_compliance',
      'in_transit',
      'reserved',
      'sold',
      'sold_pending',
    ]);
  });
});

describe('căutarea nu se împiedică de diacritice', () => {
  it('Škoda se găseşte scriind Skoda', () => {
    expect(normalize('Škoda')).toBe('skoda');
  });

  it('și invers — Ș, Ț, Ă, Î se aplatizează', () => {
    expect(normalize('Mașină Înmatriculată')).toBe('masina inmatriculata');
  });
});

/**
 * Poza încărcată chiar e o poză?
 *
 * Numele fişierului şi tipul declarat de browser se pot minţi amândouă. Primii
 * octeţi ai fişierului, nu. Comparaţie: nu te iei după eticheta de pe borcan,
 * ci deschizi capacul.
 */
describe('octeţii de la începutul fişierului', () => {
  const fisier = (tip: string, octeti: number[], nume = 'f') =>
    new File([new Uint8Array(octeti)], nume, { type: tip });

  /** 12 octeţi, cât citeşte funcţia reală. */
  const umple = (inceput: number[]) => [...inceput, ...Array(12 - inceput.length).fill(0)];

  it('acceptă un JPEG adevărat', async () => {
    expect(await validateFileMagicBytes(fisier('image/jpeg', umple([0xff, 0xd8, 0xff])))).toBe(
      true
    );
  });

  it('refuză un fişier care se dă drept JPEG', async () => {
    expect(await validateFileMagicBytes(fisier('image/jpeg', umple([0x00, 0x01, 0x02])))).toBe(
      false
    );
  });

  it('acceptă un PNG adevărat', async () => {
    expect(await validateFileMagicBytes(fisier('image/png', umple([0x89, 0x50, 0x4e, 0x47])))).toBe(
      true
    );
  });

  /* WebP nu se poate recunoaşte după primii patru octeţi: „RIFF" e şi la WAV,
     şi la AVI. Semnul propriu stă la octetul 8. */
  it('acceptă un WebP doar dacă are şi marca de la octetul 8', async () => {
    const riffWebp = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
    const doarRiff = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45];
    expect(await validateFileMagicBytes(fisier('image/webp', riffWebp))).toBe(true);
    expect(await validateFileMagicBytes(fisier('image/webp', doarRiff))).toBe(false);
  });

  it('acceptă un PDF adevărat şi refuză unul fals', async () => {
    expect(
      await validateFileMagicBytes(fisier('application/pdf', umple([0x25, 0x50, 0x44, 0x46])))
    ).toBe(true);
    expect(
      await validateFileMagicBytes(fisier('application/pdf', umple([0x25, 0x50, 0x00, 0x00])))
    ).toBe(false);
  });

  /* Un tip pe care nu-l ştim nu e treaba porţii ăsteia — o refuză altcineva
     (lista de tipuri permise a depozitului). Aici nu se inventează un „nu". */
  it('un tip necunoscut trece mai departe', async () => {
    expect(await validateFileMagicBytes(fisier('application/zip', umple([0x50, 0x4b])))).toBe(true);
  });
});
