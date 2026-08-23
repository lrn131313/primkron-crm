import { describe, expect, it } from 'vitest';

import { termenulDePlata } from '@/components/admin/SablonFacturaAbonament';

/**
 * Hârtia spune ce s-a întâmplat, nu ce ne-am dori.
 *
 * # Ce se vedea
 *
 * Pe fiecare factură de abonament tipărită scria, negru pe alb:
 *
 *     Data emiterii: 20.08.2026 · Scadenţa: achitată
 *
 * Cuvântul „achitată" era scris FIX în şablon. Apărea la fel şi pe factura
 * dealerului căruia tocmai îi picase cardul — omul primea o hârtie care spunea
 * că a plătit, în aceeaşi zi în care i se anunţa că mai are cinci zile.
 *
 * E ca un chitanţier pe care scrie „ACHITAT" din tipografie: nu-l poţi crede
 * niciodată, fiindcă spune la fel indiferent ce s-a întâmplat.
 *
 * # De ce se întâmpla
 *
 * Nu era o scăpare de afişare. Măsurat pe bază pe 20 aug 2026: din 52 de
 * coloane ale mesei de facturi, **zero** ştiau ceva despre plată. Şablonul nu
 * minţea din răutate — n-avea ce citi.
 */

describe('termenul de plată de pe factură', () => {
  it('🟥 factura plătită scrie „Achitată"', () => {
    expect(
      termenulDePlata({
        paid_at: '2026-08-20T10:00:00Z',
        due_date: '2026-08-20',
        invoice_type: 'standard',
      })
    ).toBe('Achitată');
  });

  it('🟥 factura NEplătită scrie termenul, nu „achitată"', () => {
    const scris = termenulDePlata({
      paid_at: null,
      due_date: '2026-08-25',
      invoice_type: 'standard',
    });
    expect(scris).toBe('Termen de plată: 25.08.2026');
    expect(scris.toLowerCase()).not.toContain('achitat');
  });

  it('plata bate scadenţa: dacă a plătit, termenul nu mai contează', () => {
    // Plata târzie se notează pe actul EXISTENT — un act cu număr fiscal nu se
    // rescrie. Deci pe factură rămâne scadenţa veche, dar ea nu mai e o cerere.
    expect(
      termenulDePlata({
        paid_at: '2026-08-24T09:00:00Z',
        due_date: '2026-08-25',
        invoice_type: 'standard',
      })
    ).toBe('Achitată');
  });

  it('fără plată şi fără scadenţă se arată gol, nu se ghiceşte', () => {
    // Rândurile vechi rămân neatinse, dar se văd ca incomplete — nu „achitate",
    // nu cu o dată inventată.
    expect(termenulDePlata({ paid_at: null, due_date: null, invoice_type: 'standard' })).toBe(
      'Termen de plată: ________'
    );
  });
  it('🟥 storno-ul nu cere bani şi nu lasă o rubrică goală', () => {
    /* Actul care anulează o factură n-are termen — nu fiindcă n-a fost
       completat, ci fiindcă nu se încasează nimic pe el. Spaţiul de completat
       ar arăta ca o scăpare. */
    expect(termenulDePlata({ paid_at: null, due_date: null, invoice_type: 'storno' })).toBe(
      'Storno — nu se încasează'
    );
    expect(termenulDePlata({ paid_at: null, due_date: '2026-08-25', invoice_type: 'storno' })).toBe(
      'Storno — nu se încasează'
    );
  });
});
