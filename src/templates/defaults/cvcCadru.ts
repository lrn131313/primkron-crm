import { bold, boldUnderline, center, chip, ijp, italic, jp, p, text } from './builders';
import { signatoryCols } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Contract cadru de vânzare-cumpărare a unui autovehicul rulat.
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_Contract_Cadru_-_Autoturism_rulat.txt
 * Formatting source (2026-07-02): the partner's real
 *   `Draft Contract Cadru - Autoturism rulat.docx` — per-run OOXML
 *   (w:b/w:u/w:jc/w:rFonts) extracted directly from word/document.xml,
 *   replacing the earlier guesses made from the formatting-less txt dump.
 *
 * Chip mapping per plan Task 14c: Preambul seller block →
 * `dealership.*`; buyer block → `customer.party_identity` +
 * `customer.iban`; Cap. I car list a)–g) → `car.*`; 3.3 → dotted
 * editable lines; 4.1 → `sale.sale_price` + static BNR sentence;
 * dealer-hardcoded HardTech mentions (8.3, 6.3, 11.4, final paragraph)
 * → `dealership.*`; signing date → `contract.signed_date`. Everything else
 * VERBATIM static.
 *
 * COMPLETE deviation log vs the source text — nothing else differs:
 *   - diacritics normalized (sursa e majoritar fără diacritice; ş/ţ
 *     cedilla → ș/ț; ca/că restored per grammatical context); double
 *     spaces and tab indents after clause numbers normalized to one
 *     space; „11. 2." → „11.2."
 *   - typo fixes: „rezervâdu-şi" → „rezervându-și" (4.3); „Vehicului"
 *     → „Vehiculului" (5.1, twice); „respective;" → „respectiv;"
 *     (10.3); Cap. VII subtitle „garantii expres:" → „garanții
 *     exprese:" (matches Cap. VI's correct form)
 *   - unit/format absorption: c) anul fabricației „«2017» (Prima
 *     inmatriculare in circulatie la data de «28/06/2017»)" →
 *     `car.year_with_first_registration` (resolver renders „2017
 *     (prima înmatriculare la 28.06.2017)" — its own wording); g)
 *     „«144.950» «km»" → `car.mileage` (renders „X km"); 4.1
 *     „«17.950» «euro»" → `sale.sale_price` (renders „X €" — literal
 *     „euro" absorbed; the «TVA inclus deductibil» tail became the
 *     `car.vat_regime` chip once the partner confirmed the regime is a
 *     per-car field with two approved variants, 2026-07-25 — a comma was
 *     added before it, the only punctuation deviation in the document)
 *   - dealer-hardcoded mentions chipped beyond the plan's explicit
 *     list, per the locked Task-13 convention (HardTech data →
 *     dealership chips): „Tribunalul Brasov" (Cap. I intro) →
 *     „Tribunalul " + `dealership.county`; „SC HardTech Motors SRL"
 *     (6.3) and „SC HardTech Motors SRL" (11.4) →
 *     `dealership.company_name`
 *   - buyer block: the source's granular lines („Persoana Fizica:",
 *     „CNP:", „Serie si numar C.I.:", „Adresa:", „Telefon:") collapse
 *     into the single adaptive `customer.party_identity` chip (plan
 *     14c); only „Cont IBAN:" stays a separate line → `customer.iban`
 *   - „Nr. ...................../......................." era păstrat ca
 *     puncte literale („dealers fill on issue"). Revenit pe 2026-07-28:
 *     CRM-ul aloca deja numărul la creare — toate cele 336 de documente
 *     din bază au unul — deci punctele cereau de mână o informație pe
 *     care aplicația o știa, iar Anexa 1 o tipărea deja. Devenit
 *     `contract.contract_number` + `contract.created_at`, aceleași
 *     chip-uri pe care anexa le folosea prin varianta lor „parent_".
 *   - presentation: chapter lines („Cap. N.") as level-2 headings
 *     (PDF h2 = 11pt vs the docx's uniform 10pt — house heading scale,
 *     see template-engine.ts); the 3.3 dotted document lines and the
 *     10.3 dash list rendered as bulletList (source uses dash-tab
 *     lines)
 *
 * FORMATTING map (extracted from the .docx 2026-07-02) — the docx is
 * Gilroy-Medium 10pt throughout (title included); Gilroy is a paid
 * font, the house font stays Montserrat 10pt (the partner's own
 * updated oferta draft already switched to Montserrat):
 *   - bold: title + „Nr. …/…" line; the seller company-name chip;
 *     defined terms „Vânzătorul”/„Contractul”/„Contractul
 *     Standard”/„Vehiculul” (the docx bolds word/opening-quote
 *     inconsistently — normalized to word+both-quotes); the signing
 *     date chip (the stray bold „, " before it is docx noise, not
 *     copied); signatory labels + BOTH name rows. „și" between the
 *     parties is NOT bold (the earlier bold was a txt-dump guess).
 *   - chapter subtitles („Prevederi Inițiale:" …) bold + UNDERLINED
 *     (all 11, colon included).
 *   - alignment: prose clauses justified. The docx justifies most and
 *     leaves 4.1/8.1/8.2/e)–g) default — treated as source sloppiness
 *     and normalized per block: ALL numbered clauses + intro/closing
 *     prose justified; label-value lines (Preambul, buyer block, car
 *     list) stay left; bullet lists stay default (TextAlign covers
 *     paragraphs/headings only — visual delta is nil for full-width
 *     lines).
 *   - signature block: space-padded columns → shared `signatoryCols`
 *     borderless table (same proportional-font alignment fix as
 *     oferta, 2026-06-30) with bold names per the docx.
 */

export const cvcCadruTemplate: DefaultTemplate = {
  documentType: 'cvc_cadru',
  body: {
    type: 'doc',
    content: [
      center(p(text('CONTRACT DE VÂNZARE-CUMPĂRARE A UNUI AUTOVEHICUL RULAT', bold))),
      // Numărul e alocat de bază la INSERT (trigger `generate_contract_number`,
      // „CC-<an>-<6 cifre>", sub advisory-lock pe dealership+tip+an) şi era
      // tipărit DOAR în numele fişierului PDF (api/generate-pdf.ts:56). Pe
      // hârtie rămâneau punctele din draftul partenerului, deşi Anexa 1 tipărea
      // numărul CADRULUI de la bun început (`contract.parent_number`) — un
      // pachet generat se autocontrazicea: anexa spunea „Contract:
      // CC-2026-000057", contractul „Nr. ...../.....".
      // A doua poziţie e data EMITERII, nu a semnării: `signed_date` e goală pe
      // 37 din cele 57 de cadre măsurate, iar un cadru se înregistrează când e
      // emis. Cine vrea data semnării schimbă chip-ul aici, nu adaugă un rând.
      center(
        p(
          text('Nr. ', bold),
          chip('contract', 'contract_number', 'Nr. contract', { bold: true }),
          text('/', bold),
          chip('contract', 'created_at', 'Data emiterii', { bold: true })
        )
      ),
      center(p(text('Preambul', bold))),
      p(),
      p(
        text('Societatea Comercială: '),
        chip('dealership', 'company_name', 'Firma', { bold: true })
      ),
      p(
        text('Număr de înregistrare Registrul Comerțului: '),
        chip('dealership', 'reg_commerce', 'Reg. comerț')
      ),
      p(text('Cod unic de înregistrare: '), chip('dealership', 'cui', 'CUI')),
      p(text('Sediu social: '), chip('dealership', 'full_address', 'Adresă completă')),
      p(text('Telefon: '), chip('dealership', 'phone', 'Telefon firma')),
      p(
        text('Cont IBAN: '),
        chip('dealership', 'iban', 'IBAN'),
        text(' deschis la '),
        chip('dealership', 'bank_name', 'Banca'),
        text(', '),
        chip('dealership', 'bank_branch', 'Sucursală')
      ),
      p(
        text('Reprezentată prin '),
        chip('dealership', 'representative_name', 'Reprezentant legal'),
        text(' în calitate de '),
        chip('dealership', 'representative_title', 'Funcție reprezentant'),
        text(', numită în cele ce urmează '),
        text('„Vânzătorul', bold),
        text('”, pe de o parte')
      ),
      p(),
      p(text('și')),
      p(),
      // Varianta BLOC: doar draftul cadru scrie partea pe rânduri etichetate.
      // PVR-ul și formularul național o vor inline, în mijlocul unei fraze.
      p(chip('customer', 'party_identity_block', 'Identificare parte — bloc pe rânduri (PF/PJ)')),
      p(text('Cont IBAN: '), chip('customer', 'iban', 'IBAN client')),
      p(),
      ijp(
        text(
          'În ziua, luna și anul menționate în prezentul înscris, părțile au încheiat următorul Contract de Vânzare-Cumpărare (numit în cele ce urmează '
        ),
        text('„Contractul”', bold),
        text(
          '), ce conține clauze suplimentare, față de Contractul Standard Obligatoriu de Vânzare-Cumpărare cerut de Poliția Română pentru înregistrarea transferului de proprietate a unui autovehicul în evidențele sale, precum și la autoritățile fiscale (numit în cele ce urmează '
        ),
        text('„Contractul Standard”', bold),
        text('):')
      ),
      p(text('Cap. I.', bold)),
      p(text('Prevederi Inițiale:', boldUnderline)),
      p(),
      ijp(
        text(
          'Vânzătorul este o societate comercială română înregistrată la Oficiul Registrului Comerțului de pe lângă Tribunalul '
        ),
        chip('dealership', 'county', 'Județ'),
        text(
          ' având ca obiect principal de activitate comerțul cu autoturisme și autovehicule ușoare (sub 3,5 tone).'
        )
      ),
      ijp(
        text(
          'Vânzătorul declară că este proprietarul exclusiv și necondiționat al autovehiculului descris în cele ce urmează:'
        )
      ),
      p(),
      p(text('a) Marca: '), chip('car', 'make', 'Marca')),
      p(text('b) Model: '), chip('car', 'model', 'Model')),
      p(
        text('c) Anul fabricației: '),
        chip('car', 'year_with_first_registration', 'An (prima înmatriculare)')
      ),
      p(text('d) Culoare: '), chip('car', 'color', 'Culoare')),
      p(text('e) Număr motor: '), chip('car', 'engine_serial', 'Serie motor')),
      p(text('f) Serie Șasiu: '), chip('car', 'vin', 'VIN')),
      p(text('g) Kilometraj Certificat: '), chip('car', 'mileage', 'Rulaj')),
      p(),
      jp(text('(numit în cele ce urmează „'), text('Vehiculul', bold), text('”).')),
      p(),
      p(text('Cap. II.', bold)),
      p(text('Obiectul Contractului:', boldUnderline)),
      p(),
      ijp(
        text(
          'Obiectul contractului constă în transmiterea dreptului de proprietate asupra Vehiculului menționat în Cap. I de la Vânzător la Cumpărător în schimbul prețului stabilit conform cap. IV. Astfel, ambele părți convin că Vânzătorul vinde către Cumpărător, vehiculul specificat la Cap. I și a cărui specificație tehnică este prevăzută în Anexa nr. 1, inclusiv componentele adiacente și accesoriile, în schimbul prețului de vânzare negociat și convenit, iar Cumpărătorul cumpără vehiculul de la Vânzător și se obligă să-i plătească prețul stabilit prin contract, așa cum este prevăzut în cele ce urmează.'
        )
      ),
      p(text('Cap. III.', bold)),
      p(text('Obligațiile Părților:', boldUnderline)),
      p(),
      jp(
        text(
          '3.1. Vânzătorul va preda la sediul său autovehiculul descris mai sus, precum și cheile acestuia, accesoriile (dacă este cazul) și documentele care îl însoțesc.'
        )
      ),
      jp(
        text(
          '3.2 Toate procedurile de înmatriculare a Vehiculului urmează a fi îndeplinite de către Cumpărător, după primirea de la Vânzător a tuturor documentelor Vehiculului, așa cum sunt descrise în art. 3.3. de mai jos.'
        )
      ),
      jp(
        text(
          '3.3. La livrarea autoturismului descris mai sus, Vânzătorul este obligat să remită Cumpărătorului următoarele documente:'
        )
      ),
      // Draftul partenerului lasă trei rânduri punctate de completat de mână.
      // Până pe 2026-07-27 aveam în loc șase rânduri prepopulate IDENTIC pentru
      // orice mașină, iar Anexa 3 (PV predare-primire) șase rânduri punctate
      // goale: contractul promitea șase documente, procesul-verbal nu consemna
      // niciunul. Acum ambele citesc aceeași sursă — `cars.documents`, bifat în
      // fila „Dotări și acte" a mașinii.
      //
      // Un singur paragraf, nu `ul`: chip-ul e un atom inline și nu poate emite
      // `<li>`-uri, iar paragrafele au `white-space: pre-wrap` și în editor și
      // în PDF, deci `\n` rupe rândul în ambele. Liniuțe peste tot, ca să nu se
      // amestece două stiluri de listă în aceeași clauză.
      //
      // Exemplarul de contract și factura rămân text fix: sunt artefacte ale
      // TRANZACȚIEI, nu ale mașinii, deci n-au ce căuta ca bife pe fișa ei.
      p(
        chip('car', 'documents', 'Acte mașină'),
        text('\n– Un exemplar semnat al prezentului contract de vânzare-cumpărare;'),
        text('\n– Factura fiscală;')
      ),
      p(),
      jp(
        text(
          '3.4 Vânzătorul se obligă prin prezentul să remită Cumpărătorului orice alte documente specifice pe care le are în posesie și care ar putea fi solicitate în mod rezonabil de Poliția Română, Registrul Auto Român, sau alte autorități competente în prezent sau în viitor, în funcție de clasificarea Vehiculului și cerințele specifice pentru orice procedură de înregistrare sau identificare obligatorie a Vehiculului.'
        )
      ),
      jp(
        text(
          '3.5. Cumpărătorul, persoana fizică, este obligat să se prezinte personal sau prin împuternicit cu procură autentică specială (notarială) la ridicarea autoturismului de la Vânzător, iar în cazul persoanelor juridice cel care ridică vehiculul trebuie să prezinte împuternicirea (delegație) din partea societății, certificatul constatator nu mai vechi de 30 de zile, hotărârea adunării generale a asociaților/acționarilor cu privire la cumpărarea Vehiculului și ștampila persoanei juridice cumpărătoare.'
        )
      ),
      p(),
      p(text('Cap. IV.', bold)),
      p(text('Prețul, condițiile de plată și alte cheltuieli:', boldUnderline)),
      p(),
      p(
        text('4.1. Prețul total de vânzare al Vehiculului este convenit de Părți la suma de '),
        chip('sale', 'sale_price', 'Preț'),
        // Regimul TVA e câmp, nu text: partenerul a confirmat (2026-07-25) două
        // variante, stabilite PER MAȘINĂ. Virgula e singura abatere de la draft
        // („17.950 euro TVA inclus deductibil", fără virgulă) — a doua variantă
        // nu se citește fără ea.
        text(', '),
        chip('car', 'vat_regime', 'Regim TVA'),
        // „BNR" e marcat la fel ca variabilă: modul de conversie se alege per
        // contract (BNR / BNR +1% / manual), deci fraza redă modul efectiv.
        text('. Cursul valutar folosit pentru emiterea facturii va fi '),
        chip('sale', 'lei_rate_source', 'Sursă curs valutar'),
        text('.')
      ),
      jp(
        text(
          '4.2. Cheltuielile necesare pentru radierea Vehiculului și pentru obținerea oricărui document ce trebuie remis Cumpărătorului după încheierea procedurii de radiere sunt în sarcina Vânzătorului, în timp ce cheltuielile necesare înmatriculării Vehiculului pe numele Cumpărătorului cad în sarcina acestuia din urmă.'
        )
      ),
      jp(
        text(
          '4.3.       În cazul în care, ulterior semnării prezentului contract și până la data stabilită ca dată de livrare a obiectului contractual, intervin modificări legislative în domeniul taxelor și impozitelor de natură să modifice prețul vânzării, părțile sunt de acord ca acesta să fie recalculat de Vânzător în conformitate cu noile reglementări, iar Cumpărătorul se obligă să achite prețul astfel modificat în aceiași termeni conveniți contractual, în caz contrar, Vânzătorul rezervându-și dreptul de a nu livra obiectul contractual la termenul convenit, considerând că prețul acestuia nu a fost achitat integral.'
        )
      ),
      p(),
      p(text('Cap. V.', bold)),
      p(text('Transferul proprietății, predarea Vehiculului și alte prevederi:', boldUnderline)),
      p(),
      jp(
        text(
          '5.1. Cumpărătorul este de acord ca indiferent de data semnării contractului, Vânzătorul rămâne proprietarul Vehiculului până când prețul vânzării este achitat integral, iar transferul proprietății asupra Vehiculului către Cumpărător se produce la momentul plății integrale a prețului în modalitățile prevăzute în Cap.IV al prezentului Contract. Dacă Vehiculul intră în posesia Cumpărătorului înainte de data plății efective și complete a prețului, riscul pieirii sau reducerii valorii Vehiculului va fi în sarcina Cumpărătorului, chiar dacă acesta nu este încă proprietar.'
        )
      ),
      jp(
        text(
          '5.2. Vehiculul și toate cheile acestuia vor fi predate Cumpărătorului la cererea acestuia în orice moment după plata integrală a prețului de cumpărare în conformitate cu Cap. 4 al prezentului Contract, în baza unui Proces Verbal de constatare a stării vehiculului și de Predare-Primire, care constituie Anexă a prezentului Contract.'
        )
      ),
      jp(
        text(
          '5.3. La data livrării, Cumpărătorul este informat de către Vânzător că acesta este obligat să încheie pe cheltuiala sa o poliță de asigurare pentru răspundere civilă auto obligatorie (RCA) a Vehiculului, pe o perioadă de minim 6 luni.'
        )
      ),
      jp(
        text(
          '5.4. Termenul de livrare a obiectului contractual este de circa 1 zile de la data încasării de către Vânzător a prețului integral din prezentul contract. Data fermă a livrării va fi notificată de către Vânzător către Cumpărător prin apel telefonic, e-mail sau orice altă formă de comunicare electronică.'
        )
      ),
      jp(
        text(
          '5.5. Părțile convin asupra locului de livrare ca fiind punctul de lucru al Vânzătorului;'
        )
      ),
      jp(
        text(
          '5.6. Părțile convin ca termenul de livrare a obiectului contractual convenit prin prezentul contract să poată fi decalat fără a se percepe penalități sau daune în situația apariției unor evenimente neimputabile Vânzătorului sau neprevăzute (ex: forța majoră).'
        )
      ),
      p(),
      p(text('Cap. VI.', bold)),
      p(text('Situația juridică a Vehiculului și garanții exprese:', boldUnderline)),
      p(),
      jp(
        text(
          '6.1. Vânzătorul declară prin prezenta că la cunoștința sa Vehiculul este liber de orice sarcină care ar putea limita, în orice fel, posesia, folosința sau dispoziția asupra Vehiculului. De asemenea, declară că Vehiculul nu face obiectul unui contract de leasing valabil, care produce efecte și care nu a încetat încă.'
        )
      ),
      jp(
        text(
          '6.2. Vânzătorul declară Cumpărătorului că după cunoștința sa proveniența autovehiculului este una legală, că nu este deținut sau achiziționat printr-o activitate ilicită, că nu au fost modificate sau schimbate seriile șasiului și motorului, că nu a fost modificat numărul de kilometri afișați la bord, garanțiile date prin prezentul articol fiind aplicabile de la data la care Vânzătorul a devenit proprietar.'
        )
      ),
      jp(
        text('6.3.', italic),
        text(
          '       Vânzătorul l-a informat pe Cumpărător iar acesta înțelege și este de acord că autovehiculul cumpărat este unul deja folosit și în orice moment în viitor piesele sale pot ceda datorită uzurii normale a bunului. Acest fapt nu constituie un viciu ascuns ci reprezintă uzura mașinii și a pieselor sale în condiții de folosință normală, pentru care vânzătorul nu poate fi ținut răspunzător. Cumpărătorul înțelege că '
        ),
        chip('dealership', 'company_name', 'Firma'),
        text(', nu poate fi ținut responsabil pentru uzarea, ulterioară transferului'),
        text(' dreptului de proprietate', italic),
        text(
          ' a automobilului. Riscul deteriorării automobilului precum și riscul pierderilor accidentale sau înrăutățirea condițiilor tehnice ale automobilului sau ale pieselor se transferă asupra Cumpărătorului o dată cu transferul dreptului de proprietate asupra autovehiculului. Informând Cumpărătorul despre faptul că autoturismul pe care îl vinde este unul uzat, Vânzătorul recomandă acestuia insistent efectuarea unui control tehnic, a reparațiilor părților esențiale cum ar fi, dar nelimitându-se, la motor, ambreiaj, frâne, radiator, sistem de direcție etc. precum și schimbarea tuturor consumabilelor (fluide, ulei, lichid de frână, părți detașabile, etc). Semnând prezentul contract Cumpărătorul înțelege și declară că a fost informat în mod explicit asupra condițiilor tehnice prezente sau posibil a se întâlni în viitor, că a fost de acord cu acestea și realizează că automobilul pe care îl cumpără poate avea în viitor defecte, datorate în special folosirii necorespunzătoare sau neefectuării la timp a reviziilor tehnice. Totodată vânzătorul recomandă explicit cumpărătorului să folosească autovehiculul numai în concordanță cu instrucțiunile producătorului și cu recomandările sale.'
        )
      ),
      p(),
      p(text('Cap. VII.', bold)),
      p(text('Starea actuală a Vehiculului transferat și garanții exprese:', boldUnderline)),
      p(),
      jp(
        text(
          '7.1. Cumpărătorul declară că, Vehiculul și componentele sale au fost atent analizate de către el înainte de preluarea acestuia de la Vânzător. Cumpărătorul confirmă că a efectuat un test-drive pentru a cunoaște starea tehnică și funcționarea Vehiculului. Cumpărătorul cumpără Vehiculul în starea pe care a constatat-o după verificare, fie personal, fie prin intermediul unui reprezentant, realizând faptul că Vehiculul este un vehicul folosit, și având cunoștință de vechimea și numărul de kilometrii parcurși deja de Vehicul.'
        )
      ),
      jp(
        text(
          '7.2. Prin luarea în posesie a Vehiculului, Cumpărătorul preia toate riscurile de distrugere sau avariere accidentală, sau încetare a funcționării Vehiculului. Prin semnarea prezentului Contract, Cumpărătorul confirmă că a luat cunoștință de starea Vehiculului în raport cu test-drive-ul, stare confirmată în Procesul–verbal de constatare a stării vehiculului și de Predare-Primire și că a fost informat asupra condițiilor și modalităților de întreținere a Vehiculului și că a cumpărat Vehiculul pe deplin conștient de starea sa.'
        )
      ),
      p(),
      p(text('Cap. VIII.', bold)),
      p(text('Răspunderea Vânzătorului pentru defectele Vehiculului:', boldUnderline)),
      p(),
      p(
        text(
          '8.1. Vânzătorul este responsabil de defectele Vehiculului în limita dispozițiilor certificatului de conformitate.'
        )
      ),
      p(
        text('8.2. '),
        text(
          'În cazul în care Vehiculul este încă în perioada de garanție oferită de producător, iar Vehiculul suferă o defecțiune, avarie sau distrugere ce face obiectul acestei garanții, reparațiile se vor efectua de către un reparator autorizat al mărcii.',
          italic
        )
      ),
      jp(
        text(
          '8.3. Orice reclamație a Cumpărătorului privind defectele Vehiculului intervenite în perioada de garanție vor fi adresate la punctul de lucru al Vânzătorului situat în '
        ),
        chip('dealership', 'full_address', 'Adresă completă'),
        text(
          ', către reprezentantul companiei care va analiza și va lua măsurile care se impun cu privire la fiecare reclamație în legătură cu defectele Vehiculului.'
        )
      ),
      p(),
      p(text('Cap. IX.', bold)),
      p(text('Consecințele nerespectării obligațiilor:', boldUnderline)),
      p(),
      jp(
        text('9.1'),
        text('.\t', bold),
        text(
          'În cazul în care Vânzătorul nu își va respecta obligațiile asumate prin contract, obligațiile asumate de Cumpărător fiind îndeplinite, contractul se va considera rezolvit de plin drept fără punere în întârziere, fără intervenția instanței judecătorești și fără vreo altă formalitate.'
        )
      ),
      jp(
        text(
          '9.2. În cazul în care Cumpărătorul nu își va respecta obligațiile asumate prin contract obligațiile asumate de Vânzător fiind îndeplinite, contractul va fi considerat rezolvit de plin drept, fără punere în întârziere, fără intervenția instanței judecătorești și fără nici o altă formalitate, iar Cumpărătorul va fi obligat la plata unei sume reprezentând 5% din prețul Vehiculului, cu titlu de daune interese pentru neexecutarea obligațiilor, precum și cheltuielile efectuate de Vânzător în vederea încheierii prezentului contract de vânzare cumpărare.'
        )
      ),
      jp(
        text(
          '9.3. Din ziua în care a operat rezoluțiunea contractului, Părțile vor fi repuse în situația anterioară încheierii acestui contract, Vânzătorul având dreptul să vândă Vehiculul împreună cu Accesoriile acestuia, oricărei alte persoane fără să aibă nici un fel de obligații față de Cumpărător.'
        )
      ),
      jp(
        text(
          '9.4. Pentru neîndeplinirea sau îndeplinirea cu întârziere a obligațiilor de plată a prețului convenit și/ sau la termenele convenite, Cumpărătorul se obligă să achite Vânzătorului penalități de întârziere în cuantum de 0,1%/zi întârziere, calculate asupra sumei scadente și neachitate, fără ca totalul penalităților să poată depăși suma asupra căreia au fost calculate.'
        )
      ),
      p(),
      p(text('Cap. X', bold)),
      p(text('Forța Majoră:', boldUnderline)),
      p(),
      jp(
        text(
          '10.1. Nici una dintre Părți nu răspunde, în cazul oricărei întârzieri sau neexecutări a obligațiilor ce-i revin potrivit contractului, dacă o astfel de întârziere sau neexecutare se datorează vreunui caz de forță majoră.'
        )
      ),
      jp(
        text(
          '10.2. Părțile convin și declară că, pentru scopul contractului, prin caz de forță majoră se înțelege orice eveniment exterior, extraordinar, invincibil și imprevizibil, care trebuie să fie certificat de autoritățile sau instituțiile competente, petrecut după semnarea contractului, care împiedică Partea sau Părțile să-și îndeplinească obligațiile contractuale și care exonerează de orice răspundere Partea care invocă forța majoră, sub condiția ca aceasta să fie complet lipsită de culpă.'
        )
      ),
      jp(
        text(
          '10.3. Pentru ca forța majoră să exonereze de răspundere, Partea care o invocă are obligația:'
        )
      ),
      jp(
        text(
          '-\tSă aducă la cunoștința celeilalte Părți, în scris, apariția cazului de forță majoră în termen de 1 zile de la intervenirea acestuia;'
        )
      ),
      jp(
        text(
          '-\tÎn termen de 5 zile de la ivirea cazului de forță majoră să solicite autorității sau instituției competente un certificat oficial de constatare a cazului de forță majoră respectiv;'
        )
      ),
      jp(
        text(
          '-\tSă comunice în scris celeilalte Părți, în termen de 5 zile de la data primirii certificatului oficial constatator din partea autorității sau instituției competente, o copie a acestui certificat;'
        )
      ),
      jp(
        text(
          '-\tSă comunice celeilalte Părți încetarea cazului de forță majoră în termen de 5 zile de la încetarea acestuia;'
        )
      ),
      jp(
        text(
          '10.4. Pe perioada cât durează cazul de forță majoră, derularea contractului este suspendată, aceasta prelungindu-se cu durata existenței cazului de forță majoră.'
        )
      ),
      p(),
      p(text('Cap. XI', bold)),
      p(text('Dispoziții Finale:', boldUnderline)),
      jp(
        text(
          '11.1. Cumpărătorul declară că își asumă obligația să cumpere de la Vânzător dreptul de proprietate asupra Vehiculului așa cum a fost descris în Cap.I, că va achita prețul vânzării așa cum s-a menționat în Cap. IV și că este întru totul de acord cu prevederile clauzelor contractului.'
        )
      ),
      jp(
        text(
          '11.2. Vânzătorul declară că își asumă obligația să predea cumpărătorului dreptul de proprietate asupra Vehiculului în starea ce a fost constatată în Procesul verbal de constatare și că este întru-totul de acord cu prevederile clauzelor contractului.'
        )
      ),
      jp(text('11.3. Următoarele anexe fac parte integrantă din prezentul Contract:')),
      jp(text('Anexa 1 – Specificație ofertă autoturism;')),
      jp(text('Anexa 2 – Acord GDPR;')),
      jp(text('Anexa 3 – Proces verbal de predare primire autoturism;')),
      jp(
        text(
          '11.4. Prin semnarea prezentului Contract de vânzare-cumpărare, Cumpărătorul își dă acordul ca datele sale personale să fie prelucrate și utilizate de Vânzător numai în limita prevederilor Legii nr. 677/2001 privind protecția datelor personale. '
        ),
        chip('dealership', 'company_name', 'Firma'),
        text(
          ' este înregistrată în registrul de evidență a prelucrării datelor cu caracter personal.'
        )
      ),
      jp(
        text(
          '11.5. Legea aplicabilă contractului este legea română. Litigiile apărute în legătură cu încheierea, interpretarea, executarea, anularea, rezoluțiunea prezentului contract vor fi deduse spre soluționare instanțelor judecătorești material competente de la sediul vânzătoarei.'
        )
      ),
      jp(
        text(
          '11.6. Orice modificări sau acte adiționale la prezentul Contract vor fi făcute numai în formă scrisă, semnate de reprezentanții ambelor părți contractante, sub sancțiunea nevalidității'
        )
      ),
      jp(
        text(
          '11.7. Garanția aferentă produsului se acordă în condițiile și în conformitate cu prevederile legislației în vigoare, fiind excluse orice alte despăgubiri, pretenții, daune, de orice altă natură.'
        )
      ),
      p(),
      jp(
        text('Prezentul Contract a fost semnat azi'),
        text(', ', bold),
        chip('contract', 'signed_date', 'Data semnării', { bold: true }),
        text(' ', bold),
        text('la sediul Vânzătorului situat în '),
        chip('dealership', 'full_address', 'Adresă completă'),
        text(
          ' în două (2) exemplare originale în limba română, câte un exemplar pentru fiecare parte contractantă.'
        )
      ),
      p(),
      signatoryCols({ boldNames: true }),
    ],
  },
};
