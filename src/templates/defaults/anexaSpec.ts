import { ETICHETA_BENEFICII } from '@/lib/documentFieldMarkers';
import { bold, br, CERCULET, center, chip, jp, li, p, text, ul } from './builders';
import { ETICHETA, signatoryCols, specTable } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Anexa 1 — Specificație autoturism rulat.
 *
 * Source: docs/superpowers/specs/source-documents/Draft_-_Anexa_1_-_Specificatie.txt
 *
 * Diverged from `oferta` 2026-06-16 — own inline body, no longer shares
 * `specBlocks()` (only the car-spec table is shared, via `specTable()`):
 *   - titlul și subtitlul stau în ACELAȘI paragraf centrat, despărțite de un
 *     rând rupt, la mărimea textului obișnuit și NEîngroșate. În draft, toate
 *     rulele din primul paragraf sunt 10pt fără `w:b`; `h(1)`/`h(2)` le
 *     tipăreau la 12pt/11pt aldine (`api/_pdf/utils/template-engine.ts`).
 *   - make+model line CENTERED directly under the subtitle, ÎNGROȘAT.
 *   - „Detalii Autoturism:" label NOT bold, dar paragraf JUSTIFICAT.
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
      // Draftul ține titlul ȘI subtitlul în ACELAȘI paragraf centrat, despărțite
      // de un rând rupt (`w:br`), la 10pt și NEîngroșate — măsurat pe cele 7 rule
      // ale paragrafului 001, niciuna cu `w:b`. `h(1)`/`h(2)` le tipăreau la
      // 12pt/11pt aldine (`api/_pdf/utils/template-engine.ts`), adică două rânduri
      // mai mari și mai negre decât are draftul, cu un gol de paragraf între ele.
      //
      // ca nod; verificat că iese `<p style="text-align: center;">…<br>…</p>`.
      // Titlul e GRI (#404040) în draft, ca toate etichetele — 219 caractere
      // gri în tot documentul. Îl scriam negru.
      center(
        p(
          text('ANEXA 1 – Contract: ', ETICHETA),
          chip('contract', 'parent_number', 'Nr. contract părinte'),
          text('/', ETICHETA),
          chip('contract', 'parent_date', 'Data contract părinte'),
          br(),
          text('Specificație Autoturism rulat', ETICHETA)
        )
      ),
      // Rândul de sub titlu e ÎNGROȘAT în draft (paragraful 002, o singură rulă,
      // `w:b`). Îngroșarea se cere explicit pe chip-uri: resetul de chip din PDF
      // forțează `font-weight: inherit`, deci un `<strong>` în jur n-ar ajunge.
      // Aceleași TREI câmpuri ca pe ofertă — marcă, model ȘI versiune. În draft
      // rândul ăsta e o singură rubrică galbenă (un șir lung de puncte), deci
      // ce scriem în ea e alegerea noastră; pe ofertă, aceeași rubrică e
      // completată „TESLA Model 3 Standard Range - RWD", adică CU versiune.
      // Fără ea, aceeași mașină se numea altfel pe ofertă și pe anexa ei.
      center(
        p(
          chip('car', 'make', 'Marca', { bold: true }),
          text(' ', bold),
          chip('car', 'model', 'Model', { bold: true }),
          text(' ', bold),
          chip('car', 'trim', 'Versiune', { bold: true })
        )
      ),
      p(),
      jp(text('Detalii Autoturism:', ETICHETA)),
      specTable(),
      p(),
      jp(text('Pachet Beneficii incluse în preț:', bold)),
      // Chip, ca pe ofertă (aceeași etichetă, aceeași constantă). Vezi
      // `specBlocks.ts` pentru de ce nu mai e text scris de noi.
      // Bulina draftului e cerculețul GOL — măsurat în `numbering.xml`: semnul
      // e litera „o" scrisă cu Courier New, care se desenează ca un cerc mic
      // neumplut. Noi tipăream bulina plină.
      // ⚠️ NU se poate repara „global pe cerculețe goale": acordul GDPR are
      // bulina PLINĂ (semnul \uf0b7 din fontul Symbol). Cele două documente
      // chiar diferă, iar o schimbare peste tot ar strica GDPR-ul.
      ul(li(chip('contract', 'offer_benefits', ETICHETA_BENEFICII)), CERCULET),
      // Fără rând gol înainte: în draft ultima bulină de beneficii (paragraful 011)
      // e urmată IMEDIAT de titlul de preț (paragraful 012).
      jp(text('PREȚ FINAL TRANZACȚIE & CONDIȚII PLATĂ:', bold)),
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
        ),
        // Cerculețul gol, ca lista de beneficii de deasupra. Lipsea: în draft
        // TOATE cele trei liste ale Anexei 1 (5 + 2 + 1 paragrafe) au semnul „o"
        // scris cu Courier New — numărate cu
        // `scripts/fidelitate/masoara-semnul-listei.py`, legând fiecare paragraf
        // de lista lui. Rândurile de preț ieșeau cu bulină plină.
        CERCULET
      ),
      // Fără rând gol înainte (paragrafele 015 → 016 sunt lipite în draft) și fără
      // justificare (paragraful 016 e singurul din zona asta fără `w:jc`). Modelul
      // e ÎNGROȘAT ca tot rândul: în draft rula 'Model 3' poartă `w:b`.
      p(
        text('Dotări (selecție) echipare – ', bold),
        chip('car', 'model', 'Model', { bold: true }),
        text(':', bold)
      ),
      jp(chip('car', 'features', 'Dotări')),
      p(),
      jp(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
      // Coloane, nu spații. Era ultimul șablon aliniat cu spații: numele
      // dealerului e mai lat decât „VÂNZĂTOR:", așa că numele clientului
      // aluneca de sub „CUMPĂRĂTOR:" — un font proporțional nu se aliniază cu
      // spații. Aceeași tabelă fără chenar ca pe celelalte documente, care
      // aduce și `party_signature`: la o firmă, rândul spune și CUI-ul, și
      // omul care semnează.
      p(),
      // Etichetele NU sunt îngroșate în draftul ăsta (paragraful 021, rulele
      // 'VANZATOR:' și 'CUMPARATOR:' n-au `w:b`) — spre deosebire de Contractul
      // Cadru, unde sunt. De aceea opțiunea, nu o schimbare a valorii implicite.
      signatoryCols({ boldLabels: false }),
      // No baked signature (#5, user 2026-06-17): the dealer PLACES their own
      // signature manually via the toolbar SignaturePicker BEFORE generating
      // (insertDealerSignature → a `dealerSignature` node the PDF renders).
      // Buyer side is name-only — the generated PDF is sent for signing
      // manually, so no signature/anchor on the template.
    ],
  },
};
