import { describe, expect, it } from 'vitest';
import { formaPotrivita, randuriDeImpact } from '@/lib/stergere/impactDeStergere';

/**
 * Fereastra de dinaintea ștergerii arată TOT ce a numărat baza.
 *
 * ## Ce se vedea
 *
 * Cupra Formentor VZ5 (#STK-2025-010), măsurat în producție pe 16 aug 2026.
 * Baza număra 17 rânduri atinse. Fereastra scria:
 *
 *     Vor fi șterse:  1 imagine
 *
 * Atât. Nimic despre cele 11 test drive-uri care se ȘTERG odată cu mașina,
 * nimic despre lead-ul și cele 4 sarcini care rămân agățate de nimic.
 *
 * Cauza: ecranul își alegea singur ce arată, dintr-o listă scrisă de mână care
 * rămăsese în urma bazei. Aceeași listă exista în patru locuri.
 *
 * ## Ce păzesc testele
 *
 * Cel mai important e al doilea: **o cheie fără traducere tot se vede**, cu
 * numele ei brut. Asta transformă o omisiune tăcută într-una urâtă. Urât se
 * vede și se repară; tăcut nu se vede niciodată — exact așa au trecut cele 11
 * test drive-uri neobservate.
 */

describe('fereastra de ștergere arată tot', () => {
  it('cazul măsurat: Cupra Formentor, 17 rânduri atinse, nu 1', () => {
    // Exact ce întoarce `get_car_delete_impact` pentru mașina aia.
    const { seSterg, pierdLegatura } = randuriDeImpact({
      documents: 0,
      notes: 0,
      images: 1,
      reservations: 0,
      past_reservations: 0,
      price_history: 0,
      shares: 0,
      test_drives_inactive: 11,
      alerte_inchise: 0,
      contracts_unlinked: 0,
      pipeline_unlinked: 1,
      activity_unlinked: 0,
    });

    /* 🟥 „sarcini" a plecat de tot din fereastră pe 22 aug 2026 — nu s-a mutat
       dintr-o coloană în alta, a ieşit din tabel.

       Povestea, pe scurt: întâi le-am pus la „se şterg" (migrarea
       `20260822010720`, sarcina ca notiţă internă care pleacă odată cu maşina).
       Ownerul a corectat de două ori: „Nimic nu dispare, chiar dacă e
       finalizată sau anulată. NU poţi face asta, nu e logic să ştergi că rămâne
       task-ul în aer." Deci sarcina OPREŞTE ştergerea (`20260822015302`), iar
       ce opreşte n-are voie să apară şi la „ce se pierde" — ar zice deopotrivă
       „se şterge" şi „nu te las".

       Cifrele de mai jos sunt exact ce întoarce azi `get_car_delete_impact`
       pentru maşina aia (măsurat pe baza reală, 22 aug), nu o copie din cap. */
    expect(seSterg.map((r) => [r.numar, r.eticheta])).toEqual([
      [1, 'imagine'],
      [11, 'test drive-uri închise'],
    ]);
    expect(pierdLegatura.map((r) => [r.numar, r.eticheta])).toEqual([[1, 'lead din pipeline']]);

    const total = [...seSterg, ...pierdLegatura].reduce((s, r) => s + r.numar, 0);
    expect(total, 'fereastra veche arăta 1 din 13').toBe(13);
  });

  it('o cheie fără traducere NU dispare — se vede brut', () => {
    const { seSterg, pierdLegatura } = randuriDeImpact({
      masa_inventata_maine: 3,
      alta_masa_unlinked: 2,
    });

    expect(seSterg).toEqual([
      { cheie: 'masa_inventata_maine', eticheta: 'masa_inventata_maine', numar: 3 },
    ]);
    expect(pierdLegatura).toEqual([
      { cheie: 'alta_masa_unlinked', eticheta: 'alta_masa_unlinked', numar: 2 },
    ]);
  });

  it('zerourile, textele și bifele nu ajung în listă', () => {
    const { seSterg, pierdLegatura } = randuriDeImpact({
      notes: 0,
      can_delete: true,
      order_number: 'CS-2026-0007',
      blocking_invoices: 4,
      blocking_sales: 2,
      images: 2,
    });

    expect(seSterg).toEqual([{ cheie: 'images', eticheta: 'imagini', numar: 2 }]);
    expect(pierdLegatura).toEqual([]);
  });

  it('grupele îmbucate se desfac singure', () => {
    // Forma întoarsă de `get_service_order_delete_impact`.
    //
    // Exemplul din `set_null` era `test_drive_incidents`, singurul copil pe
    // SET NULL al comenzii de service. Incidentele au fost scoase din produs pe
    // 17 aug 2026, deci masa nu mai există. Ce probează testul rămâne acelaşi —
    // că grupul îmbucat se desface şi că eticheta se traduce — doar exemplul
    // s-a mutat pe o cheie care există.
    const { seSterg, pierdLegatura } = randuriDeImpact({
      order_number: 'CS-2026-0007',
      cascade: { items: 3, parts: 2, notes: 0, photos: 1 },
      set_null: { activity_unlinked: 1 },
      blockers: { invoices: 2 },
    });

    expect(seSterg.map((r) => r.eticheta)).toEqual(['lucrări', 'piese', 'fotografie']);
    expect(pierdLegatura.map((r) => r.eticheta)).toEqual(['intrare în jurnalul de activitate']);
  });

  it('nimic de arătat pentru null, undefined sau obiect gol', () => {
    for (const nimic of [null, undefined, {}, 42, 'text']) {
      expect(randuriDeImpact(nimic)).toEqual({ seSterg: [], pierdLegatura: [] });
    }
  });
});

describe('acordul românesc are trei forme, nu două', () => {
  it('1 / 11 / 21 se scriu diferit', () => {
    expect(formaPotrivita(1, 'imagine', 'imagini')).toBe('imagine');
    expect(formaPotrivita(2, 'imagine', 'imagini')).toBe('imagini');
    expect(formaPotrivita(11, 'imagine', 'imagini')).toBe('imagini');
    expect(formaPotrivita(19, 'imagine', 'imagini')).toBe('imagini');
    // De la 20 în sus intră particula „de".
    expect(formaPotrivita(20, 'imagine', 'imagini')).toBe('de imagini');
    expect(formaPotrivita(78, 'imagine', 'imagini')).toBe('de imagini');
    expect(formaPotrivita(100, 'imagine', 'imagini')).toBe('de imagini');
    // …dar 101–119 o pierd la loc: „101 imagini", nu „101 de imagini".
    expect(formaPotrivita(101, 'imagine', 'imagini')).toBe('imagini');
    expect(formaPotrivita(119, 'imagine', 'imagini')).toBe('imagini');
    expect(formaPotrivita(120, 'imagine', 'imagini')).toBe('de imagini');
  });

  it('cazul care se vedea în ecran: „1 imagini"', () => {
    const { seSterg } = randuriDeImpact({ images: 1, shares: 1 });
    expect(seSterg.map((r) => `${r.numar} ${r.eticheta}`)).toEqual(['1 imagine', '1 partajare']);
  });
});
