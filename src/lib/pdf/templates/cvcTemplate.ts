import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { PAGE_MARGINS, PDF_STYLES } from '../pdfConfig';
import type { PdfCarData, PdfContractData, PdfCustomerData, PdfDealershipData } from '../types';
import {
  formatAddress,
  formatCurrency,
  formatRomanianDateShort,
  or,
  translatePaymentMethod,
} from '../utils/formatters';

function buildTitle(contract: PdfContractData): Content[] {
  return [
    {
      text: 'CONTRACT DE VÂNZARE-CUMPĂRARE A UNUI AUTOVEHICUL RULAT',
      style: 'contractTitle',
    },
    {
      text: `Nr. ${contract.contract_number}/${formatRomanianDateShort(contract.signed_date)}`,
      style: 'contractSubtitle',
    },
  ];
}

function buildPreamble(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  agentName: string
): Content[] {
  const dealershipAddress = [
    dealership.city,
    dealership.address ? `${dealership.address}` : null,
    dealership.postal_code ? `cod postal: ${dealership.postal_code}` : null,
    dealership.county ? `Jud. ${dealership.county}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const sellerParagraph: Content = {
    text: [
      { text: 'Preambul\n\n', bold: true, fontSize: 11 },
      { text: 'Societatea Comercială: ', bold: true },
      `${dealership.company_name}\n`,
      `Număr de înregistrare Registrul Comerțului: ${or(dealership.reg_commerce)}\n`,
      `Cod unic de înregistrare: ${or(dealership.cui)}\n`,
      `Sediu social: ${dealershipAddress}\n`,
      `Telefon: ${or(dealership.phone)}\n`,
      `Cont IBAN: ${or(dealership.iban)} deschis la ${or(dealership.bank_name)}${dealership.bank_branch ? `, Sucursala ${dealership.bank_branch}` : ''}\n`,
      `Reprezentată prin ${agentName} în calitate de Administrator, numită în cele ce urmează `,
      { text: '„Vânzătorul"', bold: true },
      ', pe de o parte\n\n și\n\n',
    ],
    style: 'body',
    margin: [0, 0, 0, 4] as [number, number, number, number],
  };

  let buyerParagraph: Content;

  if (customer.customer_type === 'business') {
    const repName = [customer.representative_first_name, customer.representative_last_name]
      .filter(Boolean)
      .join(' ');
    buyerParagraph = {
      text: [
        { text: 'Persoană Juridică: ', bold: true },
        `${or(customer.company_name)}\n`,
        `Număr de înregistrare Registrul Comerțului: ${or(customer.reg_commerce)}\n`,
        `CUI: ${or(customer.cui)}\n`,
        `Adresa: ${formatAddress(customer)}\n`,
        `Telefon: ${or(customer.phone)}\n`,
        customer.iban ? `Cont IBAN: ${customer.iban}\n` : '',
        repName ? `Reprezentată prin ${repName}` : '',
        repName && (customer.representative_id_series || customer.representative_id_number)
          ? `, CI seria ${customer.representative_id_series || '___'} nr. ${customer.representative_id_number || '______'}\n`
          : repName
            ? '\n'
            : '',
      ],
      style: 'body',
      margin: [0, 0, 0, 8] as [number, number, number, number],
    };
  } else {
    const fullName =
      `${or(customer.last_name, '')} ${or(customer.first_name, '')}`.trim() || '_______________';
    buyerParagraph = {
      text: [
        { text: 'Persoană Fizică: ', bold: true },
        `${fullName}\n`,
        `Serie și număr C.I.: ${or(customer.id_series)} / ${or(customer.id_number)}\n`,
        `Cod Numeric Personal: ${or(customer.cnp)}\n`,
        `Adresa: ${formatAddress(customer)}\n`,
        `Telefon: ${or(customer.phone)}\n`,
        customer.iban ? `Cont IBAN: ${customer.iban}\n` : '',
      ],
      style: 'body',
      margin: [0, 0, 0, 8] as [number, number, number, number],
    };
  }

  const closingParagraph: Content = {
    text: 'În ziua, luna și anul menționate în prezentul înscris, părțile au încheiat următorul Contract de Vânzare-Cumpărare (numit în cele ce urmează „Contractul"), ce conține clauze suplimentare, față de Contractul Standard Obligatoriu de Vânzare-Cumpărare cerut de Poliția Română pentru înregistrarea transferului de proprietate a unui autovehicul în evidențele sale, precum și la autoritățile fiscale (numit în cele ce urmează „Contractul Standard"):',
    style: 'body',
    margin: [0, 0, 0, 8] as [number, number, number, number],
  };

  return [sellerParagraph, buyerParagraph, closingParagraph];
}

function buildChapter1(car: PdfCarData, dealership: PdfDealershipData): Content[] {
  const colorDesc = car.color_exterior
    ? car.color_type
      ? `${car.color_exterior} (${car.color_type})`
      : car.color_exterior
    : '_______________';

  const yearDesc = car.fabrication_date
    ? `${car.year} (${formatRomanianDateShort(car.fabrication_date)})`
    : String(car.year);

  return [
    { text: 'Cap. I.\nPrevederi Inițiale:', style: 'chapterTitle' },
    {
      text: [
        `Vânzătorul este o societate comercială română înregistrată la Oficiul Registrului Comerțului de pe lângă Tribunalul ${or(dealership.county)} având ca obiect principal de activitate comerțul cu autoturisme și autovehicule ușoare (sub 3,5 tone).`,
      ],
      style: 'body',
      margin: [0, 0, 0, 6] as [number, number, number, number],
    },
    {
      text: 'Vânzătorul declară că este proprietarul exclusiv și necondiționat al autovehiculului descris în cele ce urmează:',
      style: 'body',
      margin: [0, 0, 0, 4] as [number, number, number, number],
    },
    {
      text: [
        `a) Marca: ${car.make}\n`,
        `b) Model: ${car.model}\n`,
        `c) Anul fabricației: ${yearDesc}\n`,
        `d) Culoare: ${colorDesc}\n`,
        `e) Număr motor: ${or(car.engine_serial)}\n`,
        `f) Serie Șasiu: ${or(car.vin)}\n`,
        `g) Kilometraj: ${car.mileage != null ? `${formatCurrency(car.mileage)} km` : '_______________'}\n`,
      ],
      style: 'body',
      margin: [0, 0, 0, 4] as [number, number, number, number],
    },
    {
      text: '(numit în cele ce urmează „Vehiculul").',
      style: 'body',
      italics: true,
    },
  ];
}

function buildChapter2(): Content[] {
  return [
    { text: 'Cap. II.\nObiectul Contractului:', style: 'chapterTitle' },
    {
      text: 'Obiectul contractului constă în transmiterea dreptului de proprietate asupra Vehiculului menționat în Cap. I de la Vânzător la Cumpărător în schimbul prețului stabilit conform Cap. IV. Astfel, ambele părți convin că Vânzătorul vinde către Cumpărător, vehiculul specificat la Cap. I și a cărui specificație tehnică este prevăzută în Anexa nr. 1, inclusiv componentele adiacente și accesoriile, în schimbul prețului de vânzare negociat și convenit, iar Cumpărătorul cumpără vehiculul de la Vânzător și se obligă să-i plătească prețul stabilit prin contract, așa cum este prevăzut în cele ce urmează.',
      style: 'body',
    },
  ];
}

function buildChapter3(car: PdfCarData): Content[] {
  const docList: string[] = [`Cartea Identitate Vehicul seria: ${or(car.civ_series)} (original);`];
  if (car.certificat_autenticitate_seria || car.certificat_autenticitate_numar) {
    docList.push(
      `Certificat de Autenticitate: seria ${or(car.certificat_autenticitate_seria)}, număr ${or(car.certificat_autenticitate_numar)} (original);`
    );
  }
  docList.push(`${car.num_keys != null ? car.num_keys : '___'} X Chei;`);
  docList.push('Factura Fiscală Achiziție;');

  return [
    { text: 'Cap. III.\nObligațiile Părților:', style: 'chapterTitle' },
    {
      text: [
        { text: '3.1. ', bold: true },
        'Vânzătorul va preda la sediul său autovehiculul descris mai sus, precum și cheile acestuia, accesoriile (dacă este cazul) și documentele care îl însoțesc.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '3.2. ', bold: true },
        'Toate procedurile de înmatriculare a Vehiculului urmează a fi îndeplinite de către Cumpărător, după primirea de la Vânzător a tuturor documentelor Vehiculului, așa cum sunt descrise în art. 3.3. de mai jos.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '3.3. ', bold: true },
        'La livrarea autoturismului descris mai sus, Vânzătorul este obligat să remită Cumpărătorului următoarele documente:',
      ],
      style: 'body',
    },
    {
      ul: docList,
      style: 'body',
      margin: [20, 2, 0, 4] as [number, number, number, number],
    } as unknown as Content,
    {
      text: [
        { text: '3.4. ', bold: true },
        'Vânzătorul se obligă prin prezentul să remită Cumpărătorului orice alte documente specifice pe care le are în posesie și care ar putea fi solicitate în mod rezonabil de Poliția Română, Registrul Auto Român, sau alte autorități competente în prezent sau în viitor, în funcție de clasificarea Vehiculului și cerințele specifice pentru orice procedură de înregistrare sau identificare obligatorie a Vehiculului.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '3.5. ', bold: true },
        'Cumpărătorul, persoană fizică, este obligat să se prezinte personal sau prin împuternicit cu procură autentică specială (notarială) la ridicarea autoturismului de la Vânzător, iar în cazul persoanelor juridice cel care ridică vehiculul trebuie să prezinte împuternicirea (delegație) din partea societății, certificatul constatator nu mai vechi de 30 de zile, hotărârea adunării generale a asociaților/acționarilor cu privire la cumpărarea Vehiculului și ștampila persoanei juridice cumpărătoare.',
      ],
      style: 'body',
    },
  ];
}

function buildChapter4(contract: PdfContractData, car: PdfCarData): Content[] {
  const vatText = car.vat_deductible ? 'TVA inclus deductibil' : 'TVA inclus';

  return [
    { text: 'Cap. IV.\nPrețul, condițiile de plată și alte cheltuieli:', style: 'chapterTitle' },
    {
      text: [
        { text: '4.1. ', bold: true },
        'Prețul total de vânzare al Vehiculului este convenit de Părți la suma de ',
        { text: `${formatCurrency(contract.sale_price)} euro ${vatText}`, bold: true },
        '. Plata va fi efectuată în lei la cursul de schimb BNR din ziua efectuării plății.',
        contract.payment_method
          ? ` Modalitate de plată: ${translatePaymentMethod(contract.payment_method)}.`
          : '',
        contract.down_payment ? ` Avans: ${formatCurrency(contract.down_payment)} EUR.` : '',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '4.2. ', bold: true },
        'Cheltuielile necesare pentru radierea Vehiculului și pentru obținerea oricărui document ce trebuie remis Cumpărătorului după încheierea procedurii de radiere sunt în sarcina Vânzătorului, în timp ce cheltuielile necesare înmatriculării Vehiculului pe numele Cumpărătorului cad în sarcina acestuia din urmă.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '4.3. ', bold: true },
        'În cazul în care, ulterior semnării prezentului contract și până la data stabilită ca dată de livrare a obiectului contractual, intervin modificări legislative în domeniul taxelor și impozitelor de natură să modifice prețul vânzării, părțile sunt de acord ca acesta să fie recalculat de Vânzător în conformitate cu noile reglementări, iar Cumpărătorul se obligă să achite prețul astfel modificat în aceiași termeni conveniți contractual, în caz contrar, Vânzătorul rezervându-și dreptul de a nu livra obiectul contractual la termenul convenit, considerând că prețul acestuia nu a fost achitat integral.',
      ],
      style: 'body',
    },
  ];
}

function buildChapter5(contract: PdfContractData, _dealership: PdfDealershipData): Content[] {
  const termDays = contract.delivery_term_days || 1;
  return [
    {
      text: 'Cap. V.\nTransferul proprietății, predarea Vehiculului și alte prevederi:',
      style: 'chapterTitle',
    },
    {
      text: [
        { text: '5.1. ', bold: true },
        'Cumpărătorul este de acord că indiferent de data semnării contractului, Vânzătorul rămâne proprietarul Vehiculului până când prețul vânzării este achitat integral, iar transferul proprietății asupra Vehiculului către Cumpărător se produce la momentul plății integrale a prețului în modalitățile prevăzute în Cap. IV al prezentului Contract. Dacă Vehiculul intră în posesia Cumpărătorului înainte de data plății efective și complete a prețului, riscul pieirii sau reducerii valorii Vehiculului va fi în sarcina Cumpărătorului, chiar dacă acesta nu este încă proprietar.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '5.2. ', bold: true },
        'Vehiculul și toate cheile acestuia vor fi predate Cumpărătorului la cererea acestuia în orice moment după plata integrală a prețului de cumpărare în conformitate cu Cap. 4 al prezentului Contract, în baza unui Proces Verbal de constatare a stării vehiculului și de Predare-Primire, care constituie Anexa a prezentului Contract.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '5.3. ', bold: true },
        'La data livrării, Cumpărătorul este informat de către Vânzător că acesta este obligat să încheie pe cheltuiala sa o poliță de asigurare pentru răspundere civilă auto obligatorie (RCA) a Vehiculului, pe o perioadă de minim 6 luni.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '5.4. ', bold: true },
        `Termenul de livrare a obiectului contractual este de circa ${termDays} zile de la data încasării de către Vânzător a prețului integral din prezentul contract. Data fermă a livrării va fi notificată de către Vânzător către Cumpărător prin apel telefonic, e-mail sau orice altă formă de comunicare electronică.`,
      ],
      style: 'body',
    },
    {
      text: [
        { text: '5.5. ', bold: true },
        'Părțile convin asupra locului de livrare ca fiind punctul de lucru al Vânzătorului;',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '5.6. ', bold: true },
        'Părțile convin ca termenul de livrare a obiectului contractual convenit prin prezentul contract să poată fi decalat fără a se percepe penalități sau daune în situația apariției unor evenimente neimputabile Vânzătorului sau neprevăzute (ex: forță majoră).',
      ],
      style: 'body',
    },
  ];
}

function buildChapter6(): Content[] {
  return [
    {
      text: 'Cap. VI.\nSituația juridică a Vehiculului și garanții exprese:',
      style: 'chapterTitle',
    },
    {
      text: [
        { text: '6.1. ', bold: true },
        'Vânzătorul declară prin prezenta că la cunoștința sa Vehiculul este liber de orice sarcină care ar putea limita, în orice fel, posesia, folosința sau dispoziția asupra Vehiculului. De asemenea, declară că Vehiculul nu face obiectul unui contract de leasing valabil, care produce efecte și care nu a încetat încă.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '6.2. ', bold: true },
        'Vânzătorul declară Cumpărătorului că după cunoștința sa proveniența autovehiculului este una legală, că nu este deținut sau achiziționat printr-o activitate ilicită, că nu au fost modificate sau schimbate seriile șasiului și motorului, că nu a fost modificat numărul de kilometri afișați la bord, garanțiile date prin prezentul articol fiind aplicabile de la data la care Vânzătorul a devenit proprietar.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '6.3. ', bold: true },
        'Vânzătorul l-a informat pe Cumpărător iar acesta înțelege și este de acord că autovehiculul cumpărat este unul deja folosit și în orice moment în viitor piesele sale pot ceda datorită uzurii normale a bunului. Acest fapt nu constituie un viciu ascuns ci reprezintă uzura mașinii și a pieselor sale în condiții de folosință normală, pentru care vânzătorul nu poate fi ținut răspunzător. Cumpărătorul înțelege că Vânzătorul nu poate fi ținut responsabil pentru uzarea, ulterioară transferului dreptului de proprietate a automobilului. Riscul deteriorării automobilului precum și riscul pierderilor accidentale sau înrăutățirea condițiilor tehnice ale automobilului sau ale pieselor se transferă asupra Cumpărătorului o dată cu transferul dreptului de proprietate asupra autovehiculului. Informând Cumpărătorul despre faptul că autoturismul pe care îl vinde este unul uzat, Vânzătorul recomandă acestuia insistent efectuarea unui control tehnic, a reparațiilor părților esențiale cum ar fi, dar nelimitându-se, la motor, ambreiaj, frâne, radiator, sistem de direcție etc. precum și schimbarea tuturor consumabilelor (fluide, ulei, lichid de frână, părți detașabile, etc). Semnând prezentul contract Cumpărătorul înțelege și declară că a fost informat în mod explicit asupra condițiilor tehnice prezente sau posibil a se întâlni în viitor, că a fost de acord cu acestea și realizează că automobilul pe care îl cumpără poate avea în viitor defecte, datorate în special folosirii necorespunzătoare sau neefectuării la timp a reviziilor tehnice. Totodată vânzătorul recomandă explicit cumpărătorului să folosească autovehiculul numai în concordanță cu instrucțiunile producătorului și cu recomandările sale.',
      ],
      style: 'body',
    },
  ];
}

function buildChapter7(): Content[] {
  return [
    {
      text: 'Cap. VII.\nStarea actuală a Vehiculului transferat și garanții expres:',
      style: 'chapterTitle',
    },
    {
      text: [
        { text: '7.1. ', bold: true },
        'Cumpărătorul declară că, Vehiculul și componentele sale au fost atent analizate de către el înainte de preluarea acestuia de la Vânzător. Cumpărătorul confirmă că a efectuat un test-drive pentru a cunoaște starea tehnică și funcționarea Vehiculului. Cumpărătorul cumpără Vehiculul în starea pe care a constatat-o după verificare, fie personal, fie prin intermediul unui reprezentant, realizând faptul că Vehiculul este un vehicul folosit, și având cunoștință de vechimea și numărul de kilometrii parcurși deja de Vehicul.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '7.2. ', bold: true },
        'Prin luarea în posesie a Vehiculului, Cumpărătorul preia toate riscurile de distrugere sau avariere accidentală, sau încetare a funcționării Vehiculului. Prin semnarea prezentului Contract, Cumpărătorul confirmă că a luat cunoștință de starea Vehiculului în raport cu test-drive-ul, stare confirmată în Procesul-verbal de constatare a stării vehiculului și de Predare-Primire și că a fost informat asupra condițiilor și modalităților de întreținere a Vehiculului și că a cumpărat Vehiculul pe deplin conștient de starea sa.',
      ],
      style: 'body',
    },
  ];
}

function buildChapter8(dealership: PdfDealershipData): Content[] {
  const dealershipAddress = [
    dealership.city,
    dealership.address,
    dealership.postal_code ? `cod postal: ${dealership.postal_code}` : null,
    dealership.county ? `Jud. ${dealership.county}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return [
    {
      text: 'Cap. VIII.\nRăspunderea Vânzătorului pentru defectele Vehiculului:',
      style: 'chapterTitle',
    },
    {
      text: [
        { text: '8.1. ', bold: true },
        'Vânzătorul este responsabil de defectele Vehiculului în limita dispozițiilor certificatului de conformitate.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '8.2. ', bold: true },
        'În cazul în care Vehiculul este încă în perioada de garanție oferită de producător, iar Vehiculul suferă o defecțiune, avarie sau distrugere ce face obiectul acestei garanții, reparațiile se vor efectua de către un reparator autorizat al mărcii.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '8.3. ', bold: true },
        `Orice reclamație a Cumpărătorului privind defectele Vehiculului intervenite în perioada de garanție vor fi adresate la punctul de lucru al Vânzătorului situat în ${dealershipAddress}, către reprezentantul companiei care va analiza și va lua măsurile care se impun cu privire la fiecare reclamație în legătură cu defectele Vehiculului.`,
      ],
      style: 'body',
    },
  ];
}

function buildChapter9(): Content[] {
  return [
    { text: 'Cap. IX.\nConsecințele nerespectării obligațiilor:', style: 'chapterTitle' },
    {
      text: [
        { text: '9.1. ', bold: true },
        'În cazul în care Vânzătorul nu își va respecta obligațiile asumate prin contract, obligațiile asumate de Cumpărător fiind îndeplinite, contractul se va considera rezolvit de plin drept fără punere în întârziere, fără intervenția instanței judecătorești și fără vreo altă formalitate.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '9.2. ', bold: true },
        'În cazul în care Cumpărătorul nu își va respecta obligațiile asumate prin contract obligațiile asumate de Vânzător fiind îndeplinite, contractul va fi considerat rezolvit de plin drept, fără punere în întârziere, fără intervenția instanței judecătorești și fără nici o altă formalitate, iar Cumpărătorul va fi obligat la plata unei sume reprezentând 5% din prețul Vehiculului, cu titlu de daune interese pentru neexecutarea obligațiilor, precum și cheltuielile efectuate de Vânzător în vederea încheierii prezentului contract de vânzare cumpărare.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '9.3. ', bold: true },
        'Din ziua în care a operat rezoluțiunea contractului, Părțile vor fi repuse în situația anterioară încheierii acestui contract, Vânzătorul având dreptul să vândă Vehiculul împreună cu Accesoriile acestuia, oricărei alte persoane fără să aibă nici un fel de obligații față de Cumpărător.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '9.4. ', bold: true },
        'Pentru neîndeplinirea sau îndeplinirea cu întârziere a obligațiilor de plată a prețului convenit și/sau la termenele convenite, Cumpărătorul se obligă să achite Vânzătorului penalități de întârziere în cuantum de 0,1%/zi întârziere, calculate asupra sumei scadente și neachitate, fără ca totalul penalităților să poată depăși suma asupra căreia au fost calculate.',
      ],
      style: 'body',
    },
  ];
}

function buildChapter10(): Content[] {
  return [
    { text: 'Cap. X.\nForța Majoră:', style: 'chapterTitle' },
    {
      text: [
        { text: '10.1. ', bold: true },
        'Nici una dintre Părți nu răspunde, în cazul oricărei întârzieri sau neexecutări a obligațiilor ce-i revin potrivit contractului, dacă o astfel de întârziere sau neexecutare se datorează vreunui caz de forță majoră.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '10.2. ', bold: true },
        'Părțile convin și declară că, pentru scopul contractului, prin caz de forță majoră se înțelege orice eveniment exterior, extraordinar, invincibil și imprevizibil, care trebuie să fie certificat de autoritățile sau instituțiile competente, petrecut după semnarea contractului, care împiedică Partea sau Părțile să-și îndeplinească obligațiile contractuale și care exonerează de orice răspundere Partea care invocă forța majoră, sub condiția ca aceasta să fie complet lipsită de culpă.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '10.3. ', bold: true },
        'Pentru ca forța majoră să exonereze de răspundere, Partea care o invocă are obligația:',
      ],
      style: 'body',
    },
    {
      ul: [
        'Să aducă la cunoștința celeilalte Părți, în scris, apariția cazului de forță majoră în termen de 1 zile de la intervenirea acestuia;',
        'În termen de 5 zile de la ivirea cazului de forță majoră să solicite autorității sau instituției competente un certificat oficial de constatare a cazului de forță majoră respective;',
        'Să comunice în scris celeilalte Părți, în termen de 5 zile de la data primirii certificatului oficial constatator din partea autorității sau instituției competente, o copie a acestui certificat;',
        'Să comunice celeilalte Părți încetarea cazului de forță majoră în termen de 5 zile de la încetarea acestuia;',
      ],
      style: 'body',
      margin: [20, 2, 0, 4] as [number, number, number, number],
    } as unknown as Content,
    {
      text: [
        { text: '10.4. ', bold: true },
        'Pe perioada cât durează cazul de forță majoră, derularea contractului este suspendată, aceasta prelungindu-se cu durata existenței cazului de forță majoră.',
      ],
      style: 'body',
    },
  ];
}

function buildChapter11(contract: PdfContractData, dealership: PdfDealershipData): Content[] {
  const dealershipAddress = [
    dealership.city,
    dealership.address,
    dealership.postal_code ? `cod postal: ${dealership.postal_code}` : null,
    dealership.county ? `Jud. ${dealership.county}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return [
    { text: 'Cap. XI.\nDispoziții Finale:', style: 'chapterTitle' },
    {
      text: [
        { text: '11.1. ', bold: true },
        'Cumpărătorul declară că își asumă obligația să cumpere de la Vânzător dreptul de proprietate asupra Vehiculului așa cum a fost descris în Cap. I, că va achita prețul vânzării așa cum s-a menționat în Cap. IV și că este întru totul de acord cu prevederile clauzelor contractului.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '11.2. ', bold: true },
        'Vânzătorul declară că își asumă obligația să predea cumpărătorului dreptul de proprietate asupra Vehiculului în starea ce a fost constatată în Procesul verbal de constatare și că este întru-totul de acord cu prevederile clauzelor contractului.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '11.3. ', bold: true },
        'Următoarele anexe fac parte integrantă din prezentul Contract:\nAnexa 1 - Proces verbal de predare primire documente;\nAnexa 2 - Acord de prelucrare a datelor cu caracter personal;',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '11.4. ', bold: true },
        `Prin semnarea prezentului Contract de vânzare-cumpărare, Cumpărătorul își dă acordul ca datele sale personale să fie prelucrate și utilizate de Vânzător în conformitate cu Regulamentul General privind Protecția Datelor (GDPR) – Regulamentul (UE) 2016/679. ${dealership.company_name} prelucrează datele personale exclusiv în scopul executării prezentului contract.`,
      ],
      style: 'body',
    },
    {
      text: [
        { text: '11.5. ', bold: true },
        'Legea aplicabilă contractului este legea română. Litigiile apărute în legătură cu încheierea, interpretarea, executarea, anularea, rezoluțiunea prezentului contract vor fi deduse spre soluționare instanțelor judecătorești material competente de la sediul vânzătoarei.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '11.6. ', bold: true },
        'Orice modificări sau acte adiționale la prezentul Contract vor fi făcute numai în formă scrisă, semnate de reprezentanții ambelor părți contractante, sub sancțiunea nevalidității.',
      ],
      style: 'body',
    },
    {
      text: [
        { text: '11.7. ', bold: true },
        'Garanția aferentă produsului se acordă în condițiile și în conformitate cu prevederile legislației în vigoare, fiind excluse orice alte despăgubiri, pretenții, daune, de orice altă natură.',
      ],
      style: 'body',
    },
    {
      text: `\nPrezentul Contract a fost semnat azi, ${formatRomanianDateShort(contract.signed_date)} la sediul Vânzătorului situat în ${dealershipAddress} în două (2) exemplare originale în limba română, câte un exemplar pentru fiecare parte contractantă.`,
      style: 'body',
      margin: [0, 8, 0, 30] as [number, number, number, number],
    },
  ];
}

function buildSignatureBlock(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  signatureBase64: string | null
): Content[] {
  const customerName =
    customer.customer_type === 'business'
      ? or(customer.company_name)
      : `${or(customer.last_name, '')} ${or(customer.first_name, '')}`.trim().toUpperCase() ||
        '_______________';

  const sellerCol: Content[] = [
    { text: 'VÂNZĂTOR:', bold: true, fontSize: 10, alignment: 'center' as const },
    {
      text: dealership.company_name.toUpperCase(),
      fontSize: 9,
      alignment: 'center' as const,
      margin: [0, 4, 0, 8] as [number, number, number, number],
    },
  ];

  if (signatureBase64) {
    sellerCol.push({
      image: signatureBase64,
      width: 100,
      alignment: 'center' as const,
    } as unknown as Content);
  } else {
    sellerCol.push({
      text: '\n\n________________________',
      fontSize: 9,
      alignment: 'center' as const,
    });
  }

  const buyerCol: Content[] = [
    { text: 'CUMPĂRĂTOR:', bold: true, fontSize: 10, alignment: 'center' as const },
    {
      text: customerName,
      fontSize: 9,
      alignment: 'center' as const,
      margin: [0, 4, 0, 8] as [number, number, number, number],
    },
    { text: '\n\n________________________', fontSize: 9, alignment: 'center' as const },
  ];

  return [
    {
      columns: [
        { width: '*', stack: sellerCol },
        { width: '*', stack: buyerCol },
      ],
    },
  ];
}

export function buildCvcDocument(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  car: PdfCarData,
  contract: PdfContractData,
  agentName: string,
  logoBase64: string | null,
  signatureBase64: string | null
): TDocumentDefinitions {
  const headerContent: Content[] = [];
  if (logoBase64) {
    headerContent.push({
      image: logoBase64,
      width: 120,
      alignment: 'center' as const,
      margin: [0, 0, 0, 10] as [number, number, number, number],
    } as unknown as Content);
  }

  const content: Content[] = [
    ...headerContent,
    ...buildTitle(contract),
    ...buildPreamble(dealership, customer, agentName),
    ...buildChapter1(car, dealership),
    ...buildChapter2(),
    ...buildChapter3(car),
    ...buildChapter4(contract, car),
    ...buildChapter5(contract, dealership),
    ...buildChapter6(),
    ...buildChapter7(),
    ...buildChapter8(dealership),
    ...buildChapter9(),
    ...buildChapter10(),
    ...buildChapter11(contract, dealership),
    ...buildSignatureBlock(dealership, customer, signatureBase64),
  ];

  return {
    content,
    styles: PDF_STYLES,
    pageMargins: PAGE_MARGINS,
    defaultStyle: {
      fontSize: 10,
      lineHeight: 1.3,
    },
    info: {
      title: `Contract ${contract.contract_number}`,
      author: dealership.company_name,
      subject: `Contract de Vânzare-Cumpărare - ${car.make} ${car.model}`,
    },
  };
}
