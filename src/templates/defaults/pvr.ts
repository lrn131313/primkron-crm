import { bold, chip, p, text } from './builders';
import type { DefaultTemplate } from './types';

/**
 * Anexa 3 — Proces Verbal Predare-Primire autoturism rulat.
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_Anexa_3_-_Proces_Verbal_Predare_Primire_auto_rulat_P.F.txt
 *
 * Transcription conventions (locked by the plan, Task 13 — apply to ALL
 * default templates): static legal text verbatim from the source txt
 * (diacritics normalized, typos fixed: „sediu societatii" → „sediul
 * societății"); every «highlighted» source field → the matching chip;
 * dealer-hardcoded HardTech data → `dealership.*` chips; dotted free-text
 * lines stay literal dots (filled per delivery); signature anchors at the
 * end (dealer + customer).
 */
export const pvrTemplate: DefaultTemplate = {
  documentType: 'pvr',
  body: {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 1 },
        content: [text('Proces Verbal Predare-Primire Autoturism Rulat')],
      },
      p(
        text('Încheiat azi '),
        chip('contract', 'today', 'Data curentă'),
        text(' la sediul societății '),
        chip('dealership', 'company_name', 'Firma'),
        text(', cu sediul în '),
        chip('dealership', 'full_address', 'Adresă completă'),
        text('.')
      ),
      p(text('Între:', bold)),
      p(
        chip('dealership', 'company_name', 'Firma'),
        text(', cu sediul în '),
        chip('dealership', 'full_address', 'Adresă completă'),
        text(', cod identificare fiscală: '),
        chip('dealership', 'cui', 'CUI'),
        text(', reprezentată de '),
        chip('dealership', 'representative_name', 'Reprezentant legal'),
        text(' în calitate de '),
        chip('dealership', 'representative_title', 'Funcție reprezentant'),
        text(', în calitate de vânzător,')
      ),
      p(text('și', bold)),
      p(
        chip('customer', 'party_identity', 'Identificare parte (PF/PJ)'),
        text(', în calitate de cumpărător.')
      ),
      p(
        text('Cu ocazia predării autoturismului RULAT marca: '),
        chip('car', 'make', 'Marca'),
        text(', model: '),
        chip('car', 'model', 'Model'),
        text(', fabricat în anul '),
        chip('car', 'year', 'An fabricație'),
        text(', identificat cu serie de șasiu: '),
        chip('car', 'vin', 'VIN'),
        text(', rulaj parcurs: '),
        chip('car', 'mileage', 'Rulaj'),
        text('.')
      ),
      p(text('Odată cu predarea autoturismului au fost predate și următoarele documente:', bold)),
      // editable dotted list — dealer fills in per delivery
      {
        type: 'bulletList',
        content: Array.from({ length: 6 }, () => ({
          type: 'listItem',
          content: [
            p(
              text(
                '.....................................................................................;'
              )
            ),
          ],
        })),
      },
      p(
        text(
          'Clientul preia bunul fiind conștient de faptul că este rulat și a acceptat viciile estetice și numărul de km exprimați în scris la data semnării prezentului document.'
        )
      ),
      p(
        text('*Observații: ', bold),
        text(
          '...........................................................................................................................................................................................................'
        )
      ),
      p(
        text('Predarea s-a efectuat azi '),
        chip('contract', 'today', 'Data curentă'),
        text(' la sediul '),
        chip('dealership', 'company_name', 'Firma'),
        text(' din '),
        chip('dealership', 'city', 'Oraș'),
        text('.')
      ),
      p(
        text('Prezentul proces verbal s-a întocmit în 2 exemplare, câte unul pentru fiecare parte.')
      ),
      p(
        text('Furnizor:', bold),
        text('                                                  '),
        text('Cumpărător:', bold)
      ),
      p(
        chip('dealership', 'company_name', 'Firma'),
        text('                                  '),
        chip('customer', 'full_name', 'Nume client')
      ),
      { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
      { type: 'signatureAnchor', attrs: { signer: 'customer' } },
    ],
  },
};
