import { center, chip, jp, LINK_ALBASTRU, li, liJ, ol, p, text, ul } from './builders';
import type { DefaultTemplate } from './types';

/**
 * Anexa 2 — Acord prelucrare date cu caracter personal (GDPR).
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_Anexa_2_-_Acord_Prelucrare_Date_-_GDPR.txt
 * Sursa formatării (pasul de tipografie 2026-07-18, remăsurat 2026-07-29):
 *   chiar draftul .docx al partenerului — OOXML rulă cu rulă (w:b / w:jc /
 *   w:rStyle) din word/document.xml, cu stilurile REZOLVATE din
 *   word/styles.xml. Draftul justifică fiecare clauză (`jc=both`), îngroașă
 *   DOAR valorile din blocul de contact (companie, adresă, telefon, e-mail)
 *   și nu evidențiază nimic cu galben (zero `w:highlight`, `campuri: 0` în
 *   poza canonică). Textul e 10pt peste tot — fiecare rulă poartă `sz=20`
 *   direct, deci niciun titlu nu e mai mare decât restul.
 *   Corecție 2026-07-29: valoarea Website NU e simplă — poartă stilul de
 *   caracter „Hyperlink" (`w:color 0000FF` + `w:u single`). Vezi deviațiile.
 *
 * Chip mapping per plan Task 14d: header → `contract.parent_number`;
 * operator block → `dealership.*` (company_name, city, reg_commerce,
 * cui, full_address, phone, email, website); footer Data →
 * `contract.signed_date`, CLIENT → `customer.signatory_name` (PF/PJ
 * signatory resolver, 2026-07-04). All legal sections VERBATIM static;
 * the 4 marketing checkboxes are literal „□ " paragraphs (static —
 * hand-ticked at signing, NO chips for the boxes).
 *
 * COMPLETE deviation log vs the source — nothing else differs:
 *   - diacritics normalized where the source lacks them („Brasov" data
 *     is chipped anyway; „Inregistrări CCTV" → „Înregistrări CCTV")
 *   - dealer-hardcoded HardTech mentions chipped beyond the plan's
 *     explicit operator-block list, per the locked Task-13 convention:
 *     „evenimente organizate de HardTech Motors SRL" (checkbox 3 —
 *     only the company NAME is a chip, the box itself stays static)
 *     and „HARDTECH MOTORS SRL aplică măsuri tehnice…" (SECURITATEA
 *     DATELOR) and the footer „HARDTECH MOTORS SRL" block →
 *     `dealership.company_name`
 *   - footer „Data: ___ / ___ / ______" blanks → `contract.signed_date`
 *     chip and „Nume și Prenume: _______" blank →
 *     `customer.signatory_name` chip (GDPR-01 stale-comment fix — the
 *     CODE always used these two chips; the old comment claimed
 *     `contract.today` / `customer.full_name`); the two
 *     „Semnătură: ____" lines and „Reprezentant autorizat: ____" stay
 *     literal underscores (filled by hand / e-sign anchors below)
 *   - prezentare (pasul 1:1, decizie utilizator 2026-07-29): draftul nu
 *     îngroașă NIMIC în afara valorilor din blocul de contact, deci nici
 *     „ANEXA NR. 2", nici eticheta „CLIENT" nu mai sunt îngroșate
 *     (deviațiile GDPR-04 „readable-bold keep" sunt răsturnate). Titlul
 *     mare e un paragraf centrat obișnuit, nu `h(1)`: pe hârtie `h1` iese
 *     12pt îngroșat, iar draftul îl scrie la 10pt simplu. Cele 7 rânduri
 *     goale ale draftului sunt `p()` explicite, la locul lor.
 *   - tipografie (pasul 2026-07-18): fiecare clauză de proză și fiecare
 *     rând introductiv de listă → `jp()` (draftul are `jc=both`), la fel
 *     cele 4 rânduri cu bifă (al treilea se rupe pe două rânduri la nume
 *     lungi de firmă); rândurile etichetă-valoare din contact și blocul
 *     de semnături rămân `p()` — justificarea nu se vede pe un rând care
 *     nu se rupe; VALORILE din contact → chip-uri cu `bold: true`, exact
 *     ca în draft.
 *   - DEVIAȚII RĂMASE, care cer cărămizi noi în `builders.ts` (nu sunt
 *     alegeri, sunt limite ale uneltelor de azi): cele 11 titluri de
 *     capitol sunt liste NUMEROTATE 1.–11. în draft, nu `h(2)`; lista
 *     scopurilor e cu litere a)–k), nu cu buline; toate rândurile de
 *     listă sunt justificate în draft, ale noastre nu; „Companie" și
 *     „Adresă" sunt UN paragraf cu rând nou, nu două paragrafe.
 *   - ÎNCHIS 2026-07-30: valoarea Website e acum albastră (#0000FF) și
 *     subliniată, ca stilul „Hyperlink" din draft — vezi `LINK_ALBASTRU`.
 */
export const gdprTemplate: DefaultTemplate = {
  documentType: 'gdpr',
  body: {
    type: 'doc',
    content: [
      jp(
        text('ANEXA NR. 2 la Contractul de Vânzare – Cumpărare '),
        chip('contract', 'parent_number', 'Nr. contract părinte')
      ),
      center(
        p(
          text(
            'NOTĂ DE INFORMARE PRIVIND PRELUCRAREA DATELOR CU CARACTER PERSONAL ȘI EXPRIMAREA CONSIMȚĂMÂNTULUI'
          )
        )
      ),
      jp(text('în conformitate cu Regulamentul (UE) 2016/679 (GDPR)')),
      ol(1, undefined, li(text('OPERATORUL DE DATE'))),
      jp(
        chip('dealership', 'company_name', 'Firma'),
        text(', persoană juridică română, cu sediul social în '),
        chip('dealership', 'city', 'Oraș'),
        text(', înregistrată la Oficiul Registrului Comerțului sub nr. '),
        chip('dealership', 'reg_commerce', 'Reg. comerț'),
        text(', având CUI '),
        chip('dealership', 'cui', 'CUI'),
        text(
          ', denumită în continuare „Operatorul”, prelucrează datele cu caracter personal în conformitate cu prevederile Regulamentului (UE) 2016/679 („GDPR”), ale Legii nr. 190/2018 și ale legislației aplicabile.'
        )
      ),
      jp(text('Date de contact:')),
      p(text('Companie: '), chip('dealership', 'company_name', 'Firma', { bold: true }), text(';')),
      p(
        text('Adresă: '),
        chip('dealership', 'full_address', 'Adresă completă', { bold: true }),
        text(';')
      ),
      p(text('Telefon: '), chip('dealership', 'phone', 'Telefon firma', { bold: true })),
      p(text('E-mail: '), chip('dealership', 'email', 'Email firma', { bold: true })),
      // Adresa e albastră și subliniată în draft — nu scris pe rulă, ci prin
      // stilul de caracter `Hyperlink` (`color=0000FF`, `u=single`). Vezi
      // `LINK_ALBASTRU`. Eticheta „Website: " rămâne neagră, ca în draft.
      p(text('Website: '), chip('dealership', 'website', 'Website', { semne: LINK_ALBASTRU })),
      p(),
      ol(2, undefined, li(text('CATEGORIILE DE DATE PRELUCRATE'))),
      jp(
        text(
          'În cadrul relației comerciale, Operatorul poate colecta și prelucra următoarele categorii de date:'
        )
      ),
      ul(
        li(text('Nume și Prenume;')),
        li(text('CNP sau alt identificator legal;')),
        li(text('Seria și Numărul actului de identitate;')),
        li(text('Domiciliul și/sau reședința;')),
        li(text('Cetățenia;')),
        li(text('Data și locul nașterii;')),
        li(text('Date de contact (telefon, e-mail);')),
        li(text('Semnătura olografă și/sau electronică;')),
        li(text('Date bancare necesare efectuării plăților;')),
        li(text('Informații privind finanțarea achiziției;')),
        li(text('Informații privind polițele de asigurare;')),
        li(text('Informații privind vehiculul tranzacționat;')),
        li(text('Corespondența purtată cu societatea;')),
        li(
          text('Înregistrări CCTV realizate în sediile sau spațiile Operatorului, dacă este cazul.')
        )
      ),
      p(),
      ol(3, undefined, li(text('SCOPURILE PRELUCRĂRII'))),
      jp(text('Datele sunt prelucrate în următoarele scopuri:')),
      ol(
        1,
        'a',
        liJ(text('identificarea și verificarea identității clientului;')),
        liJ(text('negocierea, încheierea și executarea contractului de vânzare-cumpărare;')),
        liJ(text('emiterea facturilor, documentelor fiscale și contabile;')),
        liJ(
          text(
            'efectuarea formalităților privind înmatricularea, radierea sau transferul dreptului de proprietate;'
          )
        ),
        liJ(
          text(
            'întocmirea documentelor necesare finanțării prin leasing, credit sau alte produse financiare;'
          )
        ),
        liJ(text('întocmirea documentației necesare emiterii polițelor de asigurare;')),
        liJ(
          text(
            'îndeplinirea obligațiilor legale impuse de legislația fiscală, contabilă, comercială și de protecție a consumatorilor;'
          )
        ),
        liJ(text('gestionarea solicitărilor, reclamațiilor și cererilor formulate de clienți;')),
        liJ(
          text(
            'protejarea intereselor legitime ale societății, inclusiv prevenirea fraudelor și apărarea drepturilor în instanță;'
          )
        ),
        liJ(text('îmbunătățirea serviciilor și evaluarea satisfacției clienților;')),
        liJ(
          text(
            'transmiterea ofertelor comerciale și a comunicărilor de marketing, exclusiv în baza consimțământului exprimat.'
          )
        )
      ),
      p(),
      ol(4, undefined, li(text('TEMEIURILE JURIDICE ALE PRELUCRĂRII'))),
      jp(text('Prelucrarea datelor se realizează în baza:')),
      ul(
        li(text('art. 6 alin. (1) lit. b) GDPR – Executarea contractului;')),
        li(text('art. 6 alin. (1) lit. c) GDPR – Obligație legală;')),
        li(text('art. 6 alin. (1) lit. f) GDPR – Interes legitim;')),
        li(text('art. 6 alin. (1) lit. a) GDPR – Consimțământ;'))
      ),
      p(),
      ol(5, undefined, li(text('DESTINATARII DATELOR'))),
      jp(text('Datele pot fi comunicate, atunci când este necesar:')),
      ul(
        li(text('ANAF și alte autorități fiscale;')),
        li(text('Autorități de înmatriculare și evidență a vehiculelor;')),
        li(text('Instituții bancare;')),
        li(text('Societăți de leasing;')),
        li(text('Societăți de asigurare și brokeri de asigurare;')),
        li(text('Notari publici;')),
        li(text('Avocați și consultanți;')),
        li(text('Furnizori IT și servicii de arhivare;')),
        li(text('Organe judiciare și autorități competente.'))
      ),
      jp(
        text(
          'Operatorul nu comercializează și nu transferă datele personale către terți în scopuri proprii ale acestora.'
        )
      ),
      ol(6, undefined, li(text('TRANSFERURI INTERNAȚIONALE'))),
      jp(
        text(
          'În situația în care anumite servicii informatice sunt furnizate prin platforme localizate în afara Spațiului Economic European, transferul datelor se va realiza exclusiv cu respectarea garanțiilor prevăzute de GDPR.'
        )
      ),
      ol(7, undefined, li(text('PERIOADA DE STOCARE'))),
      jp(
        text(
          'Datele vor fi păstrate pe durata executării raportului contractual și ulterior pentru perioada impusă de legislația aplicabilă.'
        )
      ),
      jp(
        text(
          'Documentele financiar-contabile și contractuale vor fi păstrate conform termenelor legale în vigoare.'
        )
      ),
      jp(
        text(
          'După expirarea termenelor legale, datele vor fi șterse, anonimizate sau arhivate conform procedurilor interne.'
        )
      ),
      p(),
      ol(8, undefined, li(text('DREPTURILE PERSOANEI VIZATE'))),
      jp(text('Persoana vizată beneficiază de următoarele drepturi:')),
      ul(
        li(text('Dreptul de acces;')),
        li(text('Dreptul la rectificare;')),
        li(text('Dreptul la ștergere;')),
        li(text('Dreptul la restricționarea prelucrării;')),
        li(text('Dreptul la portabilitatea datelor;')),
        li(text('Dreptul la opoziție;')),
        li(text('Dreptul de retragere a consimțământului;')),
        li(text('Dreptul de a nu face obiectul unei decizii exclusiv automate;')),
        li(text('Dreptul de a formula plângere către ANSPDCP.'))
      ),
      p(),
      ol(9, undefined, li(text('SECURITATEA DATELOR'))),
      jp(
        chip('dealership', 'company_name', 'Firma'),
        text(
          ' aplică măsuri tehnice și organizatorice adecvate pentru protejarea datelor împotriva:'
        )
      ),
      ul(
        li(text('Accesului neautorizat;')),
        li(text('Distrugerii accidentale;')),
        li(text('Pierderii;')),
        li(text('Modificării;')),
        li(text('Divulgării neautorizate.'))
      ),
      jp(text('Accesul la date este limitat exclusiv persoanelor autorizate.')),
      ol(10, undefined, li(text('COMUNICĂRI COMERCIALE ȘI MARKETING'))),
      jp(text('Prin bifarea opțiunii de mai jos îmi exprim acordul expres pentru:')),
      jp(text('□ Transmiterea de oferte comerciale;')),
      jp(text('□ Transmiterea de informații privind promoții și campanii;')),
      jp(
        text('□ Transmiterea de invitații la evenimente organizate de '),
        chip('dealership', 'company_name', 'Firma'),
        text(';')
      ),
      jp(text('□ Transmiterea de chestionare privind satisfacția clienților.')),
      p(),
      jp(
        text(
          'Sunt informat(ă) că îmi pot retrage consimțământul în orice moment fără costuri și fără a afecta legalitatea prelucrărilor efectuate anterior retragerii.'
        )
      ),
      ol(11, undefined, li(text('DECLARAȚIA PERSOANEI VIZATE'))),
      jp(text('Subsemnatul(a), declar că:')),
      ul(
        li(text('am primit și am citit prezenta Notă de Informare;')),
        li(text('am înțeles scopurile și condițiile prelucrării datelor mele personale;')),
        li(text('am fost informat(ă) cu privire la drepturile mele;')),
        li(text('am avut posibilitatea de a adresa întrebări și de a solicita clarificări.'))
      ),
      p(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
      p(text('CLIENT')),
      p(text('Nume și Prenume: '), chip('customer', 'signatory_name', 'Semnatar')),
      p(text('Semnătură: ____________________________')),
      p(chip('dealership', 'company_name', 'Firma')),
      p(text('Reprezentant autorizat: __________________')),
      p(text('Semnătură: ____________________________')),
    ],
  },
};
