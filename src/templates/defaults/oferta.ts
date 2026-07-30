import { bold, br, center, chip, p, text } from './builders';
import { ETICHETA, specBlocks } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Ofertă autoturism rulat.
 *
 * Source: docs/superpowers/specs/source-documents/Dragt_-_OFERTA_Client.txt
 *
 * Everything from „Detalii Autoturism:" onward is shared verbatim with
 * `anexa_spec` via `specBlocks.ts` — see ITS header for the complete
 * deviation log of the shared body.
 *
 * Jurnalul COMPLET al abaterilor pentru blocul de titlu — nimic altceva nu
 * diferă:
 *   - diacritice puse la loc: „Oferta" → „Ofertă"
 *   - linia «…» de sub titlu („TESLA Model 3 Standard Range - RWD") sunt
 *     datele mașinii → chip-urile `car.make` + `car.model` + `car.trim`
 *     (plan 14a). Toate trei îngroșate, ca în draft.
 *   - titlul NU e `heading`: în draft e o rulă de 10pt îngroșată, în ACELAȘI
 *     paragraf cu linia mașinii, despărțită de un `<w:br/>`
 */
export const ofertaTemplate: DefaultTemplate = {
  documentType: 'oferta',
  body: {
    type: 'doc',
    content: [
      // Titlul și linia mașinii sunt UN SINGUR paragraf în draft [p000]: un
      // rând, un `<w:br/>` (trecere la rândul următor), al doilea rând. NU e
      // titlu de capitol — măsurat în OOXML, rula e `sz=20` (10pt), exact cât
      // corpul, doar `<w:b/>` (îngroșată). Un `h(1, …)` s-ar tipări la 12pt
      // (`api/_pdf/utils/template-engine.ts`), iar două paragrafe ar adăuga
      // între ele marginea de 0,4em a fiecăruia — spațiu pe care draftul nu-l
      // are. Chip-urile poartă `bold: true` fiindcă resetul de chip din PDF
      // forțează `font-weight: inherit`.
      // Titlul e GRI (#404040) ȘI îngroșat în draft — măsurat rulă cu rulă în
      // paragraful [p000]: prima rulă e `404040` + `<w:b/>`, iar a doua (numele
      // mașinii) e `EE0000`, adică un câmp de completat, deci chip la noi.
      // Griul se pune DOAR pe literal, ca în titlul Anexei 1, unde numărul și
      // data contractului rămân la culoarea implicită. Îl scriam negru.
      center(
        p(
          text('Ofertă Autoturism Rulat', [...bold, ...ETICHETA]),
          br(),
          chip('car', 'make', 'Marca', { bold: true }),
          text(' ', bold),
          chip('car', 'model', 'Model', { bold: true }),
          text(' ', bold),
          chip('car', 'trim', 'Versiune', { bold: true })
        )
      ),
      // Rândul gol dintre titlu și „Detalii Autoturism:" — draft [p001].
      p(),
      ...specBlocks(),
    ],
  },
};
