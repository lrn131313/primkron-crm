import { bold, center, chip, h, p, text } from './builders';
import type { DefaultTemplate } from './types';

/**
 * Contract de înstrăinare-dobândire a unui mijloc de transport
 * (formularul național reglementat).
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_CVC_Cadru_National.txt
 *
 * Chip mapping per plan Task 14e: (1) înstrăinător → granular
 * `dealership.*` (company_name as „Subscrisa", county, postal_code,
 * city, address, cui, phone, email, representative_name); (2)
 * dobânditor → `customer.party_identity` + granular `customer.{cnp,
 * id_full,phone,email}`; (3) obiect → granular `car.*` — „tipul" →
 * `car.model`, BOTH „număr de identificare" AND „seria șasiu" →
 * `car.vin` (per plan); (4) preț → `sale.price_lei` +
 * `sale.price_lei_words`; data și locul → `contract.today` +
 * `dealership.city`. The rest of the regulated form skeleton
 * (underscore separators, dotted blanks, slash-alternatives, footnote
 * block) stays VERBATIM — layout fidelity matters most here.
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
 *     into one level-1 heading; section markers „(1)…(4)" + their
 *     ALL-CAPS captions bolded; underscore separator runs normalized
 *     to a uniform length (source lengths vary per docx line width);
 *     footnote superscript digits kept as plain text („Subsemnatul(a)3",
 *     „C.N.P/C.I.F4", „5)", „6)", „7)")
 */
export const cvcNationalTemplate: DefaultTemplate = {
  documentType: 'cvc_national',
  body: {
    type: 'doc',
    content: [
      center(h(1, text('CONTRACT DE ÎNSTRĂINARE - DOBÂNDIRE A UNUI MIJLOC DE TRANSPORT'))),
      p(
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
        text(
          ', bl. ....., sc. ......, et. ..., ap. ..., identificat prin B.I./C.I./C.I.P./Pașaport număr document seria: ..................., C.N.P/C.I.F4 '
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
      p(
        text('(2) PERSOANA CARE DOBÂNDEȘTE ', bold),
        text('Subsemnatul(a)3: '),
        chip('customer', 'party_identity', 'Identificare parte (PF/PJ)'),
        text(
          ', Subscrisa ..................................... cu sediul în ROMÂNIA/...................., județul: ...................., codul poștal: ..........., municipiul/orașul/comuna: ......................., satul/sectorul ....................., str. ..........................., nr. ...., bl. ........, sc. ..., et. ..., ap. ..., identificat prin B.I./C.I./C.I.P./Pașaport '
        ),
        chip('customer', 'id_full', 'C.I. (serie + număr)'),
        text(', C.N.P/C.I.F4 '),
        chip('customer', 'cnp', 'CNP'),
        text(', tel./fax: '),
        chip('customer', 'phone', 'Telefon client'),
        text(', e-mail: '),
        chip('customer', 'email', 'Email client'),
        text(
          ', reprezentată prin5), în calitate de proprietar/coproprietar/moștenitor6)/mandatar/acționar unic/asociat/administrator/împuternicit cu domiciliul fiscal în ROMÂNIA/............., județul .................., codul poștal ....................., municipiul/orașul/comuna, satul/sectorul ..........................., str. ............................., nr. .., bl. .. , sc. .., et. .., ap. .., identificat prin B.I./C.I./C.I.P./Pașaport seria ..., nr. ...., C.I.F. ............................, tel./fax ..............................., e-mail: ...........................'
        )
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      p(text('(3) OBIECTUL CONTRACTULUI', bold)),
      p(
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
        chip('car', 'registration_number', 'Nr. înmatriculare'),
        text(', data la care expiră inspecția tehnică periodică: '),
        chip('car', 'itp_expiry_date', 'Expirare ITP'),
        text(' numărul cărții de identitate a vehiculului: '),
        chip('car', 'civ_series', 'Serie CIV'),
        text(', anul de fabricație '),
        chip('car', 'year', 'An fabricație'),
        text(', norma euro '),
        chip('car', 'emission_standard', 'Normă de poluare'),
        text(
          ', dobândit la data de .......................... conform Certificat de Înmatriculare Vehicul'
        )
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      p(
        text('(4) PREȚUL ', bold),
        text('în cifre '),
        chip('sale', 'price_lei', 'Preț în lei'),
        text(', în litere: '),
        chip('sale', 'price_lei_words', 'Preț în litere (lei)')
      ),
      p(
        text(
          '____________________________________________________________________________________________________'
        )
      ),
      p(
        text(
          '(5) Persoana care înstrăinează menționată la punctul (1) declară că mijlocul de transport este proprietatea sa, liber de orice sarcini. De asemenea, declară că a predat persoanei care dobândește menționat la punctul (2) vehiculul, cheile, certificatul de înmatriculare și cartea de identitate a vehiculului, primind de la acesta prețul prevăzut la punctul (4).'
        )
      ),
      p(
        text(
          'Persoana care dobândește menționată la punctul (2) declară că a primit de la vânzătorul menționat la punctul (1) mijlocului de transport, cheile, certificatul de înmatriculare și cartea de identitate a vehiculului, achitând persoanei care înstrăinează prețul menționat la punctul (4).'
        )
      ),
      p(text('Anexe la contract :  Da        Nu')),
      p(
        text(
          'Atât persoana care înstrăinează, cât și dobânditorul declară, cunoscând prevederile Codului penal privind falsul și uzul de fals că toate informațiile înscrise în prezentul document corespund realității.'
        )
      ),
      p(
        text(
          'Începând cu data semnării, dobânditorul are calitatea de proprietar de drept și de fapt asupra mijlocului de transport ce face obiectul prezentului contract de înstrăinare-dobândire, preluând toate obligațiile prevăzute de lege, inclusiv cele legate de transcrierea vehiculului pe numele său, în maxim 30 de zile, de la data încheierii prezentului act.'
        )
      ),
      p(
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
      { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
      { type: 'signatureAnchor', attrs: { signer: 'customer' } },
      p(
        text(
          '7)  REMTII - registrul de evidență a mijloacelor de transport supuse înmatriculării/înregistrării de la organul fiscal local al persoanei care dobândește. Se completează pe exemplarul original care rămâne la dobânditor, pe exemplarul-copie care însoțește declarația de impunere și pe exemplarul-copie care se depune la organul competent privind înmatricularea/înregistrarea/radierea mijloacelor de transport. Cartușul C se completează de organul fiscal local de la domiciliul persoanei care a dobândit mijlocul de transport. Informațiile referitoare la transmiterea dreptului de proprietate se comunică și se menționează în Registrul național de evidență a permiselor de conducere și a vehiculelor înmatriculate; această mențiune nu produce efectul juridic al transcrierii transmiterii dreptului de proprietate.'
        )
      ),
    ],
  },
};
