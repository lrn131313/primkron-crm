/**
 * Cât de mare e hârtia și de unde până unde se scrie pe ea.
 *
 * # Ce era greșit
 *
 * Tipăream toate documentele cu aceleași margini: 15 mm stânga și dreapta,
 * 20–28 mm sus, 20–24 mm jos. Drafturile partenerului n-au nicio legătură cu
 * asta — și nici nu sunt toate la fel:
 *
 * | draft | hârtie | sus | jos | stânga | dreapta | coloană de text |
 * |---|---|---|---|---|---|---|
 * | Anexa 1, GDPR, ofertă, cadru | US Letter | 25,4 | 25,4 | 25,4 | 15,9 | **174,6 mm** |
 * | Proces-verbal | US Letter | 25,4 | 25,4 | 25,4 | 25,4 | 165,1 mm |
 * | Formular național ITL 054 | **A4** | 7,5 | 1,0 | **15,0** | 10,0 | 185,0 mm |
 * | noi, până acum | A4 | 28 | 24 | 15 | 15 | 180,0 mm |
 *
 * # De ce A4, deși patru din cinci drafturi sunt pe hârtie americană
 *
 * Decizia utilizatorului, 29 iulie 2026: „fa totul sa fie A4, si ca in
 * drafturi". E și singura care ține: nimeni în România n-are hârtie Letter în
 * imprimantă, iar un act care iese pe format american se taie sau se
 * micșorează la tipărire.
 *
 * # Cum se împacă A4 cu „ca în drafturi"
 *
 * A4 e cu 5,9 mm mai ÎNGUSTĂ decât Letter. Ce se vede pe hârtie e unde începe
 * textul din stânga și unde se rup rândurile — nu cât rămâne alb pe dreapta.
 * Deci păstrăm marginea din stânga ȘI lățimea coloanei exact ca în draft, iar
 * cei 5,9 mm lipsă îi ia marginea din dreapta:
 *
 *     dreapta = 210 − stânga(draft) − coloană(draft)
 *
 * Rezultatul: fiecare rând se rupe la aceeași vorbă ca în draft, iar textul
 * începe la aceeași distanță de muchie. Doar albul din dreapta e mai subțire.
 *
 * A4 e, în schimb, cu 17,6 mm mai ÎNALTĂ. Aici nu compensăm nimic: pagina are
 * pur și simplu mai mult loc, deci textul curge mai departe pe aceeași foaie.
 * A forța un subsol gol de 17,6 mm doar ca să se rupă paginile în același loc
 * ar lăsa o gaură vizibilă în josul fiecărei pagini.
 */

/** Marginile unei pagini, în milimetri. */
export interface Margini {
  sus: number;
  jos: number;
  stanga: number;
  dreapta: number;
}

const A4_LATIME_MM = 210;

/** Cât rămâne pentru text, pe orizontală, într-un draft de lățime dată. */
const coloana = (latimeHartie: number, stanga: number, dreapta: number) =>
  latimeHartie - stanga - dreapta;

const LETTER_LATIME_MM = 215.9;

/**
 * Marginile pe A4 care păstrează marginea din stânga și lățimea coloanei unui
 * draft scris pe hârtie americană.
 */
function dinLetter(sus: number, jos: number, stanga: number, dreapta: number): Margini {
  return {
    sus,
    jos,
    stanga,
    dreapta: A4_LATIME_MM - stanga - coloana(LETTER_LATIME_MM, stanga, dreapta),
  };
}

/**
 * Formularul ITL 054 e SINGURUL draft deja pe A4 — e un formular de ghișeu,
 * tipizat, făcut să intre pe o foaie. Nu e nimic de convertit.
 *
 * ⚠️ **Stânga e 15 mm, nu 6.** În fișierul Word scrie `w:left="340"` (6 mm),
 * dar și `w:gutter="510"` (9 mm) — iar Word ADUNĂ marginea de legătorie la cea
 * din stânga. Legătoria e spațiul lăsat pentru cusătura unui dosar: pe hârtie,
 * textul începe la 6 + 9 = 15 mm de muchie, iar coloana are 185 mm, nu 194.
 *
 * Prima transcriere a citit doar `w:left` și a mutat TOT formularul cu 9 mm
 * spre stânga, lățind coloana — deci rândurile se rupeau la alte vorbe decât
 * la partener. Se vedea cu atât mai prost că înainte nimerea 15 mm din
 * întâmplare, fiindcă atâta aveau toate documentele.
 *
 * Dovada, din chiar fișierul lui: 210 − 15 − 10 = 185,01 mm coloană. Și
 * LibreOffice, citind același draft, scrie singur „margine stânga = 15,00 mm".
 * Celelalte cinci drafturi au `w:gutter="0"`, deci pe ele nu schimbă nimic.
 */
const FORMULARUL_NATIONAL: Margini = { sus: 7.5, jos: 1, stanga: 15, dreapta: 10 };

/** Procesul-verbal are marginile egale, spre deosebire de celelalte patru. */
const PROCESUL_VERBAL: Margini = dinLetter(25.4, 25.4, 25.4, 25.4);

/** Anexa 1, acordul GDPR, oferta și contractul cadru — aceeași rețetă. */
const RESTUL: Margini = dinLetter(25.4, 25.4, 25.4, 15.9);

/**
 * Factura fiscală. Nu vine dintr-un draft Word ca celelalte, deci n-are ce
 * converti din Letter: aşezarea e copiată după facturile reale HTM 0230/0242,
 * care sunt tipărite pe A4 cu margini strânse. 25,4 mm (reţeta contractelor) ar
 * fi înghesuit tabelul de linii — la şapte coloane, fiecare milimetru se vede.
 */
const FACTURA: Margini = { sus: 12, jos: 10, stanga: 12, dreapta: 12 };

const DUPA_TIP: Readonly<Record<string, Margini>> = {
  cvc_national: FORMULARUL_NATIONAL,
  pvr: PROCESUL_VERBAL,
  factura: FACTURA,
};

/**
 * Marginile cu care se tipărește un document.
 *
 * Tipurile nelistate (ofertă, cadru, Anexa 1, GDPR, test drive) primesc rețeta
 * comună — aceeași în toate drafturile lor.
 */
export function marginile(documentType: string): Margini {
  return DUPA_TIP[documentType] ?? RESTUL;
}

/**
 * Rețeta de bază a unui document: cu ce literă e cules, cât de mare, cât de
 * strâns și câtă respirație lasă între paragrafe.
 *
 * # De ce nu una singură pentru toate
 *
 * În Word, fiecare document are un `docDefaults` — rețeta lui de plecare, pe
 * care apoi o rupe local unde vrea. Măsurat pe drafturi:
 *
 * | draft | literă | mărime | interlinie | după fiecare ¶ |
 * |---|---|---|---|---|
 * | Anexa 1 · GDPR · PV · ofertă | Montserrat | 10pt | 1,15 | 10pt |
 * | Contract cadru | Gilroy-Medium | 10pt | 1,15 | 10pt |
 * | **Formular ITL 054** | **Times New Roman** | 10pt | **1,0** | **0** |
 *
 * Formularul de la ghișeu e alt animal: singurul cules cu literă „cu
 * piciorușe" și singurul fără NICIUN spațiu între
 * paragrafe — 97 din cele 101 ale lui n-au niciunul. E un tipizat făcut să
 * intre pe o foaie.
 *
 * # De ce rețeta stă aici și nu scrisă pe fiecare rând
 *
 * Formularul are 101 paragrafe. Scrisă rulă cu rulă, litera lui ar fi apărut
 * de câteva sute de ori în șablon, iar o singură scăpare ar fi lăsat un rând
 * cu literă greșită în mijlocul actului. Așa e ca în Word: o rețetă pe
 * document, iar șablonul scrie doar unde se abate de la ea — cele șapte
 * mărimi ale formularului, de pildă.
 *
 * ⚠️ Contractul cadru e cules cu **Gilroy-Medium**, font comercial care nu se
 * poate împacheta legal într-un PDF dat clientului. Montserrat e cea mai
 * apropiată literă gratuită (amândouă geometrice, fără piciorușe) și rămâne
 * singura diferență de literă pe care n-o putem închide.
 */
export interface Reteta {
  /** Familia scrisă în CSS. Trebuie să existe în `blocFonturi`. */
  familie: string;
  /** Mărimea de bază, în puncte. */
  pt: number;
  /** Distanța dintre rânduri, ca multiplu. */
  interlinie: number;
  /** Spațiul de după fiecare paragraf, în puncte. */
  dupaParagrafPt: number;
  /**
   * Spațiul dintre două rânduri de listă vecine, în puncte.
   *
   * # Ce se vedea
   *
   * Bulinele ieșeau mai rărite pe hârtie decât în editor — și decât în draft.
   * Foaia tipărită punea `margin: 0.15em` pe fiecare rând de listă (≈1,5 pt), o
   * cifră care nu venea de nicăieri; ecranul nu punea nimic. Același document,
   * două ritmuri.
   *
   * # Cifra adevărată, măsurată în drafturi
   *
   * Patru din cinci drafturi pun listele pe stilul „ListParagraph", care are
   * `<w:contextualSpacing/>` — „nu adăuga spațiu între paragrafe de același
   * stil". Golul dintre două buline vecine, numărat pe documente:
   *
   * | draft | listă→listă, scris în XML | pe hârtia lui |
   * |---|---|---|
   * | Anexa 1 | 0 pt × 6 | 0 |
   * | Proces-verbal | 0 pt × 5 | 0 |
   * | Ofertă | 0 pt × 6 | 0 |
   * | Acordul GDPR | 3,6 pt × 39 (1,8 înainte + 1,8 după) | **tot ≈ 0** |
   *
   * Acordul GDPR e singurul scris pe alte stiluri („Compact"), care chiar CER
   * spațiu — dar pe hârtia lui bulinele ies tot la un rând. De ce, și de ce
   * ținem 0, e explicat la `RETETA_GDPR`. Cifra stă în rețetă, nu în foaia de
   * stil, ca să poată fi schimbată pentru un singur document dacă apare vreodată
   * dovada contrară.
   */
  intreBulinePt: number;
}

/**
 * Înălțimea naturală a unei litere: cât loc cere un rând când nu-i spune nimeni
 * nimic. Citită din chiar fonturile pe care le împachetăm (tabelul `hhea`:
 * înălțime − coborâtoare + spațiul propriu, împărțit la unitățile pe em).
 *
 * Montserrat: (968 − (−251) + 0) / 1000 = 1,2190
 * Liberation Serif: (1824 − (−443) + 87) / 2048 = 1,1499
 */
const INALTIMEA_NATURALA = { montserrat: 1.219, liberationSerif: 1.1499 } as const;

/**
 * „Interlinie multiplă X" din Word → `line-height` pentru CSS.
 *
 * # De ce nu se copiază cifra ca atare
 *
 * În Word, „multiplu 1,15" înmulțește cu 1,15 **înălțimea naturală a literei**.
 * În CSS, `line-height: 1.15` înmulțește cu 1,15 **mărimea literei**. Sunt două
 * lucruri diferite, iar litera e mai înaltă decât mărimea ei nominală — de aceea
 * transcrierea directă a cifrei strânge rândurile.
 *
 * Măsurat pe hârtie, la 10pt Montserrat:
 *   · draftul partenerului: pas de rând **4,94 mm**
 *   · noi, cu `line-height: 1.15`: **4,03 mm**
 * Aproape un milimetru pierdut la FIECARE rând, pe toate documentele. Cu
 * 1,15 × 1,2190 = 1,4019 iese 14,019pt = 4,9425 mm — adică chiar cifra lui.
 *
 * ⚠️ Cine scrie `ritm({ interlinie: … })` într-un șablon dă o valoare CSS, nu
 * un multiplu de Word. Pentru o valoare luată dintr-un draft, treci-o prin
 * funcția asta.
 */
const caWord = (multiplu: number, inaltimeaLiterei: number) =>
  Number((multiplu * inaltimeaLiterei).toFixed(4));

/** Rețeta celor cinci drafturi cu literă fără piciorușe. */
const RETETA_COMUNA: Reteta = {
  familie: "'Montserrat', 'Noto Sans', sans-serif",
  pt: 10,
  // `docDefaults` al drafturilor: `w:line="276"` cu `w:lineRule="auto"`, adică
  // multiplu 276/240 = 1,15. Convertit, nu copiat — vezi `caWord`.
  interlinie: caWord(1.15, INALTIMEA_NATURALA.montserrat),
  dupaParagrafPt: 10,
  intreBulinePt: 0,
};

/** Rețeta formularului de ghișeu ITL 054. */
const RETETA_FORMULAR: Reteta = {
  familie: "'Liberation Serif', 'Times New Roman', serif",
  // ⚠️ 10, nu 9. Mărimea cea mai des SCRISĂ în draft e 9pt (3236 de
  // caractere), dar mărimea cea mai des scrisă nu e mărimea de bază: 1171 de
  // caractere n-au scrisă niciuna, iar `docDefaults` și stilul „Normal" nu
  // spun nici ele nimic. Când nu spune nimeni nimic, Word tipărește 10pt —
  // deci ăsta e punctul de plecare, iar cei 9pt sunt o abatere scrisă anume
  // pe blocurile (1) și (2), cele cu datele părților.
  pt: 10,
  // `docDefaults` al formularului NU spune nimic despre interlinie, deci Word
  // tipărește „simplu" = multiplu 1 din înălțimea naturală a literei lui.
  interlinie: caWord(1, INALTIMEA_NATURALA.liberationSerif),
  dupaParagrafPt: 0,
  // Formularul n-are liste cu buline: notele lui sunt numerotate „1)". Zero, ca
  // la celelalte, până se dovedește altceva.
  intreBulinePt: 0,
};

/**
 * Contractul cadru — ca rețeta comună, dar **fără spațiu între paragrafe**.
 *
 * # Ce se vedea
 *
 * Contractul ieșea pe 6 pagini; la partener are 5. Oferta ieșea cu 35,5 mm mai
 * lungă, Anexa 1 cu 35,9 mm.
 *
 * # De ce
 *
 * `docDefaults` al draftului spune „10 pt după fiecare paragraf" (`w:after=200`),
 * și de acolo am luat rețeta. Dar rețeta de plecare din Word e doar punctul de
 * plecare: draftul o rupe local, iar contractul cadru o rupe aproape peste tot —
 * **126 din cele 129 de paragrafe scriu anume `w:after="0"`**. Doar trei
 * moștenesc cei 10 pt.
 *
 * Deci pentru cadru „zero" e regula și „10 pt" e excepția, invers decât la
 * celelalte. Măsurat pe 30 iulie 2026, paragraf cu paragraf:
 *
 * | draft | moștenesc 10 pt | scriu 0 |
 * |---|---|---|
 * | **Contract cadru** | **3** | **126** |
 * | Anexa 1 | 35 | 16 |
 * | Ofertă | 35 | 15 |
 * | Proces-verbal | 13 | 11 |
 *
 * ⚠️ Tabelul ăsta a avut și un rând „GDPR | 84 | 26", care era GREȘIT: numărase
 * doar ce scrie în paragraf, sărind peste stil. Acordul GDPR nu moștenește
 * nimic — vezi `RETETA_GDPR`.
 *
 * Cele trei paragrafe rămase cu spațiu sunt o abatere de trei rânduri, față de
 * 126 — se scriu cu `ritm({ dupa: 10 })` în șablon, dacă se dovedește că se văd.
 */
const RETETA_CADRU: Reteta = { ...RETETA_COMUNA, dupaParagrafPt: 0 };

/**
 * Acordul GDPR — singurul draft scris pe alte stiluri, cu **rânduri simple**.
 *
 * # Ce se vedea
 *
 * Acordul ieșea răsfirat: rândurile la 4,95 mm, iar la partener 4,3–4,5 mm.
 * Aceeași măsurătoare părea o vreme „un document cu două ritmuri, cauză
 * necunoscută". Nu era: erau rândurile de listă, cu 1,5 pt puși din senin de
 * foaia de stil (reparat separat) — plus ritmul de bază, care e chiar altul.
 *
 * # De ce e altul
 *
 * Celelalte cinci drafturi sunt scrise pe stilul „Normal", cu rețeta de plecare
 * a documentului (`w:line="276"` = multiplu 1,15). Acordul GDPR e scris pe
 * stilurile „Compact" / „BodyText" / „FirstParagraph", care își scriu ele
 * `w:line="240"` — adică **rânduri simple, multiplu 1**.
 *
 * Măsurat paragraf cu paragraf, cu lanțul de stiluri rezolvat (o citire care se
 * uită numai la paragraf ratează stilul și minte — de acolo venea afirmația
 * greșită „84 din 110 moștenesc rețeta de plecare"):
 *
 * | interlinie | câte paragrafe |
 * |---|---|
 * | **240 = simplu** | **86** |
 * | 276 = 1,15 | 24 |
 *
 * # De ce spațiul dintre paragrafe rămâne 10 pt
 *
 * Golurile măsurate între vecini, pe felul lor:
 *
 * | pereche | gol |
 * |---|---|
 * | listă ↔ text (marginea listei) | **10,8 pt × 23** |
 * | text → text | 0 × 8 · 6 pt × 7 · 9 pt × 4 |
 * | listă → listă | 3,6 pt × 39 |
 *
 * Modelul nostru are o singură cifră pentru „după paragraf", iar cel mai mare
 * grup de goluri (23) e chiar 10,8 pt. Deci 10 pt rămâne cea mai bună
 * aproximare; cele 19 perechi text→text sunt împrăștiate între 0 și 9 și nu au
 * un câștigător. Dacă vreodată se cer exact, se scriu pe paragraf cu `ritm()`.
 *
 * # 🟥 De ce bulinele rămân LIPITE, deși XML-ul cere 3,6 pt
 *
 * Stilul „Compact" scrie 1,8 pt înainte + 1,8 pt după și NU are
 * `contextualSpacing`. Pe hârtie însă, pasul dintre două buline vecine ale
 * draftului e de un singur rând:
 *
 * | | pas listă→listă, măsurat pe PDF |
 * |---|---|
 * | draftul partenerului | **4,45 mm × 30 · 4,70 × 12 · 4,25 × 10** |
 * | noi, cu 3,6 pt puși | 5,65 mm × 30 · 5,40 × 17 ← cu 1,2 mm prea rar |
 * | noi, cu 0 | 4,25 mm ← un rând, ca draftul |
 *
 * Explicația: cele două programe adună altfel. Word adună spațiul de după al
 * paragrafului de sus cu cel de dinainte al celui de jos; LibreOffice ia
 * MAXIMUL. Verificat pe același draft, pe perechile cu 9 pt + 9 pt: dacă s-ar
 * aduna, golul ar fi 18 pt (10,6 mm cu tot cu rândul) — pe hârtie e 7,55 mm,
 * adică rând + 9 pt. Deci PDF-ul draftului e citirea LibreOffice.
 *
 * Rămâne deschis: dacă partenerul tipărește din Word, la el bulinele ar fi cu
 * 1,27 mm mai rare. N-avem cum să tipărim din Word ca să verificăm, așa că
 * urmăm singura hârtie pe care o putem măsura — și pe care celelalte patru
 * drafturi o confirmă (0 pt, prin `contextualSpacing`). Dacă apare vreodată un
 * PDF făcut de el, se schimbă o cifră: `intreBulinePt`.
 */
const RETETA_GDPR: Reteta = {
  ...RETETA_COMUNA,
  interlinie: caWord(1, INALTIMEA_NATURALA.montserrat),
};

const RETETE: Readonly<Record<string, Reteta>> = {
  cvc_national: RETETA_FORMULAR,
  cvc_cadru: RETETA_CADRU,
  gdpr: RETETA_GDPR,
};

export function reteta(documentType: string): Reteta {
  return RETETE[documentType] ?? RETETA_COMUNA;
}

/** Scrise cum le vrea Puppeteer. */
export function marginiPuppeteer(documentType: string): {
  top: string;
  bottom: string;
  left: string;
  right: string;
} {
  const m = marginile(documentType);
  return {
    top: `${m.sus}mm`,
    bottom: `${m.jos}mm`,
    left: `${m.stanga}mm`,
    right: `${m.dreapta}mm`,
  };
}
