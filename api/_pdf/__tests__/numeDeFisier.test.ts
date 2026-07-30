import { describe, expect, it } from 'vitest';
import { numeDeFisier } from '../../generate-pdf.js';

/**
 * Numele sub care se descarcă documentul.
 *
 * Se numea doar `CC-2026-0018.pdf`. Cu 300 de acte în Descărcări, dealerul
 * trebuia să deschidă fiecare ca să vadă al cui e.
 *
 * Numărul rămâne PRIMUL, ca sortarea alfabetică să grupeze actele pe tip și pe
 * ordinea emiterii. Testele de mai jos apără tocmai lucrurile care se strică
 * ușor: diacriticele (un „Ș" în antetul HTTP ajunge o dată „S", altă dată „?"),
 * lipsa clientului sau a mașinii, și lungimea.
 */
const date = (client?: Record<string, unknown> | null, masina?: Record<string, unknown> | null) =>
  ({ customer: client ?? null, car: masina ?? null }) as Record<string, unknown>;

describe('numele fișierului descărcat', () => {
  it('pune numărul primul, apoi clientul, apoi mașina', () => {
    expect(
      numeDeFisier(
        'CC-2026-0018',
        date({ first_name: 'Ion', last_name: 'Popescu' }, { make: 'Tesla', model: 'Model 3' }),
        false
      )
    ).toBe('CC-2026-0018 - Ion Popescu - Tesla Model 3.pdf');
  });

  it('la firme folosește denumirea firmei, nu numele reprezentantului', () => {
    expect(
      numeDeFisier(
        'CC-2026-0019',
        date(
          { company_name: 'HardTech Motors SRL', first_name: 'Ion', last_name: 'Popescu' },
          { make: 'BMW', model: '530d' }
        ),
        false
      )
    ).toBe('CC-2026-0019 - HardTech Motors SRL - BMW 530d.pdf');
  });

  it('scoate diacriticele, nu le lasă și nu le înlocuiește cu semne de întrebare', () => {
    const nume = numeDeFisier(
      'PVR-2026-0010',
      date({ first_name: 'Ștefan', last_name: 'Câmpeanu' }, { make: 'Škoda', model: 'Octavia' }),
      false
    );
    expect(nume).toBe('PVR-2026-0010 - Stefan Campeanu - Skoda Octavia.pdf');
    // Controlul care contează: NIMIC în afara literelor ASCII, cifrelor și
    // câtorva semne. Dacă regexul de diacritice se strică, asta prinde.
    expect(nume).toMatch(/^[a-zA-Z0-9 ._-]+\.pdf$/);
  });

  it('fără client sau fără mașină iese exact ca înainte — doar numărul', () => {
    expect(numeDeFisier('GDPR-2026-0006', date(null, null), false)).toBe('GDPR-2026-0006.pdf');
    expect(numeDeFisier('TD-2026-0004', date({ first_name: '  ', last_name: '' }, {}), false)).toBe(
      'TD-2026-0004.pdf'
    );
  });

  it('sare peste bucățile lipsă fără să lase liniuțe goale', () => {
    expect(
      numeDeFisier('OFR-2026-0017', date({ first_name: 'Ana' }, { make: null, model: null }), false)
    ).toBe('OFR-2026-0017 - Ana.pdf');
  });

  it('previzualizarea se vede în nume, în română', () => {
    expect(numeDeFisier('CC-2026-0020', date(null, null), true)).toBe(
      'CC-2026-0020 - previzualizare.pdf'
    );
  });

  it('nu depășește o lungime rezonabilă, dar păstrează numărul', () => {
    const nume = numeDeFisier(
      'CC-2026-0021',
      date({ company_name: 'A'.repeat(200) }, { make: 'Mercedes-Benz', model: 'S 500 Long' }),
      false
    );
    expect(nume.length).toBeLessThanOrEqual(125);
    expect(nume.startsWith('CC-2026-0021')).toBe(true);
    expect(nume.endsWith('.pdf')).toBe(true);
  });
});
