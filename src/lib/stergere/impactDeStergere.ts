/**
 * Ce scrie fereastra „ce se pierde dacă ștergi".
 *
 * ## De ce există
 *
 * 🟥 Fiecare fereastră de ștergere își scria DE MÂNĂ lista de arătat, iar
 * lista rămăsese în urmă. Măsurat pe 16 aug 2026, Cupra Formentor VZ5
 * (#STK-2025-010): baza număra 17 lucruri atinse, fereastra arăta **unul** —
 * „1 imagine". Nu spunea nimic despre cele 11 test drive-uri care se ȘTERG cu
 * mașina, nici despre lead-ul și cele 4 sarcini care rămân fără ea.
 *
 * Comparație: e ca lista de bagaje de pe ușa dubei. Dacă pui o cutie nouă în
 * dubă și nu treci nimic pe listă, la descărcare nimeni nu observă că lipsește.
 *
 * ## Regula de aici
 *
 * Nu mai alege ecranul ce arată. Arată TOT ce întoarce baza. Un contor nou
 * apare singur în fereastră, fără să umble nimeni prin ecrane.
 *
 * O cheie fără traducere se arată cu numele ei brut, urât, în engleză — nu
 * dispare. Urât se vede și se repară; tăcut nu se vede niciodată. Ăsta e
 * întregul rost al fișierului.
 *
 * ## Cele două grupe
 *
 * Numele cheii spune în care grupă intră: `_unlinked` la coadă înseamnă
 * „rândul rămâne, dar rupe legătura"; orice altceva înseamnă „rândul moare".
 * Convenția e ținută de partea de bază (`get_*_delete_impact`) și păzită de
 * `scripts/verifica-ce-pierzi-la-stergere.py`.
 */

/**
 * Ce întoarce `get_*_delete_impact`, aşa cum vine.
 *
 * Dinadins netipizat pe câmpuri: forma o dictează BAZA. Un tip scris de mână
 * aici ar fi a patra copie a aceleiaşi liste şi ar rămâne în urmă ca celelalte.
 */
export type ImpactDeStergereBrut = Record<string, unknown>;

export interface RandDeImpact {
  cheie: string;
  eticheta: string;
  numar: number;
}

export interface ImpactImpartit {
  /** Rânduri care mor odată cu părintele. */
  seSterg: RandDeImpact[];
  /** Rânduri care rămân, dar rămân și fără legătură. */
  pierdLegatura: RandDeImpact[];
}

/**
 * Chei care NU sunt numere de arătat omului: stări, nume, numere de blocaj.
 * Blocajele au ecranul lor (`DeleteBlockersList`), scos din altă funcție.
 */
const NU_SE_ARATA = new Set([
  'can_delete',
  'order_number',
  'blocking_sales',
  'blocking_service_orders',
  'blocking_invoices',
  // 🟥 Grupul îmbucat `blockers: { … }` din impactul comenzii de service se
  // desfăcea singur şi ajungea în lista „vor fi şterse" — adică fereastra
  // spunea că se şterg 2 facturi, când de fapt ele OPRESC ştergerea. Exact
  // pe dos. Prins de test la prima rulare.
  'blockers',
]);

/**
 * Traducerile, la singular şi la plural. O cheie nouă fără linie aici se arată
 * brut, nu dispare.
 *
 * 🟥 Nu figurează `reservations`, `invoices_unlinked`,
 * `alerte_inchise_unlinked`, `tasks_inactive` şi `tasks`, fiindcă din 22 aug
 * 2026 nicio funcţie din bază nu le mai întoarce. Cele două cu sarcini au ieşit
 * odată cu hotărârea ownerului „nimic nu dispare, nici finalizat, nici anulat":
 * sarcina nu mai pleacă singură nici cu clientul, nici cu mașina, nici cu
 * VÂNZAREA — te opreşte, şi o scoţi tu. Deci n-are ce promite la „se şterg".
 * Celelalte: primele două numărau chiar rândurile care OPRESC ştergerea
 * (rezervarea activă, factura), iar a treia a rămas în urmă după ce bifele de
 * alertă au început să plece odată cu clientul. O etichetă fără stăpân e o
 * promisiune că rubrica există.
 */
export const ETICHETE: Record<string, [string, string]> = {
  // se șterg
  documents: ['document', 'documente'],
  notes: ['notă', 'note'],
  images: ['imagine', 'imagini'],
  past_reservations: ['rezervare trecută', 'rezervări trecute'],
  reservations_past: ['rezervare trecută', 'rezervări trecute'],
  price_history: ['istoric de preț', 'istoricuri de preț'],
  shares: ['partajare', 'partajări'],
  test_drives_inactive: ['test drive închis', 'test drive-uri închise'],
  communication_logs: ['log de comunicare', 'log-uri de comunicare'],
  payments: ['plată', 'plăți'],
  alerte_inchise: ['alertă ITP/RCA închisă', 'alerte ITP/RCA închise'],
  pipeline_deals: ['lead din pipeline', 'lead-uri din pipeline'],
  status_transitions: ['pas din istoricul vânzării', 'pași din istoricul vânzării'],
  items: ['lucrare', 'lucrări'],
  parts: ['piesă', 'piese'],
  photos: ['fotografie', 'fotografii'],
  activity_entries: ['intrare în jurnalul de activitate', 'intrări în jurnalul de activitate'],

  // își pierd legătura
  contracts_unlinked: ['contract', 'contracte'],
  pipeline_unlinked: ['lead din pipeline', 'lead-uri din pipeline'],
  received_invoices_unlinked: ['factură primită', 'facturi primite'],
  customer_documents_unlinked: ['document de client', 'documente de client'],
  activity_unlinked: ['intrare în jurnalul de activitate', 'intrări în jurnalul de activitate'],
};

/**
 * Acordul românesc, care are TREI forme, nu două.
 *
 * „1 imagine", „11 imagini", „21 DE imagini". Particula „de" apare când
 * ultimele două cifre sunt 00 sau între 20 și 99 — de-aia „101 imagini" (fără
 * „de"), dar „120 de imagini".
 *
 * 🟥 Ferestrele scriau „1 imagini" şi „1 partajări". Un detaliu mic, dar e
 * primul lucru care se vede într-un ecran care spune „şterg definitiv".
 */
export function formaPotrivita(numar: number, singular: string, plural: string): string {
  if (numar === 1) return singular;
  const ultimeleDoua = numar % 100;
  const cuDe = ultimeleDoua === 0 || ultimeleDoua >= 20;
  return cuDe ? `de ${plural}` : plural;
}

/**
 * Împarte ce a întors baza în cele două liste de arătat.
 *
 * Sare peste zerouri (n-are rost „0 note"), peste ce nu e număr, și peste
 * cheile din `NU_SE_ARATA`. Grupurile îmbucate — cum întoarce
 * `get_service_order_delete_impact`, cu `cascade` / `set_null` înăuntru — se
 * desfac singure.
 */
export function randuriDeImpact(impact: unknown): ImpactImpartit {
  const seSterg: RandDeImpact[] = [];
  const pierdLegatura: RandDeImpact[] = [];

  const adauga = (cheie: string, valoare: unknown, fortatPierdLegatura = false) => {
    if (NU_SE_ARATA.has(cheie)) return;

    // Grup îmbucat: `set_null: { ... }` sau `cascade: { ... }`.
    if (valoare && typeof valoare === 'object' && !Array.isArray(valoare)) {
      const pierde = cheie === 'set_null';
      for (const [k, v] of Object.entries(valoare as Record<string, unknown>)) {
        adauga(k, v, pierde);
      }
      return;
    }

    if (typeof valoare !== 'number' || !Number.isFinite(valoare) || valoare <= 0) return;

    const [singular, plural] = ETICHETE[cheie] ?? [cheie, cheie];
    const rand: RandDeImpact = {
      cheie,
      eticheta: formaPotrivita(valoare, singular, plural),
      numar: valoare,
    };
    if (fortatPierdLegatura || cheie.endsWith('_unlinked')) {
      pierdLegatura.push(rand);
    } else {
      seSterg.push(rand);
    }
  };

  if (impact && typeof impact === 'object') {
    for (const [cheie, valoare] of Object.entries(impact as Record<string, unknown>)) {
      adauga(cheie, valoare);
    }
  }

  return { seSterg, pierdLegatura };
}
