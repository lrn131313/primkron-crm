import { center, chip, h, p, text } from './builders';
import { specBlocks } from './specBlocks';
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
 * COMPLETE deviation log for the title block — nothing else differs:
 *   - diacritics normalized: „Oferta" → „Ofertă"
 *   - the «…» subtitle line („TESLA Model 3 Standard Range - RWD") is
 *     car data → `car.make` + `car.model` chips (plan 14a); the trim
 *     suffix („Standard Range - RWD") has no chip and is dropped — the
 *     dealer can type it after the model chip when relevant
 */
export const ofertaTemplate: DefaultTemplate = {
  documentType: 'oferta',
  body: {
    type: 'doc',
    content: [
      center(h(1, text('Ofertă Autoturism Rulat'))),
      center(
        p(
          chip('car', 'make', 'Marca'),
          text(' '),
          chip('car', 'model', 'Model'),
          text(' '),
          chip('car', 'trim', 'Versiune')
        )
      ),
      ...specBlocks(),
    ],
  },
};
