import { describe, expect, it } from 'vitest';
import { computeTemplateDrift } from '@/lib/documents/templateDrift';

describe('computeTemplateDrift', () => {
  it('şablonul neîncărcat ⇒ „unknown", nu „la zi"', () => {
    // Diferenţa contează: „up-to-date" ar ascunde bannerul pentru totdeauna dacă
    // interogarea şablonului eşuează. „unknown" doar tace până când ştim.
    expect(
      computeTemplateDrift({ printableBody: '<p>orice</p>', printableTemplate: null, version: 1 })
    ).toEqual({ kind: 'unknown' });
  });

  it('acelaşi text tipăribil ⇒ „la zi"', () => {
    expect(
      computeTemplateDrift({
        printableBody: '<p>Regim TVA</p>',
        printableTemplate: '<p>Regim TVA</p>',
        version: 7,
      })
    ).toEqual({ kind: 'up-to-date' });
  });

  it('text diferit ⇒ „vechi"', () => {
    const rezultat = computeTemplateDrift({
      printableBody: '<p>TVA inclus deductibil</p>',
      printableTemplate: '<p>Regim TVA</p>',
      version: 1,
    });
    expect(rezultat.kind).toBe('stale');
  });

  it('version === 1 ⇒ dovedit neatins de la creare', () => {
    // Garanţia vine din trigger-ul `contracts_bump_version` + DEFAULT 1 + lipsa
    // autosave-ului în editor. Verificată pe toate cele 303 ciorne cu version=1.
    const rezultat = computeTemplateDrift({
      printableBody: '<p>vechi</p>',
      printableTemplate: '<p>nou</p>',
      version: 1,
    });
    expect(rezultat).toEqual({ kind: 'stale', untouchedSinceCreation: true });
  });

  it('version > 1 ⇒ NU afirmăm că a fost editat, doar că nu putem dovedi contrariul', () => {
    // `version` creşte şi la sincronizarea de preţ sau la schimbarea de status,
    // fără ca textul să fi fost atins. De asta interfaţa spune „dacă ai schimbat
    // textul", nu „ai schimbat".
    for (const version of [2, 3, 12]) {
      expect(
        computeTemplateDrift({
          printableBody: '<p>vechi</p>',
          printableTemplate: '<p>nou</p>',
          version,
        })
      ).toEqual({ kind: 'stale', untouchedSinceCreation: false });
    }
  });

  it('document fără corp ⇒ „vechi", nu „la zi"', () => {
    // Un document gol nu tipăreşte ce tipăreşte şablonul; singurul lucru care i
    // se poate întâmpla e să primească textul.
    expect(
      computeTemplateDrift({ printableBody: null, printableTemplate: '<p>nou</p>', version: 1 })
    ).toEqual({ kind: 'stale', untouchedSinceCreation: true });
  });

  it('corp gol ŞI şablon neîncărcat ⇒ tot „unknown" — şablonul decide primul', () => {
    expect(
      computeTemplateDrift({ printableBody: null, printableTemplate: null, version: 1 })
    ).toEqual({ kind: 'unknown' });
  });

  it('şirul vid nu e acelaşi lucru cu „lipsă"', () => {
    // `deriveBodyHtml` poate întoarce '' pentru un doc valid dar gol. Asta e o
    // valoare, nu absenţa ei: dacă şablonul e tot gol, documentul e la zi.
    expect(computeTemplateDrift({ printableBody: '', printableTemplate: '', version: 5 })).toEqual({
      kind: 'up-to-date',
    });
    expect(
      computeTemplateDrift({ printableBody: '', printableTemplate: '<p>nou</p>', version: 5 })
    ).toEqual({ kind: 'stale', untouchedSinceCreation: false });
  });
});
