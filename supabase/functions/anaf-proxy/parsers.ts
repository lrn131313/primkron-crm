/**
 * Cititorii de răspunsuri ANAF — partea care se poate proba FĂRĂ ANAF.
 *
 * ## De ce stau separat
 *
 * Restul funcției `anaf-proxy` nu se poate proba fără o legătură adevărată cu
 * ANAF: are nevoie de token, de certificat, de rețea. Dar *citirea* a ceea ce
 * răspunde ANAF e curată — intră un text, iese un obiect. Nimic altceva.
 *
 * Mutate aici, aceste funcții se probează automat la fiecare rulare de teste
 * (`src/lib/efactura/__tests__/anafParsers.test.ts`), pe formele reale de
 * răspuns. E ca proba unui traducător: nu-ți trebuie interlocutorul de față ca
 * să verifici dacă traduce corect o propoziție scrisă pe hârtie.
 *
 * 🟥 Fișierul NU are voie să importe nimic. Nici fflate, nici Deno, nici
 * Supabase. E singurul motiv pentru care poate fi rulat și de Vitest, și de
 * Deno, din același fișier — fără copie care să se desincronizeze.
 */

/** Ce scoatem dintr-un răspuns de la `/upload` sau `/stareMesaj`. */
export type RaspunsAnaf = {
  index_incarcare: string | null;
  id_descarcare: string | null;
  stare: string | null;
  ExecutionStatus: string | null;
  dateResponse: string | null;
  errors: string[];
  ok: boolean;
  raw: string;
};

/**
 * ANAF răspunde cu XML, nu cu JSON — la `/upload` și la `/stareMesaj`.
 *
 * ## Ce s-ar fi văzut
 *
 * Prima factură trimisă vreodată ar fi picat cu o eroare de sintaxă, iar
 * dealerul ar fi rămas cu un număr fiscal consumat și un mesaj tehnic fără
 * înțeles. Codul făcea `await response.json()` pe amândouă.
 *
 * ## Forma răspunsului
 *
 * Un singur element, cu totul în atribute:
 *
 *   <header dateResponse="202608061430" ExecutionStatus="0" index_incarcare="5024331779"/>
 *   <header stare="ok" id_descarcare="..."/>
 *
 * iar la respingere apar copii `<Errors errorMessage="[BR-RO-010]-..."/>`.
 *
 * ## De ce expresii regulate și nu un parser de XML
 *
 * Deno nu are `DOMParser`, iar aducerea unei biblioteci pentru un element fără
 * copii imbricați ar fi disproporționată. Forma e fixată de schema ANAF: un
 * antet cu atribute plus o listă plată de erori. Dacă ANAF schimbă structura,
 * `index_incarcare` iese `null` și apelantul semnalează — nu ghicește.
 */
export function citesteRaspunsulAnaf(xmlText: string): RaspunsAnaf {
  const atribut = (nume: string): string | null => {
    const m = xmlText.match(new RegExp(`${nume}\\s*=\\s*"([^"]*)"`));
    return m ? m[1] : null;
  };

  const erori = [...xmlText.matchAll(/errorMessage\s*=\s*"([^"]*)"/g)].map((m) =>
    m[1]
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
  );

  const index = atribut('index_incarcare');
  const stare = atribut('stare');

  return {
    index_incarcare: index,
    id_descarcare: atribut('id_descarcare'),
    stare,
    ExecutionStatus: atribut('ExecutionStatus'),
    dateResponse: atribut('dateResponse'),
    // O respingere e o respingere indiferent ce spune `ExecutionStatus`: ANAF a
    // folosit același „0" și pe răspunsuri care conțineau erori.
    errors: erori,
    /* `ok` cere DOVADĂ, nu doar lipsa erorilor.
     *
     * Probat pe formele reale (6 aug 2026): cu regula „fără erori = ok", un
     * `<html>502 Bad Gateway</html>` de la un proxy căzut ieșea `ok: true` și
     * factura s-ar fi marcat ca trimisă fără să fi plecat nicăieri. Tăcerea nu
     * e confirmare. */
    ok: erori.length === 0 && (index !== null || stare !== null),
    raw: xmlText.slice(0, 2000),
  };
}

/**
 * Ce scoatem dintr-o factură primită de la un furnizor prin SPV.
 *
 * ## Ce se vedea
 *
 * Fila „Primite" arăta rânduri cu coloanele goale: fără furnizor, fără număr,
 * fără sume. Nu era un defect de afișare — datele chiar nu existau. Lista de la
 * ANAF (`listaMesajeFactura`) dă doar ANTETUL mesajului: cine, când, ce fel.
 * Factura însăși stă într-o arhivă, care trebuie cerută și desfăcută separat.
 *
 * ## Trei capcane, toate probate
 *
 * 1. **Arhiva are DOUĂ fișiere**: factura și semnătura. Luat primul la
 *    întâmplare, ajungi să citești semnătura.
 * 2. **Furnizorul și clientul arată la fel** în XML — aceleași etichete, alt
 *    părinte. Se caută întâi SECȚIUNEA furnizorului, apoi eticheta în ea;
 *    altfel scrii numele propriului dealer ca furnizor.
 * 3. **Factura în valută are DOUĂ blocuri de taxă**: al doilea e același TVA
 *    spus în lei. Se ia cel în moneda documentului — altfel o factură de
 *    1.000 € raportează 1.071 ca fiind euro.
 *
 * Prefixele de namespace (`cbc:`, `cac:`) NU sunt garantate — fiecare furnizor
 * își alege ale lui, sau niciunul. De asta se potrivește pe numele local.
 *
 * 🟥 Ce nu se poate citi rămâne `null`. Nu se pune zero și nu se ghicește: un
 * câmp gol se arată ca „date lipsă", iar o sumă inventată arată exact ca una
 * adevărată.
 */

/**
 * Fișierul de factură dintr-o arhivă ANAF, deja descifrat în text.
 *
 * Primește perechi nume → conținut, nu octeți, tocmai ca să nu depindă de
 * biblioteca de dezarhivare. Desfacerea arhivei rămâne treaba apelantului.
 */
export function alegeFacturaDinArhiva(fisiere: Record<string, string>): string | null {
  const candidati = Object.keys(fisiere).filter(
    (n) => n.toLowerCase().endsWith('.xml') && !/semnatura|signature/i.test(n)
  );
  /* Rădăcina se verifică ÎNTOTDEAUNA, chiar când e un singur candidat: la
     mesajele de tip „ERORI FACTURA" arhiva conține un `<header>` cu erori, nu
     o factură. Fără verificare, ar intra în bază nouă câmpuri goale și nimeni
     n-ar ști de ce. */
  for (const n of candidati) {
    if (/<(?:\w+:)?(Invoice|CreditNote)[\s>]/.test(fisiere[n])) return n;
  }
  return null;
}

/**
 * Momentul trimis de ANAF: `202607261030` — an, lună, zi, oră, minut, lipite.
 *
 * Postgres refuză șirul așa cum vine (`22008: timestamp out of range`), deci
 * ORICE mesaj pica la scriere. Probat.
 *
 * Se întoarce cu numele zonei, nu cu un decalaj scris de mână: ANAF dă ora
 * României, iar România mută ceasul de două ori pe an. Cu „+02:00" fix,
 * facturile de dimineață ar sări cu o zi jumătate de an. Postgres știe singur
 * când e ora de vară dacă îi dai `Europe/Bucharest`.
 *
 * Ce nu se potrivește cu tiparul iese `null` — nu se ghicește o dată.
 */
export function momentulAnaf(brut: unknown): string | null {
  const t = typeof brut === 'string' ? brut.trim() : '';
  const m = t.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (!m) return null;
  const [, an, luna, zi, ora, minut] = m;
  return `${an}-${luna}-${zi} ${ora}:${minut}:00 Europe/Bucharest`;
}

/** Conținutul unei etichete, indiferent de prefixul de namespace. */
export function eticheta(xml: string, nume: string): string | null {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${nume}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${nume}>`));
  return m ? m[1].trim() : null;
}

/** O secțiune întreagă, ca să nu confundăm furnizorul cu clientul. */
export function sectiune(xml: string, nume: string): string {
  return eticheta(xml, nume) ?? '';
}

export function numarSauNull(text: string | null): number | null {
  if (text == null) return null;
  const n = Number(text.replace(/\s/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Toate aparițiile unei secțiuni, în ordinea din document. */
export function toateSectiunile(xml: string, nume: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${nume}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${nume}>`, 'g');
  return [...xml.matchAll(re)].map((m) => m[1]);
}

/** Câmpurile unei facturi primite. Ce nu se poate citi rămâne `null`. */
export type FacturaPrimitaCitita = {
  supplier_name: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  currency: string | null;
  total_without_vat: number | null;
  vat_total: number | null;
  total_with_vat: number | null;
};

export function citesteFacturaPrimita(xml: string): FacturaPrimitaCitita {
  const furnizor = sectiune(xml, 'AccountingSupplierParty');
  const totaluri = sectiune(xml, 'LegalMonetaryTotal');
  const moneda = eticheta(xml, 'DocumentCurrencyCode');

  /* 🟥 TVA-ul se alege după MONEDĂ, nu după poziție.
   *
   * O factură în valută are DOUĂ blocuri de taxă: al doilea e același TVA spus
   * în lei (BT-111). Cine ia „primul găsit" merge din noroc — ordinea nu e
   * garantată de nimic. Cine ia ultimul scrie lei într-un câmp de euro.
   *
   * Se ia blocul al cărui `currencyID` e chiar moneda documentului. Dacă niciunul
   * nu se potrivește (factură în lei, unde `currencyID` poate lipsi), rămâne
   * primul — acolo nu există ambiguitate, e un singur bloc. */
  const taxe = toateSectiunile(xml, 'TaxTotal');
  const primaTaxa =
    (moneda && taxe.find((t) => new RegExp(`currencyID="${moneda}"`).test(t))) ?? taxe[0] ?? '';

  return {
    // Denumirea legală (BT-27) are întâietate; numele comercial (BT-28) e rezerva.
    supplier_name:
      eticheta(sectiune(furnizor, 'PartyLegalEntity'), 'RegistrationName') ??
      eticheta(sectiune(furnizor, 'PartyName'), 'Name'),
    invoice_number: eticheta(xml, 'ID'),
    invoice_date: eticheta(xml, 'IssueDate'),
    currency: moneda,
    total_without_vat: numarSauNull(eticheta(totaluri, 'TaxExclusiveAmount')),
    vat_total: numarSauNull(eticheta(primaTaxa, 'TaxAmount')),
    total_with_vat: numarSauNull(eticheta(totaluri, 'TaxInclusiveAmount')),
  };
}
