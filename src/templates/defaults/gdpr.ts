import { bold, center, chip, h, li, p, text, ul } from './builders';
import type { DefaultTemplate } from './types';

/**
 * Anexa 2 — Acord prelucrare date cu caracter personal (GDPR).
 *
 * Source: docs/superpowers/specs/source-documents/
 *   Draft_-_Anexa_2_-_Acord_Prelucrare_Date_-_GDPR.txt
 *
 * Chip mapping per plan Task 14d: header → `contract.parent_number`;
 * operator block → `dealership.*` (company_name, city, reg_commerce,
 * cui, full_address, phone, email, website); footer Data →
 * `contract.today`, CLIENT → `customer.full_name`. All legal sections
 * VERBATIM static; the 4 marketing checkboxes are literal „□ "
 * paragraphs (static — hand-ticked at signing, NO chips for the boxes).
 *
 * COMPLETE deviation log vs the source text — nothing else differs:
 *   - diacritics normalized where the source lacks them („Brasov" data
 *     is chipped anyway; „Inregistrări CCTV" → „Înregistrări CCTV")
 *   - dealer-hardcoded HardTech mentions chipped beyond the plan's
 *     explicit operator-block list, per the locked Task-13 convention:
 *     „evenimente organizate de HardTech Motors SRL" (checkbox 3 —
 *     only the company NAME is a chip, the box itself stays static)
 *     and „HARDTECH MOTORS SRL aplică măsuri tehnice…" (SECURITATEA
 *     DATELOR) and the footer „HARDTECH MOTORS SRL" block →
 *     `dealership.company_name`
 *   - footer „Data: ___ / ___ / ______" blanks → `contract.today`
 *     chip and „Nume și Prenume: _______" blank → `customer.full_name`
 *     chip (plan 14d); the two „Semnătură: ____" lines and
 *     „Reprezentant autorizat: ____" stay literal underscores (filled
 *     by hand / e-sign anchors below)
 *   - presentation: ALL-CAPS section lines as level-2 headings; the
 *     ANEXA line as bold paragraph above the level-1 title (docx
 *     hierarchy lost in the txt dump); enumeration lines as
 *     bulletList; CLIENT label bolded
 */
export const gdprTemplate: DefaultTemplate = {
  documentType: 'gdpr',
  body: {
    type: 'doc',
    content: [
      p(
        text('ANEXA NR. 2 la Contractul de Vânzare – Cumpărare ', bold),
        chip('contract', 'parent_number', 'Nr. contract părinte')
      ),
      center(
        h(
          1,
          text(
            'NOTĂ DE INFORMARE PRIVIND PRELUCRAREA DATELOR CU CARACTER PERSONAL ȘI EXPRIMAREA CONSIMȚĂMÂNTULUI'
          )
        )
      ),
      p(text('în conformitate cu Regulamentul (UE) 2016/679 (GDPR)')),
      h(2, text('OPERATORUL DE DATE')),
      p(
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
      p(text('Date de contact:')),
      p(text('Companie: '), chip('dealership', 'company_name', 'Firma'), text(';')),
      p(text('Adresă: '), chip('dealership', 'full_address', 'Adresă completă'), text(';')),
      p(text('Telefon: '), chip('dealership', 'phone', 'Telefon firma')),
      p(text('E-mail: '), chip('dealership', 'email', 'Email firma')),
      p(text('Website: '), chip('dealership', 'website', 'Website')),
      h(2, text('CATEGORIILE DE DATE PRELUCRATE')),
      p(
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
      h(2, text('SCOPURILE PRELUCRĂRII')),
      p(text('Datele sunt prelucrate în următoarele scopuri:')),
      ul(
        li(text('identificarea și verificarea identității clientului;')),
        li(text('negocierea, încheierea și executarea contractului de vânzare-cumpărare;')),
        li(text('emiterea facturilor, documentelor fiscale și contabile;')),
        li(
          text(
            'efectuarea formalităților privind înmatricularea, radierea sau transferul dreptului de proprietate;'
          )
        ),
        li(
          text(
            'întocmirea documentelor necesare finanțării prin leasing, credit sau alte produse financiare;'
          )
        ),
        li(text('întocmirea documentației necesare emiterii polițelor de asigurare;')),
        li(
          text(
            'îndeplinirea obligațiilor legale impuse de legislația fiscală, contabilă, comercială și de protecție a consumatorilor;'
          )
        ),
        li(text('gestionarea solicitărilor, reclamațiilor și cererilor formulate de clienți;')),
        li(
          text(
            'protejarea intereselor legitime ale societății, inclusiv prevenirea fraudelor și apărarea drepturilor în instanță;'
          )
        ),
        li(text('îmbunătățirea serviciilor și evaluarea satisfacției clienților;')),
        li(
          text(
            'transmiterea ofertelor comerciale și a comunicărilor de marketing, exclusiv în baza consimțământului exprimat.'
          )
        )
      ),
      h(2, text('TEMEIURILE JURIDICE ALE PRELUCRĂRII')),
      p(text('Prelucrarea datelor se realizează în baza:')),
      ul(
        li(text('art. 6 alin. (1) lit. b) GDPR – Executarea contractului;')),
        li(text('art. 6 alin. (1) lit. c) GDPR – Obligație legală;')),
        li(text('art. 6 alin. (1) lit. f) GDPR – Interes legitim;')),
        li(text('art. 6 alin. (1) lit. a) GDPR – Consimțământ;'))
      ),
      h(2, text('DESTINATARII DATELOR')),
      p(text('Datele pot fi comunicate, atunci când este necesar:')),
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
      p(
        text(
          'Operatorul nu comercializează și nu transferă datele personale către terți în scopuri proprii ale acestora.'
        )
      ),
      h(2, text('TRANSFERURI INTERNAȚIONALE')),
      p(
        text(
          'În situația în care anumite servicii informatice sunt furnizate prin platforme localizate în afara Spațiului Economic European, transferul datelor se va realiza exclusiv cu respectarea garanțiilor prevăzute de GDPR.'
        )
      ),
      h(2, text('PERIOADA DE STOCARE')),
      p(
        text(
          'Datele vor fi păstrate pe durata executării raportului contractual și ulterior pentru perioada impusă de legislația aplicabilă.'
        )
      ),
      p(
        text(
          'Documentele financiar-contabile și contractuale vor fi păstrate conform termenelor legale în vigoare.'
        )
      ),
      p(
        text(
          'După expirarea termenelor legale, datele vor fi șterse, anonimizate sau arhivate conform procedurilor interne.'
        )
      ),
      h(2, text('DREPTURILE PERSOANEI VIZATE')),
      p(text('Persoana vizată beneficiază de următoarele drepturi:')),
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
      h(2, text('SECURITATEA DATELOR')),
      p(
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
      p(text('Accesul la date este limitat exclusiv persoanelor autorizate.')),
      h(2, text('COMUNICĂRI COMERCIALE ȘI MARKETING')),
      p(text('Prin bifarea opțiunii de mai jos îmi exprim acordul expres pentru:')),
      p(text('□ Transmiterea de oferte comerciale;')),
      p(text('□ Transmiterea de informații privind promoții și campanii;')),
      p(
        text('□ Transmiterea de invitații la evenimente organizate de '),
        chip('dealership', 'company_name', 'Firma'),
        text(';')
      ),
      p(text('□ Transmiterea de chestionare privind satisfacția clienților.')),
      p(
        text(
          'Sunt informat(ă) că îmi pot retrage consimțământul în orice moment fără costuri și fără a afecta legalitatea prelucrărilor efectuate anterior retragerii.'
        )
      ),
      h(2, text('DECLARAȚIA PERSOANEI VIZATE')),
      p(text('Subsemnatul(a), declar că:')),
      ul(
        li(text('am primit și am citit prezenta Notă de Informare;')),
        li(text('am înțeles scopurile și condițiile prelucrării datelor mele personale;')),
        li(text('am fost informat(ă) cu privire la drepturile mele;')),
        li(text('am avut posibilitatea de a adresa întrebări și de a solicita clarificări.'))
      ),
      p(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
      p(text('CLIENT', bold)),
      p(text('Nume și Prenume: '), chip('customer', 'full_name', 'Nume client')),
      p(text('Semnătură: ____________________________')),
      { type: 'signatureAnchor', attrs: { signer: 'customer' } },
      p(chip('dealership', 'company_name', 'Firma')),
      p(text('Reprezentant autorizat: __________________')),
      p(text('Semnătură: ____________________________')),
      { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
    ],
  },
};
