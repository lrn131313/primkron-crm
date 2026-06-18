import { bold, center, chip, h, italic, li, p, text, ul } from './builders';
import { specTable } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Anexa 1 — Specificație autoturism rulat.
 *
 * Source: docs/superpowers/specs/source-documents/Draft_-_Anexa_1_-_Specificatie.txt
 *
 * Diverged from `oferta` 2026-06-16 — own inline body, no longer shares
 * `specBlocks()` (only the car-spec table is shared, via `specTable()`):
 *   - title „ANEXA 1 – Contract: «nr»/«data»" (centered h1) + parent_number
 *     / parent_date chips; „Specificație Autoturism rulat" centered h2.
 *   - make+model line CENTERED directly under the subtitle.
 *   - „Detalii Autoturism:" label NOT bold.
 *   - Pachet Beneficii: bold header + one italic lorem-ipsum placeholder
 *     bullet (editable; dealer fills the real lines per car).
 *   - one blank line between Beneficii and Preț Final.
 *   - PREȚ FINAL: ONLY „Preț Listă Autoturism" by default; Reducere /
 *     Valoare plată removed — the dealer adds them manually if needed.
 *   - one blank line between Preț Final and Dotări.
 *   - order: Dotări → Data → VÂNZĂTOR (left) / CUMPĂRĂTOR (right) → names.
 *   - seller signature anchor as a placeholder — the 3-mode signature
 *     capture is the dedicated signature feature; buyer = name only.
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
      center(h(2, text('Specificație Autoturism rulat'))),
      center(p(chip('car', 'make', 'Marca'), text(' '), chip('car', 'model', 'Model'))),
      p(text('Detalii Autoturism:')),
      specTable(),
      p(text('Pachet Beneficii incluse în preț:', bold)),
      ul(li(text('Lorem ipsum dolor sit amet.', italic))),
      p(),
      p(text('PREȚ FINAL TRANZACȚIE & CONDIȚII PLATĂ:', bold)),
      p(
        text('Preț Listă Autoturism: '),
        chip('car', 'list_price', 'Preț de listă'),
        text(' (TVA inclus);')
      ),
      p(),
      p(
        text('Dotări (selecție) echipare – ', bold),
        chip('car', 'model', 'Model'),
        text(':', bold)
      ),
      p(chip('car', 'features', 'Dotări')),
      p(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
      p(
        text('VÂNZĂTOR:', bold),
        text('                                                                              '),
        text('CUMPĂRĂTOR:', bold)
      ),
      p(
        chip('dealership', 'company_name', 'Firma'),
        text('                                                           '),
        chip('customer', 'full_name', 'Nume client')
      ),
      // Dealer signature (#5): the dealer's CONFIGURED signature (image/typed/
      // drawn from Settings), rendered in-flow under the VÂNZĂTOR name. `mode:
      // 'default'` resolves to each dealer's signature_default_mode at render.
      // Buyer side is name-only (no anchor) per the Anexă spec. Replaces the
      // former seller `signatureAnchor` (Documenso e-sign placeholder).
      { type: 'dealerSignature', attrs: { mode: 'default' } },
    ],
  },
};
