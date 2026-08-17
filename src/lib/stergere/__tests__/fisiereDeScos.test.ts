import { describe, expect, it } from 'vitest';
import { grupeazaPeGaleti } from '../fisiereDeScos';

describe('grupeazaPeGaleti', () => {
  it('pune fiecare cale sub găleata ei', () => {
    const pe_galeti = grupeazaPeGaleti([
      { galeata: 'customer-files', cale: 'firma/clienti/1/buletin.jpg' },
      { galeata: 'test-drive-documents', cale: 'firma/td/2/acord.pdf' },
      { galeata: 'customer-files', cale: 'firma/clienti/1/contract.pdf' },
    ]);

    expect([...pe_galeti.keys()].sort()).toEqual(['customer-files', 'test-drive-documents']);
    expect(pe_galeti.get('customer-files')).toEqual([
      'firma/clienti/1/buletin.jpg',
      'firma/clienti/1/contract.pdf',
    ]);
    expect(pe_galeti.get('test-drive-documents')).toEqual(['firma/td/2/acord.pdf']);
  });

  it('nu cere de două ori aceeași cale', () => {
    const pe_galeti = grupeazaPeGaleti([
      { galeata: 'customer-files', cale: 'a.jpg' },
      { galeata: 'customer-files', cale: 'a.jpg' },
    ]);

    expect(pe_galeti.get('customer-files')).toEqual(['a.jpg']);
  });

  it('aceeași cale în două găleți rămâne în amândouă', () => {
    // Numele unui obiect e unic PE GĂLEATĂ, nu în tot depozitul. Două fișiere
    // diferite pot avea același nume în găleți diferite; amândouă trebuie scoase.
    const pe_galeti = grupeazaPeGaleti([
      { galeata: 'customer-files', cale: 'firma/x.pdf' },
      { galeata: 'contract-files', cale: 'firma/x.pdf' },
    ]);

    expect(pe_galeti.get('customer-files')).toEqual(['firma/x.pdf']);
    expect(pe_galeti.get('contract-files')).toEqual(['firma/x.pdf']);
  });

  it('lasă deoparte rândurile care nu arată a fișier', () => {
    const pe_galeti = grupeazaPeGaleti([
      { galeata: 'customer-files', cale: 'bun.pdf' },
      { galeata: 'customer-files' },
      { cale: 'fara-galeata.pdf' },
      { galeata: '', cale: 'galeata-goala.pdf' },
      { galeata: 'customer-files', cale: '' },
      { galeata: 42, cale: 'numar.pdf' },
      null,
      'text',
    ]);

    expect(pe_galeti.size).toBe(1);
    expect(pe_galeti.get('customer-files')).toEqual(['bun.pdf']);
  });

  it('răspunsul lipsă sau de altă formă dă o hartă goală, nu o eroare', () => {
    // Un RPC vechi care nu ştie de cheia `fisiere` nu trebuie să rupă ştergerea:
    // rândul a plecat deja, iar o excepţie aici i-ar spune omului că n-a mers.
    expect(grupeazaPeGaleti(undefined).size).toBe(0);
    expect(grupeazaPeGaleti(null).size).toBe(0);
    expect(grupeazaPeGaleti('[]').size).toBe(0);
    expect(grupeazaPeGaleti({ galeata: 'x', cale: 'y' }).size).toBe(0);
    expect(grupeazaPeGaleti([]).size).toBe(0);
  });
});
