import { ETICHETA_BENEFICII } from '@/lib/documentFieldMarkers';
import { bold, center, chip, h, italic, li, p, text, ul } from './builders';
import { signatoryCols, specTable } from './specBlocks';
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
 *   - Pachet Beneficii: titlu îngroșat + un CHIP (`contract.offer_benefits`),
 *     nu un rând-exemplu scris de noi (29 iulie 2026). Vezi `specBlocks.ts`.
 *   - one blank line between Beneficii and Preț Final.
 *   - PREȚ FINAL: all THREE draft lines — Preț Listă / Reducere comercială /
 *     VALOARE PLATĂ (p014-p016), as bullets like the draft. (The June pass
 *     kept only the first and told the dealer to add the rest by hand; that
 *     left the client holding an annex with the car's LIST price instead of
 *     what they pay. Reverted 2026-07-26 on the user's „facem cum e în
 *     documentele din folder".)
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
      // Chip, ca pe ofertă (aceeași etichetă, aceeași constantă). Vezi
      // `specBlocks.ts` pentru de ce nu mai e text scris de noi.
      ul(li(chip('contract', 'offer_benefits', ETICHETA_BENEFICII))),
      p(),
      p(text('PREȚ FINAL TRANZACȚIE & CONDIȚII PLATĂ:', bold)),
      // Cele TREI linii ale draftului [p014-p016], repuse 2026-07-26 la cererea
      // userului („facem cum e în documentele din folder"). Scoaterea lor în
      // iunie lăsa clientul cu prețul de LISTĂ al mașinii pe anexă, nu cu suma
      // pe care o plătește — aritmetica din draft se închide: 21.900 − 300 =
      // 21.600. Bulete, nu paragrafe: în draft cele trei rânduri sunt
      // `ListParagraph,list`, ca și cele de beneficii de mai sus.
      ul(
        li(
          text('Preț Listă Autoturism: ', bold),
          chip('car', 'list_price', 'Preț de listă', { bold: true }),
          text(' (TVA inclus);', bold)
        ),
        li(
          text('Reducere comercială: ', bold),
          chip('sale', 'discount', 'Reducere', { bold: true }),
          text(' (TVA inclus);', bold)
        ),
        li(
          text('VALOARE PLATĂ (Pachet beneficii inclus): ', bold),
          chip('sale', 'sale_price', 'Preț', { bold: true }),
          // Regimul TVA e câmp și aici — tot sufixul e galben în draft [p016],
          // exact ca la ofertă și la art. 4.1 din cadru.
          text(' (', bold),
          chip('car', 'vat_regime', 'Regim TVA', { bold: true }),
          text(');', bold)
        )
      ),
      p(),
      p(
        text('Dotări (selecție) echipare – ', bold),
        chip('car', 'model', 'Model'),
        text(':', bold)
      ),
      p(chip('car', 'features', 'Dotări')),
      p(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
      // Coloane, nu spații. Era ultimul șablon aliniat cu spații: numele
      // dealerului e mai lat decât „VÂNZĂTOR:", așa că numele clientului
      // aluneca de sub „CUMPĂRĂTOR:" — un font proporțional nu se aliniază cu
      // spații. Aceeași tabelă fără chenar ca pe celelalte documente, care
      // aduce și `party_signature`: la o firmă, rândul spune și CUI-ul, și
      // omul care semnează.
      signatoryCols(),
      // No baked signature (#5, user 2026-06-17): the dealer PLACES their own
      // signature manually via the toolbar SignaturePicker BEFORE generating
      // (insertDealerSignature → a `dealerSignature` node the PDF renders).
      // Buyer side is name-only — the generated PDF is sent for signing
      // manually, so no signature/anchor on the template.
    ],
  },
};
