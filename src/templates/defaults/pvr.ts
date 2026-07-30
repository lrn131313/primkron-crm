import { bold, br, center, chip, indent, jp, p, text } from './builders';
import { signatoryCols } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Aliniatul procesului-verbal: **0,635 cm**, jumătate din cât are contractul
 * cadru.
 *
 * Măsurat în draft (`w:ind w:firstLine="360"` twips = 0,635 cm), pe patru
 * paragrafe: cel cu „Clientul preia bunul…", rândul gol de după el, „*Observații"
 * și „Predarea s-a efectuat azi…". Restul actului începe de la marginea din
 * stânga.
 *
 * Unealta exista de la contractul cadru, dar niciun paragraf de aici n-o folosea:
 * cele trei rânduri ieșeau lipite de margine, iar draftul le retrage.
 */
const ALINIAT = '0.635cm';

/**
 * Anexa 3 — Proces Verbal Predare-Primire autoturism rulat.
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_Anexa_3_-_Proces_Verbal_Predare_Primire_auto_rulat_P.F.txt
 * Formatting source (2026-07-18 typography pass): the partner's real
 *   `Draft - Anexa 3 - ... P.F.docx` — per-run OOXML (w:b/w:jc/w:highlight)
 *   extracted from word/document.xml. The docx justifies every clause
 *   (`jc=both`), bolds the car-data VALUES in the „Cu ocazia predării"
 *   paragraph, and bolds the signatory NAMES row (labels plain).
 *
 * Transcription conventions (locked by the plan, Task 13 — apply to ALL
 * default templates): static legal text VERBATIM from the source txt;
 * every «highlighted» source field → the matching chip (a chip that
 * carries its own unit absorbs the literal one — `car.mileage` renders
 * „X km", so the source's trailing „Km" is not duplicated); dealer
 * hardcoded HardTech data (name, address, CUI, representative, date) →
 * `dealership.*` / `contract.today` chips; dotted free-text lines stay
 * literal dots (filled per delivery); signature anchors appended at the
 * end (dealer + customer).
 *
 * COMPLETE deviation log vs the source — nothing else differs:
 *   - diacritics normalized (sursa e fără diacritice)
 *   - typo fixes: „sediu societatii" → „sediul societății"; „km." → „km"
 *   - the 6 dotted document lines are presented as a bulletList
 *   - readable-bold keeps (2026-06-16 audit decisions): „Între:"/„și"
 *     stay bold (PVR-01/02), dealer name in the Între block stays PLAIN
 *     (PVR-05 — draft bolds it), „Furnizor:/Cumpărător:" labels stay
 *     bold (PVR-03 — draft has them plain)
 *   - signatory space-padded ¶ → `signatoryCols` borderless table
 *     (proportional fonts can't column-align with spaces; cvc_cadru
 *     precedent), labels „Furnizor:/Cumpărător:", names bold per docx
 *   - the one-word connector lines „Între:"/„și" stay plain `p()` —
 *     justify is a visual no-op on single-word lines (Codex review note)
 */
export const pvrTemplate: DefaultTemplate = {
  documentType: 'pvr',
  body: {
    type: 'doc',
    content: [
      p(),
      // Titlul stă pe două rânduri, dar e UN singur paragraf — ca în draft.
      // `br()`, NU „\n": măsurat, „\n" rupe rândul în PDF (`white-space:
      // pre-wrap`) dar se strânge la un spațiu în fereastra de previzualizare.
      // Agentul ar fi văzut pe ecran altceva decât iese la imprimantă, chiar
      // pe titlul documentului.
      center(p(text('Proces Verbal Predare-Primire ', bold), br(), text('Autoturism Rulat', bold))),
      jp(
        text('Încheiat azi '),
        // `signed_date`, nu `today`. Procesul-verbal vorbește o singură dată
        // despre un singur eveniment — predarea — dar avea DOUĂ date: aici
        // ziua în care s-a deschis documentul, iar mai jos („Predarea s-a
        // efectuat azi") ziua aleasă în formular. Deschis a doua zi, actul
        // se contrazicea singur: „Încheiat azi 29 iulie … Predarea s-a
        // efectuat azi 28 iulie".
        chip('contract', 'signed_date', 'Data semnării'),
        text(' la sediul societății noastre '),
        chip('dealership', 'company_name', 'Firma'),
        text(' cu sediul în '),
        chip('dealership', 'full_address', 'Adresă completă'),
        text('.')
      ),
      jp(text('Între:')),
      jp(
        chip('dealership', 'company_name', 'Firma', { bold: true }),
        text(', ', bold),
        text('cu sediul în '),
        chip('dealership', 'full_address', 'Adresă completă'),
        text(', cod identificare fiscală: '),
        chip('dealership', 'cui', 'CUI'),
        text(', reprezentată de '),
        chip('dealership', 'representative_name', 'Reprezentant legal'),
        text(' în calitate de '),
        chip('dealership', 'representative_title', 'Funcție reprezentant'),
        text(' al societății')
      ),
      jp(text('și')),
      jp(
        chip('customer', 'party_identity', 'Identificare parte (PF/PJ)'),
        text(', în calitate de cumpărător.')
      ),
      jp(
        text('Cu ocazia predării autoturismului RULAT marca: '),
        chip('car', 'make', 'Marca', { bold: true }),
        text(', model: '),
        chip('car', 'model', 'Model', { bold: true }),
        text(', ', bold),
        text('fabricat în anul '),
        chip('car', 'year', 'An fabricație'),
        text(' ', bold),
        text('identificat cu serie de șasiu: '),
        chip('car', 'vin', 'VIN'),
        text(', ', bold),
        text('rulaj parcurs: '),
        chip('car', 'mileage', 'Rulaj'),
        text('.')
      ),
      jp(text('Odată cu predarea autoturismului au fost predate și următoarele Documente:', bold)),
      // Aceeași listă ca la art. 3.3 din contractul cadru, din aceeași sursă
      // (`cars.documents`) — contractul spune ce SE VA preda, procesul-verbal
      // consemnează ce S-A predat, deci implicit trebuie să coincidă. Până pe
      // 2026-07-27 aici erau șase rânduri punctate goale, iar contractul
      // promitea șase documente: un pachet generat se contrazicea singur.
      //
      // Rămâne editabil: dacă la predare un act lipsește (I.T.P. care vine
      // ulterior), agentul șterge rândul din editor înainte de generare.
      p(
        chip('car', 'documents', 'Acte mașină'),
        text('\n– Un exemplar semnat al contractului de vânzare-cumpărare;'),
        text('\n– Factura fiscală;')
      ),
      indent(
        jp(
          text(
            'Clientul preia bunul fiind conștient de faptul că este rulat și a acceptat viciile estetice și numărul de km exprimați în scris la data semnării prezentului document.'
          )
        ),
        ALINIAT
      ),
      p(),
      indent(
        jp(
          text('*Observații: '),
          text(
            '................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................'
          )
        ),
        ALINIAT
      ),
      p(),
      indent(
        jp(
          text('Predarea s-a efectuat azi '),
          chip('contract', 'signed_date', 'Data semnării'),
          text(' la sediul '),
          chip('dealership', 'company_name', 'Firma'),
          text(' din '),
          chip('dealership', 'city', 'Oraș'),
          text('.')
        ),
        ALINIAT
      ),
      jp(
        text('Prezentul proces verbal s-a întocmit în 2 exemplare, câte unul pentru fiecare parte.')
      ),
      signatoryCols({ boldNames: true, boldLabels: false, labels: ['Furnizor:', 'Cumpărător:'] }),
    ],
  },
};
