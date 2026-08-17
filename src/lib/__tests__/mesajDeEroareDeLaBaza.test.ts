import { describe, expect, it } from 'vitest';
import { mesajDeEroareDeLaBaza } from '@/lib/translateDbError';

/**
 * Tot ce a spus baza, nu doar prima propoziție.
 *
 * ## Bugul care a pornit asta
 *
 * 🟥 Un dealer pe un plan fără modulul respectiv apăsa „Șterge" și primea pe
 * ecran, în engleză: **`feature_not_in_plan`**. Douăzeci de funcții din bază
 * ridică exact șirul ăsta — ștergeri, schimbări de status la vânzări și service,
 * sarcini, contracte, facturi, mesaje de echipă.
 *
 * Traducerea exista, scrisă și testată cu 13 probe: `parseFeatureGateError`.
 * **Și n-o chema nimeni.** Un paznic angajat, cu uniformă, care n-a fost pus
 * niciodată de tură.
 *
 * ## Al doilea lucru pierdut
 *
 * Baza trimite trei lucruri când oprește o ștergere: `message` („Clientul are 3
 * înregistrări asociate"), `hint` (ce să faci) și `detail` — lista întreagă, cu
 * numele fiecărui blocaj și adresa lui. Ecranele citeau doar `message`. Omul
 * afla că sunt trei, nu și care.
 *
 * E ca un bilet de la mecanic pe care scrie „mașina are 3 probleme" și atât.
 * Hârtia adevărată, cu ce anume, rămâne în sertar.
 */

describe('mesajDeEroareDeLaBaza', () => {
  it('🟥 traduce poarta de plan în loc s-o arate în engleză', () => {
    const rezultat = mesajDeEroareDeLaBaza(
      { code: '42501', message: 'feature_not_in_plan', hint: 'module.invoices' },
      'Nu s-a putut șterge factura.'
    );

    expect(rezultat.titlu).toMatch(/necesită planul/);
    expect(rezultat.titlu).not.toContain('feature_not_in_plan');
    // `module.invoices` e semnal pentru cod, nu text pentru om.
    expect(rezultat.descriere).toBeUndefined();
  });

  it('arată sfatul bazei ca a doua propoziție', () => {
    const rezultat = mesajDeEroareDeLaBaza(
      {
        code: 'P0001',
        message: 'Factura F-001 a luat numărul din seria fiscală.',
        hint: 'Anulează factura — rămâne în evidență, cu numărul ei — sau emite un storno.',
      },
      'Nu s-a putut șterge factura.'
    );

    expect(rezultat.titlu).toContain('seria fiscală');
    expect(rezultat.descriere).toContain('storno');
  });

  it('nu scoate pe ecran indiciile care sunt semnale pentru cod', () => {
    for (const indiciu of [
      'module.sales',
      'ANAF_INVOICE_ACTIVE',
      'BLOCKED_BY_INVOICES',
      'SERVICE_STATUS_DIRECT_UPDATE_BLOCKED',
    ]) {
      const r = mesajDeEroareDeLaBaza({ message: 'Ceva', hint: indiciu }, 'De rezervă');
      expect(r.descriere, `indiciul „${indiciu}" n-are ce căuta pe ecran`).toBeUndefined();
    }
  });

  it('🟥 spune pe nume cine ține rândul, nu doar câți sunt', () => {
    const blocaje = [
      { entity_type: 'invoice', id: '1', label: 'Factura F-001', route: '/facturi/1' },
      { entity_type: 'sale', id: '2', label: 'Vânzare #12', route: '/vanzari/2' },
    ];
    const r = mesajDeEroareDeLaBaza(
      {
        code: '23503',
        message: 'Clientul are 2 înregistrări asociate care trebuie șterse întâi.',
        details: JSON.stringify(blocaje),
      },
      'Nu s-a putut șterge clientul.'
    );

    expect(r.descriere).toContain('Factura F-001');
    expect(r.descriere).toContain('Vânzare #12');
  });

  it('sfatul bazei bate lista: dacă a spus ce să faci, aia se arată', () => {
    const r = mesajDeEroareDeLaBaza(
      {
        code: '23503',
        message: 'Clientul are înregistrări asociate.',
        hint: 'Șterge mai întâi vânzările clientului.',
        details: JSON.stringify([{ id: '1', label: 'Vânzare #12' }]),
      },
      'De rezervă'
    );

    expect(r.descriere).toBe('Șterge mai întâi vânzările clientului.');
  });

  it('nu se sufocă pe un `detail` care nu e JSON', () => {
    // La o cheie străină NATIVĂ, `detail` e text englezesc, nu listă.
    const r = mesajDeEroareDeLaBaza(
      {
        code: '23503',
        message: 'violates foreign key constraint',
        details: 'Key (id)=(1) is still referenced from table "sales".',
      },
      'De rezervă'
    );

    expect(r.descriere).toBeUndefined();
    // Traducerea veche rămâne, e corectă pentru cazul ăsta.
    expect(r.titlu).toBe('Nu se poate șterge — există înregistrări asociate');
  });

  it('o listă fără nume nu produce o a doua propoziție goală', () => {
    const r = mesajDeEroareDeLaBaza(
      { code: '23503', message: 'Ceva', details: JSON.stringify([{ id: '1' }, {}]) },
      'De rezervă'
    );

    expect(r.descriere).toBeUndefined();
  });

  it('lasă mesajul românesc neatins', () => {
    const original = 'Nu mai există coș de gunoi pe „cars".';
    expect(mesajDeEroareDeLaBaza({ message: original }, 'De rezervă').titlu).toBe(original);
  });

  it('cade pe textul de rezervă când eroarea n-are ce spune', () => {
    for (const nimic of [null, undefined, {}, { message: '' }, 42]) {
      expect(mesajDeEroareDeLaBaza(nimic, 'De rezervă').titlu).toBe('De rezervă');
    }
  });
});
