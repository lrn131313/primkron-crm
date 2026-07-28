import { bold, center, chip, h, jp, p, text } from './builders';
import type { DefaultTemplate } from './types';

/**
 * Contract de înstrăinare-dobândire a unui mijloc de transport
 * (formularul național reglementat).
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_CVC_Cadru_National.txt
 * Formatting source (2026-07-18 typography pass): the partner's real
 *   CVC-național draft docx — per-run OOXML (w:b/w:jc/w:highlight)
 *   extracted from word/document.xml. The docx justifies every body
 *   paragraph from section (1) through „Data și locul" (`jc=both`),
 *   leaves the signature line and the footnote block unjustified,
 *   centers the 3 title lines, bolds the price VALUES in (4) and sets
 *   the whole lower legal block (5)→„Data și locul" bold (plus an
 *   underline run in „Începând cu data semnării") — see CVCN-03 below.
 *   Yellow-highlighted blanks = app fields (partner convention): (1),
 *   (2), (3), (4) and the „Data și locul" date — all chipped, incl. the
 *   previously-missed acquisition date (CVCN-01).
 *
 * Chip mapping per plan Task 14e (comment refreshed 2026-07-18 to match
 * the code, which was already correct): (1) înstrăinător → granular
 * `dealership.*` (company_name as „Subscrisa", county, postal_code,
 * city, address, cui, phone, email, representative_name); (2)
 * dobânditor → `customer.party_identity` + granular
 * `customer.{fiscal_id,id_full,phone,email}` (fiscal_id = CNP/CIF,
 * PF/PJ resolver 2026-07-04); (3) obiect → granular `car.*` — „tipul" →
 * `car.model`, BOTH „număr de identificare" AND „seria șasiu" →
 * `car.vin` (per plan); (4) preț → `sale.price_lei` +
 * `sale.price_lei_words`; data și locul → `contract.signed_date`
 * (selected at generation — house convention 2026-06-27, NOT the
 * render-day `today`) + `dealership.city`. The rest of the regulated
 * form skeleton
 * (underscore separators, dotted blanks, slash-alternatives, footnote
 * block) stays VERBATIM — layout fidelity matters most here.
 *
 * Audit decisions applied (2026-06-16 fidelity audit, locked by the
 * 2026-07-18 plan — all reversible):
 *   - CVCN-01 IMPLEMENTED: „dobândit la data de ………" (yellow in the
 *     draft = app field) → `car.first_registration_date` chip
 *     (dd.MM.yyyy, same `formatDateRo` as the ITP chip on the same
 *     line; column existed, chip added end-to-end 2026-07-18)
 *   - CVCN-02 KEEP: „număr de înmatriculare/înregistrare" stays the
 *     `car.registration_number` chip (better UX than a manual blank)
 *   - CVCN-03 KEEP: the lower legal block — (5) declarations, „Anexe
 *     la contract", „Atât persoana…", „Începând cu data semnării…"
 *     (incl. its underline run), „Data și locul" — prints BOLD in the
 *     draft docx; CRM keeps regular weight (readable-bold philosophy:
 *     emphasis belongs to data, not to whole legal blocks); only the
 *     „(5) " section marker is bolded, matching markers (1)–(4)
 *   - CVCN-05 KEEP omitted: the regulated form's cartouches (A/B debit
 *     boxes, „Anexa nr. 2 / Model 2016 ITL 054" header, REMTII
 *     registration cartouche) and footnotes 1)–6) are overlays of the
 *     official form — pending partner confirmation before transcribing
 *
 * COMPLETE deviation log vs the source text — nothing else differs:
 *   - diacritics normalized (ş/ţ cedilla → ș/ț; „numar document" →
 *     „număr document"; „declară ca" → „declară că"; „pe numele sau"
 *     → „pe numele său"; „incheierii" → „încheierii"; footnote
 *     diacritics restored)
 *   - typo/artifact fixes: „asoci...........at" → „asociat" (dots
 *     interleaved inside the word are an extraction artifact, section
 *     (1) only); „vehuculelor" → „vehiculelor" and
 *     „transmiteriidreptului" → „transmiterii dreptului" (footnote);
 *     stray «,»«.» artifact after „seria șasiu" collapsed to „, ";
 *     double spaces normalized; the stray „- " line before the
 *     footnote dropped (docx footnote-separator artifact)
 *   - unit/label absorption: (3) „capacitatea cilindrică: «...» cm³"
 *     → `car.engine_capacity` (resolver renders „X cmc" — the form's
 *     literal „cm³" dropped); (4) both „«...» lei" → `sale.price_lei`
 *     / `sale.price_lei_words` (both render with trailing „lei" —
 *     literals dropped); buyer „Pașaport seria «...», nr. «...»" →
 *     `customer.id_full` (renders „seria X nr. Y" — the literal
 *     seria/nr. labels absorbed); seller „str. «...», nr. «...»" →
 *     `dealership.address` (the column holds the full street line
 *     incl. its own str./nr. text — literal labels absorbed)
 *   - hardcoded „/ Brasov" in „Data si locul" → `dealership.city`
 *     chip (dealer-hardcoded data, locked Task-13 convention)
 *   - presentation: form title (3 source lines, docx centering) joined
 *     into one level-1 heading; section markers „(1)…(5)" + their
 *     ALL-CAPS captions bolded; underscore separator runs normalized
 *     to a uniform length (source lengths vary per docx line width;
 *     the docx also bolds some separator runs — meaningless on
 *     underscores, kept plain); footnote superscript digits kept as
 *     plain text („Subsemnatul(a)3", „C.N.P/C.I.F4", „5)", „6)", „7)")
 *   - typography (2026-07-18 pass): body sentences (1)→„Data și locul"
 *     → `jp()` (docx jc=both); the „(3) OBIECTUL CONTRACTULUI" caption,
 *     the „Anexe la contract : Da / Nu" label row, the underscore
 *     separators, the signature line (unjustified in the docx too) and
 *     the footnote block stay `p()` — justify is a visual no-op on
 *     single-line label rows (PVR precedent); price VALUES in (4) →
 *     `bold: true` chips per the docx
 */
export const cvcNationalTemplate: DefaultTemplate = {
  documentType: 'cvc_national',
  body: {
    type: 'doc',
    content: [
      center(h(1, text('CONTRACT DE ÎNSTRĂINARE - DOBÂNDIRE A UNUI MIJLOC DE TRANSPORT'))),
      jp(
        text('(1) PERSOANA CARE ÎNSTRĂINEAZĂ ', bold),
        text('Subsemnatul(a)3 …………………………………., Subscrisa '),
        chip('dealership', 'company_name', 'Firma'),
        text(' cu sediul în ROMÂNIA/.................., județul: '),
        chip('dealership', 'county', 'Județ'),
        text(', codul poștal '),
        chip('dealership', 'postal_code', 'Cod poștal'),
        text(', municipiul/orașul/comuna: '),
        chip('dealership', 'city', 'Oraș'),
        text(', satul/sectorul: ............., '),
        chip('dealership', 'address', 'Adresă'),
        // „bl. ....., sc. ......, et. ..., ap. ..." erau tipărite aici degeaba:
        // sediul dealerului e un singur câmp liber în bază, deci rubricile
        // n-aveau de unde să se completeze niciodată. Scoase şi de partea
        // cumpărătorului, din acelaşi motiv — vezi `randAdresa`.
        text(
          ', identificat prin B.I./C.I./C.I.P./Pașaport număr document seria: ..................., C.N.P/C.I.F4 '
        ),
        chip('dealership', 'cui', 'CUI'),
        text(', tel./fax: '),
        chip('dealership', 'phone', 'Telefon firma'),
        text(', e-mail: '),
        chip('dealership', 'email', 'Email firma'),
        text(', reprezentată prin '),
        chip('dealership', 'representative_name', 'Reprezentant legal'),
        text(
          '5), în calitate de proprietar/coproprietar/moștenitor6)/mandatar/acționar unic/asociat/administrator/împuternicit cu domiciliul fiscal în ROMÂNIA/................., județul: ..............., codul poștal ....................., municipiul/orașul/comuna, satul/sectorul ........................, str. ...................., nr. ....... bl. ......, sc., et. .., ap. ...., identificat prin B.I./C.I./C.I.P./Pașaport seria ........, nr. .........., C.I.F. .........................., tel./fax ......................., e-mail: ........................................'
        )
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      /* Rubricile formularului ITL au înțelesuri juridice distincte, iar
         șablonul le încurca. `customer.party_identity` — care compune TOT blocul
         (nume, CNP, C.I., adresă, telefon) — stătea după „Subsemnatul(a)", deci
         o firmă se tipărea în rubrica pentru persoană fizică, iar „Subscrisa"
         rămânea cu puncte. Pe deasupra, CNP-ul, C.I. și telefonul ieșeau A DOUA
         oară mai jos, unde formularul le cere separat.

         Acum fiecare rubrică are chip-ul ei: „Subsemnatul(a)" = persoana fizică
         (`signatory_name` — la un PJ, reprezentantul legal), „Subscrisa" =
         firma (`company_name`, gol la PF), iar adresa e spartă pe cele nouă
         căsuțe ale ei. „satul/sectorul" rămâne cu puncte: nu există coloană
         nici la client, nici la dealer — e o lipsă de model de date, notată în
         audit, nu ceva ce pot rezolva aici. */
      jp(
        text('(2) PERSOANA CARE DOBÂNDEȘTE ', bold),
        // Cumpărătorul persoană fizică — NU semnatarul. Când mașina o cumpără
        // firma, rubrica rămâne punctată: reprezentanta nu e dobânditoare, iar
        // actul se depune la fisc pentru înmatriculare și impozit, unde contează
        // exact cine dobândește.
        text('Subsemnatul(a)3: '),
        chip('customer', 'individual_name', 'Cumpărător persoană fizică'),
        text(', Subscrisa '),
        chip('customer', 'company_name', 'Denumire firmă (gol la PF)'),
        text(' cu sediul în ROMÂNIA/...................., județul: '),
        chip('customer', 'county', 'Județ client'),
        text(', codul poștal: '),
        chip('customer', 'postal_code', 'Cod poștal client'),
        text(', municipiul/orașul/comuna: '),
        chip('customer', 'city', 'Localitate client'),
        // UN singur câmp pentru tot rândul de adresă, nu șase rubrici. Actul se
        // tipărește complet, nu se dă clientului să-l completeze de mână — deci
        // pentru cine stă la casă nu are rost să iasă „bl. ....., sc. .....,
        // et. ....., ap. .....". Câmpul sare peste ce nu există și păstrează
        // tipul arterei scris de om („Calea Victoriei", nu „str. Calea
        // Victoriei").
        text(', satul/sectorul ....................., '),
        chip('customer', 'street_line', 'Adresa pe un rând (stradă, nr., bloc…)'),
        text(', identificat prin B.I./C.I./C.I.P./Pașaport '),
        chip('customer', 'id_full', 'C.I. (serie + număr)'),
        text(', C.N.P/C.I.F4 '),
        chip('customer', 'fiscal_id', 'CNP / CIF'),
        text(', tel./fax: '),
        chip('customer', 'phone', 'Telefon client'),
        text(', e-mail: '),
        chip('customer', 'email', 'Email client'),
        text(', reprezentată prin5) '),
        // Fără sufixul de funcție: formularul îl cere singur imediat după, în
        // lista de calități de bifat.
        chip('customer', 'representative_name', 'Reprezentant client (doar numele)'),
        text(
          ', în calitate de proprietar/coproprietar/moștenitor6)/mandatar/acționar unic/asociat/administrator/împuternicit cu domiciliul fiscal în ROMÂNIA/............., județul .................., codul poștal ....................., municipiul/orașul/comuna, satul/sectorul ..........................., str. ............................., nr. .., bl. .. , sc. .., et. .., ap. .., identificat prin B.I./C.I./C.I.P./Pașaport seria ..., nr. ...., C.I.F. ............................, tel./fax ..............................., e-mail: ...........................'
        )
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      p(text('(3) OBIECTUL CONTRACTULUI', bold)),
      jp(
        text('Mijlocul de transport: marca: '),
        chip('car', 'make', 'Marca'),
        text(', tipul: '),
        chip('car', 'model', 'Model'),
        text(', număr de identificare: '),
        chip('car', 'vin', 'VIN'),
        text(', Serie motor: '),
        chip('car', 'engine_serial', 'Serie motor'),
        text(', seria șasiu: '),
        chip('car', 'vin', 'VIN'),
        text(', capacitatea cilindrică: '),
        chip('car', 'engine_capacity', 'Capacitate cilindrică'),
        text(
          ', greutate maximă admisă (pentru remorci/semiremorci) …....….… tone, număr de înmatriculare/înregistrare '
        ),
        // CVCN-02 KEEP: chip instead of the form's manual blank.
        chip('car', 'registration_number', 'Nr. înmatriculare'),
        text(', data la care expiră inspecția tehnică periodică: '),
        chip('car', 'itp_expiry_date', 'Expirare ITP'),
        text(' numărul cărții de identitate a vehiculului: '),
        chip('car', 'civ_series', 'Serie CIV'),
        text(', anul de fabricație '),
        chip('car', 'year', 'An fabricație'),
        text(', norma euro '),
        chip('car', 'emission_standard', 'Normă de poluare'),
        text(', dobândit la data de '),
        // CVCN-01: yellow blank in the draft → app field (dd.MM.yyyy).
        chip('car', 'first_registration_date', 'Data primei înmatriculări'),
        text(' conform Certificat de Înmatriculare Vehicul')
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      jp(
        text('(4) PREȚUL ', bold),
        text('în cifre '),
        chip('sale', 'price_lei', 'Preț în lei', { bold: true }),
        text(', în litere: '),
        chip('sale', 'price_lei_words', 'Preț în litere (lei)', { bold: true })
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      // CVCN-03 KEEP: the draft prints this whole lower block bold (plus an
      // underline run in „Începând cu data semnării") — CRM keeps regular
      // weight; only the „(5) " marker is bold, matching markers (1)–(4).
      jp(
        text('(5) ', bold),
        text(
          'Persoana care înstrăinează menționată la punctul (1) declară că mijlocul de transport este proprietatea sa, liber de orice sarcini. De asemenea, declară că a predat persoanei care dobândește menționat la punctul (2) vehiculul, cheile, certificatul de înmatriculare și cartea de identitate a vehiculului, primind de la acesta prețul prevăzut la punctul (4).'
        )
      ),
      jp(
        text(
          'Persoana care dobândește menționată la punctul (2) declară că a primit de la vânzătorul menționat la punctul (1) mijlocului de transport, cheile, certificatul de înmatriculare și cartea de identitate a vehiculului, achitând persoanei care înstrăinează prețul menționat la punctul (4).'
        )
      ),
      p(text('Anexe la contract :  Da        Nu')),
      jp(
        text(
          'Atât persoana care înstrăinează, cât și dobânditorul declară, cunoscând prevederile Codului penal privind falsul și uzul de fals că toate informațiile înscrise în prezentul document corespund realității.'
        )
      ),
      jp(
        text(
          'Începând cu data semnării, dobânditorul are calitatea de proprietar de drept și de fapt asupra mijlocului de transport ce face obiectul prezentului contract de înstrăinare-dobândire, preluând toate obligațiile prevăzute de lege, inclusiv cele legate de transcrierea vehiculului pe numele său, în maxim 30 de zile, de la data încheierii prezentului act.'
        )
      ),
      jp(
        text('Data și locul încheierii prezentului contract '),
        chip('contract', 'signed_date', 'Data semnării'),
        text(' / '),
        chip('dealership', 'city', 'Oraș')
      ),
      p(
        text('Semnătura persoanei care înstrăinează ……………….. '),
        text('        '),
        text('Semnătura persoanei care dobândește ………………')
      ),
      // CVCN-05 KEEP omitted: the regulated form's cartouches + footnotes
      // 1)–6) are official-form overlays — pending partner confirmation.
      p(
        text(
          '7)  REMTII - registrul de evidență a mijloacelor de transport supuse înmatriculării/înregistrării de la organul fiscal local al persoanei care dobândește. Se completează pe exemplarul original care rămâne la dobânditor, pe exemplarul-copie care însoțește declarația de impunere și pe exemplarul-copie care se depune la organul competent privind înmatricularea/înregistrarea/radierea mijloacelor de transport. Cartușul C se completează de organul fiscal local de la domiciliul persoanei care a dobândit mijlocul de transport. Informațiile referitoare la transmiterea dreptului de proprietate se comunică și se menționează în Registrul național de evidență a permiselor de conducere și a vehiculelor înmatriculate; această mențiune nu produce efectul juridic al transcrierii transmiterii dreptului de proprietate.'
        )
      ),
    ],
  },
};
