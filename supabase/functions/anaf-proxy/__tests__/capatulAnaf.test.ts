import { describe, expect, it } from 'vitest';

import { capatulAnaf, eModTest } from '../capete';

/**
 * Spre ce ANAF pleacă cererea: cel de test sau cel REAL.
 *
 * ## De ce contează
 *
 * O factură trimisă din greșeală spre ANAF-ul real intră în evidența fiscală a
 * unei firme. Nu se ia înapoi cu un buton.
 *
 * S-a și întâmplat: pe 27 aug 2026 o firmă de probă — `Test Dealership SRL`, cu
 * CUI-ul inventat `RO12345678` — avea modul de test OPRIT, și apucase să trimită
 * o factură. Nimic n-o oprea, fiindcă alegerea capătului era scrisă de mână în
 * ZECE locuri din `index.ts`, fără nicio probă pe ea.
 *
 * ## Cele două reguli
 *
 * 1. Necunoscutul înseamnă TEST. Un rând fără setare, o firmă nouă, o coloană
 *    goală — toate merg spre test. Spre ANAF-ul real se pleacă doar când cineva
 *    a spus răspicat `false`.
 *
 * 2. Nicăieri `webserviceapl.anaf.ro`. Ăla e profilul cu certificat de client:
 *    serverul cere certificat în handshake, deci un `Bearer` nu ajunge niciodată
 *    la aplicație — conexiunea pică la TLS, cu o eroare care nu spune de ce.
 */

describe('eModTest — necunoscutul înseamnă test', () => {
  it('🟥 spre ANAF real se pleacă DOAR la `false` scris răspicat', () => {
    expect(eModTest(false)).toBe(false);
  });

  it.each([
    ['gol (null)', null],
    ['lipsă (undefined)', undefined],
  ])('%s → test', (_nume, valoare) => {
    expect(eModTest(valoare)).toBe(true);
  });

  it('adevărat rămâne adevărat', () => {
    expect(eModTest(true)).toBe(true);
  });
});

describe('capatulAnaf', () => {
  it.each([
    ['efactura', true, 'https://api.anaf.ro/test/FCTEL/rest'],
    ['efactura', false, 'https://api.anaf.ro/prod/FCTEL/rest'],
    ['etransport', true, 'https://api.anaf.ro/test/ETRANSPORT/ws/v1'],
    ['etransport', false, 'https://api.anaf.ro/prod/ETRANSPORT/ws/v1'],
  ] as const)('%s, test=%s', (serviciu, testMode, asteptat) => {
    expect(capatulAnaf(testMode, serviciu)).toBe(asteptat);
  });

  it('🟥 niciun capăt nu trece prin profilul cu certificat de client', () => {
    const toate = (['efactura', 'etransport'] as const).flatMap((s) => [
      capatulAnaf(true, s),
      capatulAnaf(false, s),
    ]);

    for (const capat of toate) {
      expect(capat).not.toContain('webserviceapl');
      expect(capat.startsWith('https://api.anaf.ro/')).toBe(true);
    }
  });

  it('capătul de test și cel real nu se confundă niciodată', () => {
    for (const s of ['efactura', 'etransport'] as const) {
      expect(capatulAnaf(true, s)).toContain('/test/');
      expect(capatulAnaf(false, s)).toContain('/prod/');
      expect(capatulAnaf(true, s)).not.toBe(capatulAnaf(false, s));
    }
  });
});
