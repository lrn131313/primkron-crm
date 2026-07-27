import { describe, expect, it } from 'vitest';
import { areNumarFiscal, esteNumarProvizoriu } from '../numarFactura';

describe('substituenții generați automat', () => {
  it('recunoaște ce scrie `auto_generate_deal_drafts`', () => {
    // Numărul real din bază, cel pe care ANAF l-a respins cu BR-RO-010.
    expect(esteNumarProvizoriu('DRAFT-aa2a5d2a-2ba7-4870-9084-ef8c0fde9f74')).toBe(true);
  });

  it('recunoaște și substituentul din fluxul de test', () => {
    expect(esteNumarProvizoriu('TEST-LIVE-d9885181-3c0b-472b-8a70-eb69d962bf22')).toBe(true);
  });

  it('nu ține cont de majuscule', () => {
    expect(esteNumarProvizoriu('draft-1234')).toBe(true);
  });

  it('ignoră spațiile din jur', () => {
    expect(esteNumarProvizoriu('  DRAFT-1234  ')).toBe(true);
  });
});

describe('numerele reale nu sunt substituenți', () => {
  it('numărul emis din serie', () => {
    expect(esteNumarProvizoriu('PKR-2026-0001')).toBe(false);
  });

  it('un prefix care doar CONȚINE „draft" nu se potrivește', () => {
    // Tiparul e ancorat la început: o serie numită „REDRAFT" e legitimă.
    expect(esteNumarProvizoriu('REDRAFT-2026-0001')).toBe(false);
  });

  it('„DRAFTURI" fără cratimă nu se potrivește', () => {
    expect(esteNumarProvizoriu('DRAFTURI2026')).toBe(false);
  });
});

describe('lipsa numărului e altă stare', () => {
  it('null, undefined și gol NU sunt „provizorii"', () => {
    // „Fără număr" e o factură necompletată (BR-02); „provizoriu" e o ciornă
    // creată de sistem, care așteaptă emiterea. Validatorul le tratează diferit.
    expect(esteNumarProvizoriu(null)).toBe(false);
    expect(esteNumarProvizoriu(undefined)).toBe(false);
    expect(esteNumarProvizoriu('')).toBe(false);
    expect(esteNumarProvizoriu('   ')).toBe(false);
  });
});

describe('`areNumarFiscal` — poarta butonului de emitere', () => {
  it('numărul emis din serie E fiscal', () => {
    expect(areNumarFiscal('PKR-2026-0001')).toBe(true);
  });

  it('substituentul NU e', () => {
    expect(areNumarFiscal('DRAFT-aa2a5d2a')).toBe(false);
    expect(areNumarFiscal('TEST-LIVE-d9885181')).toBe(false);
  });

  it('numărul GOL nu e — cazul care lipsea din butonul de emitere', () => {
    // Prima versiune folosea `esteNumarProvizoriu`, care întoarce `false` pentru
    // gol. Rezultat: singura factură din bază cu numărul gol nu putea fi emisă
    // din interfață, deși RPC-ul o accepta.
    expect(areNumarFiscal('')).toBe(false);
    expect(areNumarFiscal('   ')).toBe(false);
    expect(areNumarFiscal(null)).toBe(false);
    expect(areNumarFiscal(undefined)).toBe(false);
  });

  it('e complementul exact al celor două stări „fără număr legal"', () => {
    for (const n of ['', '   ', null, undefined, 'DRAFT-1', 'TEST-LIVE-1']) {
      expect(areNumarFiscal(n)).toBe(false);
    }
    for (const n of ['PKR-2026-0001', 'REDRAFT-2026-0001', 'A1']) {
      expect(areNumarFiscal(n)).toBe(true);
    }
  });
});
