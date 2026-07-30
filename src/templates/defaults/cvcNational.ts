import type { JSONContent } from '@tiptap/core';
import {
  bold,
  boldUnderline,
  center,
  chip,
  italic,
  jp,
  marime,
  ol,
  p,
  ritm,
  stil,
  td,
  text,
  tr,
} from './builders';
import type { DefaultTemplate } from './types';

/**
 * Paragraf justificat la o mărime anume.
 *
 * Formularul ITL 054 are ȘAPTE mărimi de literă pe o singură foaie, măsurate
 * rulă cu rulă în draft. Mărimea lui de BAZĂ e 10pt — nescrisă nicăieri, adică
 * implicitul Word — și stă în rețeta documentului
 * (`api/_pdf/utils/geometriaPaginii.ts`). Aici se scriu doar abaterile:
 *
 *   * **14pt** titlul, pe trei rânduri;
 *   * **12pt** „CIF/Cod SIRIUTA" și „REMTII¹⁾" din cartușul A — rubricile-cap;
 *   * **9pt** blocurile (1) și (2), cele cu datele părților, plus tot cartușul
 *     C, „Model 2016 ITL 054", literele „B"/„C" și bifele Original/Copie;
 *   * **8pt** declarațiile de la (5) încoace, litera „A" și „(Se semnează doar
 *     pe copii)";
 *   * **7pt** o linie de despărțire;
 *   * **6pt** cele șase note de subsol și nota 7).
 *
 * Mărimea se pune pe PARAGRAF, nu pe fiecare bucată de text: blocurile (1) și
 * (2) au peste patruzeci de bucăți fiecare, iar o singură scăpare ar fi lăsat
 * un rând mai mare tocmai în mijlocul datelor clientului.
 */
const j9 = (...continut: JSONContent[]): JSONContent => marime(9, jp(...continut));
const j8 = (...continut: JSONContent[]): JSONContent => marime(8, jp(...continut));
/**
 * Rând de listă pentru notele 1)–6) de la piciorul formularului.
 *
 * NEjustificat: paragrafele listei din draft n-au `w:jc`, deci rămân aliniate la
 * stânga (verificat pe toate cinci).
 *
 * Mărimea NU se scrie aici, ci pe LISTĂ (`ritm({ pt: 6 }, ol(…))`) — semnul
 * „1)" îl desenează browserul din litera rândului de listă, nu din cea a
 * paragrafului dinăuntru. Cu 6pt doar pe paragraf, numărul ieșea la 10pt
 * deasupra unui text de 6pt: văzut pe hârtie, arăta ca un titlu.
 */
const notaLista = (...continut: JSONContent[]): JSONContent => ({
  type: 'listItem',
  content: [p(...continut)],
});

/**
 * Trimiterea la o notă de subsol — cifra RIDICATĂ, ca în draft.
 *
 * Măsurat: draftul are unsprezece bucăți ridicate, toate îngroșate. Fără
 * ridicare, „C.N.P/C.I.F4" se citește ca și cum rubrica s-ar numi „C.I.F4", iar
 * „Subsemnatul(a)3" ca și cum ar fi al treilea subsemnat.
 */
const trimitere = (semn: string): JSONContent => text(semn, [...bold, ...stil({ ridicat: true })]);

/**
 * Celulă de tabel cu paragrafe gata făcute.
 *
 * `td(...)` din `builders` primește text și-i face UN paragraf; cartușele
 * formularului au câte șase-șapte rânduri, fiecare cu mărimea lui măsurată.
 */
const celula = (...paragrafe: JSONContent[]): JSONContent => ({
  type: 'tableCell',
  content: paragrafe,
});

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
 *   - CVCN-05 RĂSTURNAT, apoi ÎNCHIS: notele 1)–6) se transcriu (decizie
 *     utilizator, 29 iulie 2026: „se transcrie tot"), iar din 30 iulie sunt
 *     LISTĂ NUMEROTATĂ cu semnul „1)" și prima linie ieșită în afară, ca în
 *     draft. Din 30 iulie sunt transcrise și cele treisprezece cutii
 *     plutitoare ale formularului — casetele A/B, antetul „Anexa nr. 2 /
 *     Model 2016 ITL 054" și cele patru de la picior — ca tabele cu chenar
 *     (`cartuse`, `cartuse-antet`, `cartuse-jos`, `cartus-lat`). Rămâne o
 *     singură deosebire: la partener ele plutesc PESTE pagină, deci titlul
 *     stă între casetele A și B; la noi curg cu textul, deci titlul vine sub
 *     ele. Un nod plutitor nou în editor n-ar aduce nimic altceva.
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
 *     → `car.engine_capacity_cm3` (ÎNCHIS 2026-07-30: chip-ul propriu scrie
 *     „X cm³", exact ca formularul; înainte se folosea `car.engine_capacity`,
 *     care scrie „X cmc" — forma cerută de Anexa 1 și de ofertă); (4) both „«...» lei" → `sale.price_lei`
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
 *     RIDICATE, ca în draft: „Subsemnatul(a)³", „C.N.P/C.I.F⁴", „⁵⁾", „⁶⁾"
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
      /* Cartușele oficiale ale formularului ITL 054 (decizie utilizator 29 iul
         2026: „se transcrie tot”).

         În draft sunt 13 casete care PLUTESC peste pagină, fiecare cu chenar de
         0,75 pt. Măsurate (`scripts/fidelitate/masoara-cutiile.py`), cele de sus
         stau UNA LÂNGĂ ALTA, nu una sub alta:

           caseta A (organul fiscal)  x = −2,3 mm, lățime 57,1 mm
           caseta B (fără debite)     x = 135,8 mm, lățime 53,1 mm
           antetul „Anexa nr. 2"      x = 104,6 mm · „Model 2016 ITL 054" x = 62,8 mm

         Le tipăream una sub alta, ca pe niște paragrafe obișnuite — actul nu mai
         semăna cu formularul de la ghișeu. Acum sunt un tabel cu chenar (clasa
         `cartuse`), fiindcă un tabel curge cu pagina și arată la fel pe toate
         cele trei suprafețe; o casetă cu adevărat plutitoare ar cere un nod nou
         în editor, ceea ce nu aduce nimic în plus aici.

         Coloana din mijloc e golul de 81 mm dintre casete: fără chenar, cu
         titlul înăuntru.

         Rândurile punctate rămân punctate: le completează funcționarul de la
         fisc cu pixul, nu aplicația. */
      {
        type: 'table',
        attrs: { class: 'cartuse-antet' },
        content: [
          tr(
            td(),
            celula(marime(9, p(text('Model 2016 ITL 054', bold)))),
            td(),
            td(text('Anexa nr. 2', bold)),
            td()
          ),
        ],
      },
      {
        type: 'table',
        attrs: { class: 'cartuse' },
        content: [
          tr(
            celula(
              marime(8, p(text('A', bold))),
              marime(12, p(text('CIF/Cod SIRIUTA', bold))),
              marime(9, p(text('Adresa', bold))),
              marime(9, p(text('Tel/fax.e-mail', bold))),
              marime(12, p(text(' REMTII', bold), trimitere('1)'))),
              p(),
              marime(
                9,
                p(text('Nr. ............................/.....................2016', bold))
              ),
              marime(9, p(text('Rol nr.: ..........................................', bold))),
              /* Cele două pătrățele de bifat („Original" / „Copie") stau ÎN
                 caseta A, sub „Rol nr.", nu sub tot capul formularului: în
                 draft sunt două casete goale de 2,5 × 2,5 mm, așezate acolo.
                 Semnul e „□", ca bifele acordului GDPR. */
              marime(9, p(text('  □ Original             □ Copie', bold)))
            ),
            /* Coloana din mijloc e golul de 78 mm dintre casete — și acolo stă
               TITLUL, ca în draft, nu sub casete.

               Nu e o mutare de dragul asemănării: titlul are trei rânduri de
               14pt, adică vreo 17 mm. Puse sub casete, împingeau formularul
               umplut pe pagina a doua — se vede pe previzualizare, „Pagina 2
               din 2". În golul dintre casete nu costă niciun milimetru, fiindcă
               oricum e aer. */
            celula(
              /* Fără spațiile de la începutul rândurilor: în draft ele făceau
                 centrarea cu mâna, dar aici paragrafele sunt deja centrate, iar
                 spațiile (pe care foaia le păstrează, `pre-wrap`) împingeau
                 „A UNUI MIJLOC DE TRANSPORT" peste lățimea golului, deci pe
                 două rânduri. */
              marime(14, center(p(text('CONTRACT DE', bold)))),
              marime(14, center(p(text('ÎNSTRĂINARE - DOBÂNDIRE', bold)))),
              marime(14, center(p(text('A UNUI MIJLOC DE TRANSPORT', bold))))
            ),
            celula(
              marime(9, p(text('B', bold))),
              p(
                text(
                  'Vânzătorul nu are debite la data de întâi a lunii următoare înregistrării actului de înstrăinare-dobândire',
                  bold
                ),
                trimitere('2)')
              ),
              center(p(text('(se completează și pe copii):'))),
              p(text('Prenumele …………………...', bold)),
              p(text('Numele ……………………….', bold)),
              p(text('Funcția ……………………..', bold)),
              p(text('LS.', bold))
            )
          ),
        ],
      },
      /* Tot corpul formularului — de la „(1) PERSOANA CARE ÎNSTRĂINEAZĂ" până
         la rândul semnăturilor — stă ÎNTR-O RAMĂ, ca la ghișeu.

         În draft nu e o casetă plutitoare, ci optsprezece paragrafe cu
         ACELAȘI chenar (`w:pBdr`): `single`, `sz=4` (adică 4 optimi de punct =
         0,5 pt), cu spații de 1 pt sus și jos, 4 pt la stânga și 10 pt la
         dreapta. Word lipește chenarele paragrafelor vecine identice într-o
         ramă continuă — de aceea pe hârtie se vede o singură cutie, nu
         optsprezece.

         Liniile dinăuntru, dintre secțiuni, NU sunt chenare: sunt rânduri de
         liniuțe de subliniere scrise cu tastatura, exact ca în draft.

         La noi rama e un tabel cu o singură celulă (`cartus-lat`), fiindcă
         paragrafele noastre n-au chenar propriu. Dacă textul se lungește peste
         o pagină, rama se rupe la fel ca la Word. */
      {
        type: 'table',
        attrs: { class: 'cartus-lat' },
        content: [
          tr(
            celula(
              j9(
                text('(1) PERSOANA CARE ÎNSTRĂINEAZĂ ', bold),
                text('Subsemnatul(a)'),
                trimitere('3'),
                text(' ………………………………….,'),
                text(' Subscrisa', italic),
                text(' '),
                chip('dealership', 'company_name', 'Firma'),
                text(' cu sediul în ROMÂNIA/.................., județul: ', italic),
                chip('dealership', 'county', 'Județ'),
                text(', codul poștal ', italic),
                chip('dealership', 'postal_code', 'Cod poștal'),
                text(', municipiul/orașul/comuna: ', italic),
                chip('dealership', 'city', 'Oraș'),
                text(', satul/sectorul: ............., ', italic),
                chip('dealership', 'address', 'Adresă'),
                // „bl. ....., sc. ......, et. ..., ap. ..." erau tipărite aici degeaba:
                // sediul dealerului e un singur câmp liber în bază, deci rubricile
                // n-aveau de unde să se completeze niciodată. Scoase şi de partea
                // cumpărătorului, din acelaşi motiv — vezi `randAdresa`.
                text(', identificat prin B.I./', italic),
                text('C.I./', bold),
                text('C.I.P./Pașaport număr document ', italic),
                chip('dealership', 'representative_id', 'Act identitate reprezentant'),
                text(', C.N.P/C.I.F', italic),
                trimitere('4'),
                text(' ', italic),
                chip('dealership', 'cui', 'CUI'),
                text(', tel./fax: ', italic),
                chip('dealership', 'phone', 'Telefon firma'),
                text(', e-mail: ', italic),
                chip('dealership', 'email', 'Email firma'),
                text(' , reprezentată prin ', italic),
                chip('dealership', 'representative_name', 'Reprezentant legal'),
                trimitere('5)'),
                text(', în calitate de proprietar/coproprietar/moștenitor'),
                trimitere('6)'),
                text('/mandatar/'),
                text('acționar unic/asociat/administrator/împuternicit', italic),
                text(
                  ' cu domiciliul fiscal în ROMÂNIA/................., județul:..............., codul poștal ....................., municipiul/orașul/comuna, satul/sectorul ........................, str....................., nr........ bl......., sc., et. .., ap...., identificat prin B.I./C.I./C.I.P./Pașaport seria........, nr.........., C.I.F..........................., tel./fax......................., e-mail:........................................'
                )
              ),
              jp(
                text(
                  '____________________________________________________________________________________________________',
                  bold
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
              j9(
                text('(2) PERSOANA CARE DOBÂNDEȘTE ', bold),
                // Cumpărătorul persoană fizică — NU semnatarul. Când mașina o cumpără
                // firma, rubrica rămâne punctată: reprezentanta nu e dobânditoare, iar
                // actul se depune la fisc pentru înmatriculare și impozit, unde contează
                // exact cine dobândește.
                text('Subsemnatul(a)'),
                trimitere('3'),
                text(': '),
                chip('customer', 'individual_name', 'Cumpărător persoană fizică'),
                text(','),
                text(' Subscrisa', italic),
                text(' '),
                chip('customer', 'company_name', 'Denumire firmă (gol la PF)'),
                text(' cu sediul în ROMÂNIA/...................., județul: ', italic),
                chip('customer', 'county', 'Județ client'),
                text(', codul poștal: ', italic),
                chip('customer', 'postal_code', 'Cod poștal client'),
                text(', municipiul/orașul/comuna: ', italic),
                chip('customer', 'city', 'Localitate client'),
                // UN singur câmp pentru tot rândul de adresă, nu șase rubrici. Actul se
                // tipărește complet, nu se dă clientului să-l completeze de mână — deci
                // pentru cine stă la casă nu are rost să iasă „bl. ....., sc. .....,
                // et. ....., ap. .....". Câmpul sare peste ce nu există și păstrează
                // tipul arterei scris de om („Calea Victoriei", nu „str. Calea
                // Victoriei").
                text(', satul/sectorul ....................., ', italic),
                chip('customer', 'street_line', 'Adresa pe un rând (stradă, nr., bloc…)'),
                text(', identificat prin B.I./C.I./C.I.P./Pașaport ', italic),
                chip('customer', 'id_full', 'C.I. (serie + număr)'),
                text(' , C.N.P/C.I.F', italic),
                trimitere('4'),
                text(' ', italic),
                chip('customer', 'fiscal_id', 'CNP / CIF'),
                text(', tel./fax: ', italic),
                chip('customer', 'phone', 'Telefon client'),
                text(', e-mail: ', italic),
                chip('customer', 'email', 'Email client'),
                text(', reprezentată prin', italic),
                text('5) '),
                // Fără sufixul de funcție: formularul îl cere singur imediat după, în
                // lista de calități de bifat.
                chip('customer', 'representative_name', 'Reprezentant client (doar numele)'),
                trimitere('5)'),
                text(', în calitate de proprietar/coproprietar/moștenitor'),
                trimitere('6)'),
                text('/mandatar/'),
                text('acționar unic/asociat/administrator/', italic),
                text(
                  'împuternicit cu domiciliul fiscal în ROMÂNIA/............., județul.................., codul poștal ....................., municipiul/orașul/comuna, satul/sectorul ..........................., str. ............................., nr. .., bl. .. , sc. .., et. .., ap. .., identificat prin B.I./C.I./C.I.P./Pașaport seria..., nr...., C.I.F............................., tel./fax..............................., e-mail:...........................'
                )
              ),
              jp(
                text(
                  '____________________________________________________________________________________________________',
                  bold
                )
              ),
              jp(text('(3) OBIECTUL CONTRACTULUI', bold)),
              jp(
                text('Mijlocul de transport: marca'),
                text(': ', bold),
                chip('car', 'make', 'Marca'),
                text(', tipul: '),
                chip('car', 'model', 'Model'),
                text(', număr de identificare: '),
                chip('car', 'vin', 'VIN'),
                text(', Serie motor: '),
                chip('car', 'engine_serial', 'Serie motor'),
                text(', seria șasiu: '),
                chip('car', 'vin', 'VIN'),
                text(',. capacitatea cilindrică: '),
                // „cm³", nu „cmc": formularul de ghișeu își scrie unitatea exact așa
                // (măsurat în draft), iar Anexa 1 și oferta o scriu „cmc". De aceea sunt
                // două chip-uri pe aceeași cifră, nu unul.
                chip('car', 'engine_capacity_cm3', 'Capacitate cilindrică (cm³)'),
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
              jp(
                text(
                  '____________________________________________________________________________________________________'
                )
              ),
              p(),
              jp(
                text('(4) PREȚUL  ', bold),
                text('în cifre '),
                chip('sale', 'price_lei', 'Preț în lei', { bold: true }),
                text(' , în litere'),
                text(': ', bold),
                chip('sale', 'price_lei_words', 'Preț în litere (lei)', { bold: true })
              ),
              jp(
                text(
                  '____________________________________________________________________________________________________'
                )
              ),
              // CVCN-03 RĂSTURNAT (utilizator, 29 iulie 2026: „îngroșările EXACT ca în
              // draft, în AMBELE sensuri"). Draftul tipărește îngroșat TOT blocul de
              // jos — (5), cele două declarații, „Anexe la contract", „Atât persoana…",
              // „Începând cu data semnării…" și „Data și locul". Măsurat pe rule în
              // word/document.xml: fiecare rulă din paragrafele 72–78 are w:b.
              j8(
                text('(5)', bold),
                text(' '),
                text(
                  'Persoana care înstrăinează menționată la punctul (1) declară că mijlocul de transport este proprietatea sa, liber de orice sarcini. De asemenea, declară că a predat persoanei care dobândește menționat la punctul (2) vehiculul, cheile, certificatul de înmatriculare și cartea de identitate a vehiculului, primind de la acesta prețul prevăzut la punctul (4).',
                  bold
                )
              ),
              j8(
                text(
                  '   Persoana care dobândește menționată la punctul (2) declară că a primit de la vânzătorul menționat la punctul (1) mijlocului de transport, cheile, certificatul de înmatriculare și cartea de identitate a vehiculului, achitând persoanei care înstrăinează prețul menționat la punctul (4).',
                  bold
                )
              ),
              j8(text('   Anexe la contract :  Da        Nu', bold)),
              j8(
                text(
                  '   Atât persoana care înstrăinează, cât și dobânditorul declară, cunoscând prevederile Codului penal privind falsul și uzul de fals că toate informațiile înscrise în prezentul document corespund realității.',
                  bold
                )
              ),
              j8(
                text(
                  '  Începând cu data semnării, dobânditorul are calitatea de proprietar de drept și de fapt asupra mijlocului de transport ce face obiectul prezentului contract de înstrăinare-dobândire, preluând toate obligațiile prevăzute de lege, inclusiv cele legate de transcrierea vehiculului pe numele său, în ',
                  bold
                ),
                text('maxim 30 de zile', boldUnderline),
                text(', de la data încheierii prezentului act.', bold)
              ),
              j8(
                text('   Data și locul încheierii prezentului contract ', bold),
                chip('contract', 'signed_date', 'Data semnării', { bold: true }),
                text(' / ', bold),
                chip('dealership', 'city', 'Oraș', { bold: true })
              ),
              p(
                text(
                  'Semnătura persoanei care înstrăinează ……………….. \tSemnătura persoanei care dobândește ………………',
                  bold
                )
              )
            )
          ),
        ],
      },
      /* CVCN-05 ÎNCHIS (30 iulie 2026). Notele 1)–6) sunt LISTĂ NUMEROTATĂ în
         draft, nu paragrafe cu numărul scris de mână.

         Măsurat, legând fiecare paragraf de lista lui: `numFmt=decimal` cu
         semnul „%1)" — cifră cu PARANTEZĂ — și, pe paragrafe, text la 0,25 cm
         cu agățare de 0,385 cm, adică prima linie iese în afară.

         Ce lipsea nu era nodul (StarterKit aduce `orderedList`), ci semnul: un
         `<ol>` scrie „1.". Paranteza și agățarea le dau acum două reguli de
         stil ținute pe `ol[type="1"]`, în ambele foi. Numărul NU se mai scrie în
         text — altfel ar ieși „1) 1) REMTII".

         Tot blocul e îngroșat, ca în draft, și stă în caseta lui din stânga
         piciorului de formular (vezi comentariul de mai jos). */
      {
        type: 'table',
        attrs: { class: 'cartuse-jos' },
        content: [
          tr(
            {
              type: 'tableCell',
              content: [
                ritm(
                  { pt: 6 },
                  ol(
                    1,
                    '1',
                    notaLista(
                      text(
                        'REMTII - Registrul de evidență a mijloacelor de transport supuse înmatriculării/înregistrării de la organul fiscal local al persoanei care înstrăinează;',
                        bold
                      )
                    ),
                    notaLista(
                      text(
                        'Prin completarea de către organul fiscal local a cartușului B se atestă îndeplinirea prevederilor art. 159 alin. (5) din Legea nr. 207/2015 privind Codul de procedură fiscală, cu modificările și completările ulterioare, nemaifiind necesară eliberarea unui certificat de atestare fiscală. Cartușele  A și B se completează de organul fiscal local unde este înregistrat mijlocul de transport al persoanei care înstrăinează;',
                        bold
                      )
                    ),
                    notaLista(text('Se completează în cazul persoanelor fizice;', bold)),
                    notaLista(
                      text(
                        'Se completează: codul de identificare fiscală (codul numeric personal, numărul de identificare fiscală, după caz);.',
                        bold
                      )
                    ),
                    notaLista(text('Se completează în cazul persoanelor juridice;', bold)),
                    notaLista(
                      text(
                        'Moștenitorii trebuie să facă dovada proprietății cu certificatul de moștenitor sau, în lipsa acestuia cu sentința judecătorească, după caz;',
                        bold
                      )
                    )
                  )
                ),
              ],
            },
            td(),
            {
              type: 'tableCell',
              content: [
                center(
                  p(
                    text('Copie 1 – 4 ', bold),
                    text('„Conform cu originalul”', [{ type: 'bold' }, { type: 'italic' }])
                  )
                ),
                marime(8, center(p(text('(Se semnează doar pe copii)', bold)))),
                center(p(text('Semnătură', bold))),
                p(text('     Vânzător                           Cumpărător', bold)),
                p(text(' …………………                ……………….', bold)),
              ],
            }
          ),
        ],
      },
      /* Al doilea rând al piciorului: cartușul C și rubrica funcționarului.
         Măsurate pe draftul tipărit, numărând coloanele de pixeli negri:

           caseta din stânga   13,1 → 128,0 mm  (114,9 mm)
           golul dintre ele   128,0 → 133,3 mm  (  5,3 mm)
           caseta din dreapta 133,3 → 204,2 mm  ( 70,9 mm)

         Adică 60 % / 3 % / 37 % din cei 190,8 mm ai rândului — de aici vin
         lățimile clasei `cartuse-jos`. Rândurile stau lipite: între caseta de
         sus și cea de jos sunt 0,4 mm, cât grosimea unei linii.

         Litera „C" stă lângă „Denumirea organului fiscal local", nu deasupra
         ei, spre deosebire de „A" și „B" din capul formularului. */
      {
        type: 'table',
        attrs: { class: 'cartuse-jos' },
        content: [
          tr(
            celula(
              marime(9, p(text('C     Denumirea organului fiscal local', bold))),
              marime(9, p(text('      CIF/Cod SIRUTA', bold))),
              marime(9, p(text('      Adresa', bold))),
              marime(
                9,
                p(
                  text(
                    '      Tel/fax/e-mail                                            REMTII',
                    bold
                  ),
                  trimitere('7)')
                )
              ),
              marime(
                9,
                p(
                  text(
                    '                                            Nr. ……..............…../……….…..20…...',
                    bold
                  )
                )
              ),
              marime(
                9,
                p(
                  text(
                    '                                            Rol nr.: ….................…………….…….',
                    bold
                  )
                )
              )
            ),
            td(),
            celula(
              p(text('Prenumele …………………...', bold)),
              p(text('Numele ……………………….', bold)),
              p(text('Funcția ……………………..', bold)),
              p(text('LS.', bold))
            )
          ),
        ],
      },
      /* Nota 7) stă într-o casetă lată cât foaia (13,5 → 203,6 mm), sub cele
         patru de mai sus. În draft nu e o casetă plutitoare, ci un paragraf cu
         chenar (`w:pBdr`) — pe hârtie iese la fel. */
      {
        type: 'table',
        attrs: { class: 'cartus-lat' },
        content: [
          tr({
            type: 'tableCell',
            content: [
              marime(
                6,
                p(
                  text(
                    '7)  REMTII - registrul de evidență a mijloacelor de transport supuse înmatriculării/înregistrării de la organul fiscal local al persoanei care dobândește. Se completează pe exemplarul original care rămâne la dobânditor, pe exemplarul-copie care însoțește declarația de impunere și pe exemplarul-copie care se depune la organul competent privind înmatricularea/înregistrarea/radierea mijloacelor de transport. Cartușul C se completează de organul fiscal local de la domiciliul persoanei care a dobândit mijlocul de transport. Informațiile referitoare la transmiterea dreptului de proprietate se comunică și se menționează în Registrul național de evidență a permiselor de conducere și a vehiculelor înmatriculate; această mențiune nu produce efectul juridic al transcrierii transmiterii dreptului de proprietate.',
                    bold
                  )
                )
              ),
            ],
          }),
        ],
      },
    ],
  },
};
