import { center, chip, h, p, text } from './builders';
import { specBlocks } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Anexa 1 — Specificație autoturism rulat.
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_Anexa_1_-_Specificatie.txt
 *
 * Everything from „Detalii Autoturism:" onward is shared verbatim with
 * `oferta` via `specBlocks.ts` — see ITS header for the complete
 * deviation log of the shared body.
 *
 * COMPLETE deviation log for the title block — nothing else differs:
 *   - diacritics normalized: „Specificatie" → „Specificație"
 *   - header dotted fields „ANEXA 1 – Contract: «...»/«...»" →
 *     `contract.parent_number` + `contract.parent_date` chips (plan 14b)
 *   - the «…» dotted subtitle line (the car, cf. the oferta source where
 *     the same position holds „TESLA Model 3 …") → `car.make` +
 *     `car.model` chips (plan 14b)
 *   - presentation: „ANEXA 1 – Contract: …" as level-1 heading,
 *     „Specificație Autoturism rulat" as level-2 heading (docx title
 *     hierarchy lost in the txt dump)
 */
export const anexaSpecTemplate: DefaultTemplate = {
  documentType: 'anexa_spec',
  body: {
    type: 'doc',
    content: [
      center(
        h(
          1,
          text('ANEXA 1 – Contract: '),
          chip('contract', 'parent_number', 'Nr. contract părinte'),
          text('/'),
          chip('contract', 'parent_date', 'Data contract părinte')
        )
      ),
      h(2, text('Specificație Autoturism rulat')),
      p(chip('car', 'make', 'Marca'), text(' '), chip('car', 'model', 'Model')),
      ...specBlocks(),
    ],
  },
};
