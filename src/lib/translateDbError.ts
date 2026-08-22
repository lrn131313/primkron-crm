import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';

/**
 * Translate common English DB trigger/constraint error messages to Romanian
 * AND wrap our own Romanian-but-terse trigger errors with a friendlier
 * suggestion of what the user should do next. Returns the original
 * message if no translation is found.
 */
// Order matters: more specific constraint names MUST come before the generic
// "duplicate key" fallback. Iteration uses insertion order.
const ERROR_MAP: Record<string, string> = {
  'PDI not completed': 'PDI (inspecția pre-livrare) nu este finalizată',
  'Detailing not completed': 'Detailing-ul nu este finalizat',
  'RCA not issued': 'RCA nu a fost emisă',
  'Invoice not issued': 'Factura nu a fost emisă',
  'Plates not done': 'Numerele nu au fost înmatriculate',
  'Handover not signed': 'Procesul verbal nu a fost semnat',
  'Payment not complete': 'Plata nu este completă',
  idx_sales_unique_active_car:
    'Această mașină are deja o vânzare activă pentru alt client. Anulează sau finalizează vânzarea existentă înainte de a marca acest deal drept câștigat.',
  // Task 17: partial unique index contracts_parent_annex_uniq — one active
  // annex per (parent, document_type). MUST precede the generic duplicate
  // entry below (insertion-order matching, see comment above ERROR_MAP).
  contracts_parent_annex_uniq: 'Există deja o anexă de acest tip pentru contractul selectat.',
  // Owner, 9 aug 2026: „de acum nu se va mai putea." O anexă e o bucată dintr-un
  // contract și își ia numărul de pe el. MUST precede the generic check-constraint
  // entry below (insertion-order matching).
  contracts_anexa_cere_parinte:
    'Anexa are nevoie de un contract cadru. Alege contractul de care se leagă sau creează-l întâi.',
  // ── Rândul dispărut sub mâna omului ──────────────────────────────────────
  //
  // 🟥 Funcţiile din bază ridică astea în ENGLEZĂ, iar ecranul le arăta ca
  // atare: „Car not found", „Sale not found". Se întâmplă des şi legitim — doi
  // oameni pe acelaşi CRM, unul şterge, celălalt încă are rândul pe ecran.
  //
  // Merg ÎNAINTEA lui „Unauthorized", altfel „Service order not found" ar fi
  // prins de altceva (potrivirea e pe `includes`, în ordinea scrisă aici).
  'Test drive not found or access denied': 'Test drive-ul nu mai există.',
  'Test drive not found': 'Test drive-ul nu mai există.',
  'Reservation not found or already released': 'Rezervarea nu mai există sau a fost deja ridicată.',
  'Waitlist entry not found or already processed': 'Cererea din listă a fost deja rezolvată.',
  'Car not found': 'Mașina nu mai există — poate a șters-o altcineva între timp.',
  'Customer not found': 'Clientul nu mai există — poate l-a șters altcineva între timp.',
  'customer not found': 'Clientul nu mai există — poate l-a șters altcineva între timp.',
  'Sale not found': 'Vânzarea nu mai există — poate a șters-o altcineva între timp.',
  'sale not found': 'Vânzarea nu mai există — poate a șters-o altcineva între timp.',
  'Service order not found': 'Comanda de service nu mai există — poate a șters-o altcineva.',
  'service order not found': 'Comanda de service nu mai există — poate a șters-o altcineva.',
  'Task not found': 'Sarcina nu mai există — poate a șters-o altcineva între timp.',
  // `get_lead_delete_blockers` — fereastra de ştergere a lead-ului întreabă
  // baza ce-l ţine pe loc. Dacă lead-ul a plecat între timp, sau linkul duce
  // spre lead-ul altei firme, întrebarea pică şi anunţul roşu scria, în
  // engleză, „lead not found". Găsit de `scripts/verifica-mesajele-in-engleza.py`.
  'lead not found': 'Lead-ul nu mai există — poate l-a șters altcineva între timp.',
  'Message not found': 'Mesajul nu mai există — poate l-a șters altcineva între timp.',
  'invoice not found': 'Factura nu mai există — poate a șters-o altcineva între timp.',
  'upload not found': 'Fișierul încărcat nu mai există.',
  'Image not found': 'Poza nu mai există.',
  'session not found': 'Sesiunea nu mai există — probabil a fost deja închisă.',
  dealership_not_found: 'Firma nu mai există.',
  member_not_found: 'Persoana nu mai există în echipă.',
  'no user with email': 'Nu există niciun cont cu adresa asta.',
  TD_NOT_FOUND: 'Test drive-ul nu mai există.',

  // ── Uşi închise ───────────────────────────────────────────────────────────
  //
  // De la cea mai precisă la cea mai largă. `Unauthorized`, `unauthorized`,
  // `Not authorized` şi `forbidden` prind tot ce începe aşa, deci fiecare
  // trebuie ULTIMUL din grupul lui.
  'Cross-tenant access denied': 'Înregistrarea nu e a firmei tale.',
  'Access denied: you are not assigned to this task':
    'Sarcina nu e a ta. Doar cine e pus pe ea o poate închide.',
  'Access denied: caller does not belong to dealership': 'Nu ești în firma asta.',
  'Not authorized for this dealership': 'Nu ai drepturi în firma asta.',
  'Not authorized to delete this message': 'Poți șterge doar mesajele tale.',
  'Not authorized to edit this message': 'Poți schimba doar mesajele tale.',
  'Not authorized to update this task': 'Nu poți schimba sarcina asta.',
  'Not authorized to modify assignees': 'Doar patronul poate schimba cine e pus pe sarcină.',
  'Not authorized: user has no dealership': 'Contul tău nu e legat de nicio firmă.',
  'Unauthorized: user does not belong to this dealership': 'Nu ești în firma asta.',
  'Unauthorized: user does not belong to dealership': 'Nu ești în firma asta.',
  'Unauthorized: no dealership profile': 'Contul tău nu e legat de nicio firmă.',
  'Unauthorized: no dealership': 'Contul tău nu e legat de nicio firmă.',
  'Unauthorized: no auth.uid()': 'Te-ai deconectat. Intră din nou în cont.',
  'User is not associated with any dealership': 'Contul tău nu e legat de nicio firmă.',
  'User not associated with a dealership': 'Contul tău nu e legat de nicio firmă.',
  'User has no dealership': 'Contul tău nu e legat de nicio firmă.',
  'Caller not in specified dealership': 'Nu ești în firma asta.',
  'User not in same dealership': 'Persoana nu e în firma ta.',
  'All assignees must belong to the same dealership':
    'Toți cei puși pe sarcină trebuie să fie din firma ta.',
  'Image does not belong to this car': 'Poza nu e a mașinii ăsteia.',
  'Not a member of this channel': 'Nu ești în discuția asta.',
  'Only owner can post in announcements': 'Doar patronul poate scrie la anunțuri.',
  'Only owners can save objectives': 'Doar patronul poate salva obiectivele.',
  'Only owners can set targets': 'Doar patronul poate pune ținte.',
  'Only owners can update settings': 'Doar patronul poate schimba setările.',
  'Only owners can view agent targets': 'Doar patronul vede țintele agenților.',
  'Only owners can view targets': 'Doar patronul vede țintele.',
  'Only administrators can approve financial security status':
    'Doar patronul poate confirma că banii sunt asigurați.',
  'only the Primkron founder': 'Doar fondatorul Primkron poate face asta.',
  'cannot revoke saas_admin from self': 'Nu-ți poți lua singur drepturile de administrator.',
  'cannot revoke saas_admin from the founder': 'Fondatorului Primkron nu i se pot lua drepturile.',
  'Not authenticated': 'Te-ai deconectat. Intră din nou în cont.',
  'Authentication required': 'Te-ai deconectat. Intră din nou în cont.',
  'authentication required': 'Te-ai deconectat. Intră din nou în cont.',
  'Access denied': 'Nu ai dreptul la acțiunea asta.',
  'Not authorized': 'Nu ai dreptul la acțiunea asta.',
  not_authorized: 'Nu ai dreptul la acțiunea asta.',
  Unauthorized: 'Nu ai dreptul la acțiunea asta.',
  unauthorized: 'Nu ai dreptul la acțiunea asta.',
  forbidden: 'Nu ai dreptul la acțiunea asta.',
  TD_UNAUTHENTICATED: 'Te-ai deconectat. Intră din nou în cont.',
  TD_FORBIDDEN: 'Nu ai dreptul la acțiunea asta.',

  // ── Maşină, rezervare, test drive ─────────────────────────────────────────
  TD_ACTIVE_CAR_CONFLICT: 'Mașina are deja un test drive activ.',
  TD_CAR_REQUIRED: 'Alege o mașină pentru test drive.',
  TD_CAR_SOLD: 'Mașina e vândută — nu se mai poate face test drive cu ea.',
  'Car is currently in use': 'Mașina e plecată la alt test drive.',
  'Can only reschedule a scheduled': 'Se poate muta doar un test drive programat.',
  'Cannot reserve a sold car': 'Mașina e vândută — nu se mai poate rezerva.',
  'Car cannot be reserved in status': 'Mașina nu poate fi rezervată în starea asta.',
  'Car is not currently reserved': 'Mașina nu e rezervată.',
  'Cannot promote: car is sold': 'Mașina e vândută — nu mai are cine s-o preia din listă.',

  // ── Mesaje de echipă ──────────────────────────────────────────────────────
  'Content must be between 1 and 4000 characters':
    'Mesajul trebuie să aibă între 1 și 4000 de caractere.',
  'Message too long': 'Mesajul e prea lung — maximum 4000 de caractere.',
  'Message content or attachment required': 'Scrie ceva sau atașează un fișier.',
  'Reply target invalid': 'Mesajul la care răspunzi nu mai există.',
  'Idempotency conflict': 'Mesajul a plecat deja o dată. Reîncarcă discuția.',

  // ── Rest ──────────────────────────────────────────────────────────────────
  'Subscription inactive': 'Abonamentul firmei nu e activ.',
  'At least one assignee is required': 'Pune cel puțin o persoană pe sarcină.',
  'No task IDs provided': 'Nu ai ales nicio sarcină.',
  'Invalid status: must be completed or cancelled': 'Sarcina se poate doar închide sau anula.',
  'Invalid status:': 'Stare necunoscută.',

  // ── Declanşatoare: nu le cheamă niciun ecran, dar se aprind la scrierile din
  //    browser, deci textul lor ajunge tot sub ochii omului. ────────────────
  'Conflict: sale was modified by another user':
    'Altcineva a schimbat vânzarea între timp. Reîncarcă pagina și încearcă din nou.',
  'Cannot reduce payments below full amount on a delivered sale':
    'Mașina e livrată — plățile nu mai pot scădea sub prețul întreg.',
  'Cannot change sale_id on an existing payment':
    'Plata rămâne pe vânzarea pe care a fost făcută. Șterge-o și fă alta.',
  'cost_at_signing is immutable once set':
    'Costul de la semnare s-a scris o dată și nu se mai schimbă.',
  'comparison_shares.car_ids must reference live cars':
    'Una dintre mașinile din comparație nu mai există.',
  // Generică, DUPĂ cele de mai sus: prinde toate coloanele îngheţate
  // (`notifications.*`, `dealership_id`, `test_drives.*`).
  'is immutable': 'Câmpul ăsta nu se mai poate schimba după ce a fost scris.',
  'car_id does not belong to this dealership': 'Mașina nu e a firmei tale.',
  'mechanic_id does not belong to this dealership': 'Mecanicul nu e al firmei tale.',
  'Agent does not belong to this dealership': 'Agentul nu e al firmei tale.',
  'service order id is required': 'Lipsește comanda de service.',
  'order id is required': 'Lipsește comanda.',
  'id and status are required': 'Lipsește comanda sau starea nouă.',
  'dealership_id is required': 'Lipsește firma.',
  'status must be changed via change_service_status RPC':
    'Statusul comenzii se schimbă din butonul de status, nu din formular.',
  'invoice has blockers': 'Factura nu se poate șterge — vezi ce o ține.',
  'notes required for rejection': 'Scrie motivul respingerii.',
  rate_limit_exceeded: 'Prea multe cereri într-un timp scurt. Mai încearcă peste un minut.',
  'Invalid customer_type': 'Tip de client necunoscut.',
  'Invalid note_type': 'Tip de notă necunoscut.',
  'Invalid reservation type': 'Tip de rezervare necunoscut.',
  'Invalid period': 'Perioadă necunoscută.',
  'sale_action invalid': 'Acțiune necunoscută pe vânzare.',
  'p_action_type must be': 'Tipul acțiunii lipsește sau e prea lung.',
  'p_entity_type must be': 'Tipul înregistrării lipsește sau e prea lung.',

  'duplicate key value violates unique constraint': 'Înregistrare duplicată — verificați datele',
  'violates foreign key constraint': 'Nu se poate șterge — există înregistrări asociate',
  'violates check constraint': 'Valoare invalidă — verificați câmpurile',
  'null value in column': 'Câmp obligatoriu lipsă',
};

/**
 * Map of (OLD → NEW) status pairs to a hint about the canonical exit path
 * for that contract. Surfaced when the contracts state-machine trigger
 * raises 42501 ("Tranziție status invalidă").
 */
// NOTE 2026-07-02: contract duplication (inclusiv „Duplică ca ciornă") was
// removed from the UI — the hints below point at creating a new document
// from the form instead.
const CONTRACT_TRANSITION_HINTS: Record<string, string> = {
  // Reactivation paths
  'cancelled→draft': 'Documentul anulat nu poate fi reactivat. Creează un document nou.',
  'cancelled→generated': 'Documentul anulat nu poate fi reactivat. Creează un document nou.',
  'cancelled→trimis': 'Documentul anulat nu poate fi retrimis. Creează un document nou.',
  'reziliat→draft': 'Documentul reziliat nu poate fi reactivat. Creează un document nou.',
  'reziliat→generated': 'Documentul reziliat nu poate fi reactivat. Creează un document nou.',
  'reziliat→trimis': 'Documentul reziliat nu poate fi retrimis. Creează un document nou.',
  // trimis → backwards
  'trimis→draft':
    'Documentul trimis nu mai poate reveni la ciornă. Anulează contractul și creează un document nou.',
  'trimis→generated':
    'Documentul trimis nu mai poate reveni la „generat". Anulează contractul și pornește unul nou.',
};

export interface FeatureGateError {
  featureKey: FeatureKey;
  minPlan: 'Gold' | 'Platinum';
  message: string;
}

const VALID_FEATURE_KEYS: ReadonlySet<FeatureKey> = new Set(
  Object.keys(FEATURE_LABELS) as FeatureKey[]
);

function isFeatureKey(value: unknown): value is FeatureKey {
  return typeof value === 'string' && VALID_FEATURE_KEYS.has(value as FeatureKey);
}

/**
 * Detect a feature_not_in_plan exception raised by Slice 6 RPC guards.
 *
 * Slice 6 RPCs raise `RAISE EXCEPTION 'feature_not_in_plan' USING ERRCODE='42501', HINT='module.<key>'`.
 * Supabase JS surfaces this as `{ code: '42501', message: 'feature_not_in_plan', hint: 'module.<key>' }`.
 *
 * Returns `null` when the input is not a feature-gate error so callers can
 * fall through to the regular `translateDbError(error.message)` path.
 */
export function parseFeatureGateError(error: unknown): FeatureGateError | null {
  if (!error || typeof error !== 'object') return null;
  const err = error as { message?: unknown; hint?: unknown };
  if (typeof err.message !== 'string' || !err.message.includes('feature_not_in_plan')) {
    return null;
  }
  if (!isFeatureKey(err.hint)) return null;

  const label = FEATURE_LABELS[err.hint];
  return {
    featureKey: err.hint,
    minPlan: label.minPlan,
    message: `Această acțiune necesită planul ${label.minPlan}. Vezi planurile →`,
  };
}

/**
 * Indicii care sunt SEMNALE PENTRU COD, nu texte pentru om.
 *
 * Baza foloseşte `HINT` în două feluri: fie o propoziţie de citit („Anulează
 * factura sau emite un storno."), fie o etichetă pe care o citeşte codul ca să
 * ştie ce fereastră să deschidă. A doua categorie n-are ce căuta pe ecran.
 */
const INDICII_TEHNICE = [
  /^module\./, // poarta de plan — se traduce separat, cu numele planului
  'ANAF_INVOICE_ACTIVE',
  'BLOCKED_BY_INVOICES',
  'SERVICE_STATUS_DIRECT_UPDATE_BLOCKED',
];

const esteIndiciuTehnic = (indiciu: string): boolean =>
  INDICII_TEHNICE.some((t) => (typeof t === 'string' ? indiciu === t : t.test(indiciu)));

export interface EroareDeLaBaza {
  /** Prima propoziţie, cea din anunţ. */
  titlu: string;
  /** Ce să faci mai departe — sau, dacă baza n-a dat sfat, CINE ţine rândul. */
  descriere?: string;
}

/**
 * Tot ce a spus baza, nu doar prima propoziţie.
 *
 * ## Ce se vedea
 *
 * 🟥 Un dealer pe un plan fără modulul respectiv apăsa „Șterge" și primea pe
 * ecran, în engleză: **`feature_not_in_plan`**. Douăzeci de funcții din bază
 * ridică exact șirul ăsta — ștergeri, schimbări de status la vânzări și service,
 * sarcini, contracte, facturi, mesaje de echipă.
 *
 * Traducerea exista deja, scrisă și testată: `parseFeatureGateError`, care o
 * întoarce ca „Această acțiune necesită planul Platinum." **Și n-o chema
 * nimeni** — funcție exportată, 13 teste, zero apelanți în producție. Un paznic
 * angajat, cu uniformă, care n-a fost pus niciodată de tură.
 *
 * ## Al doilea lucru pierdut
 *
 * Când ștergerea e oprită de altceva, baza trimite TREI lucruri: `message`
 * („Clientul are 3 înregistrări asociate"), `hint` (ce să faci) și `detail` —
 * lista întreagă, cu numele fiecărui blocaj și adresa lui. Ecranele citeau doar
 * `message`. Omul afla că sunt trei, nu și care.
 *
 * E ca un bilet de la mecanic pe care scrie „mașina are 3 probleme" și atât.
 * Adevărata hârtie, cu ce anume, rămâne în sertar.
 */
export function mesajDeEroareDeLaBaza(error: unknown, deRezerva: string): EroareDeLaBaza {
  if (!error || typeof error !== 'object') {
    return { titlu: typeof error === 'string' && error ? error : deRezerva };
  }

  // Poarta de plan ÎNTÂI: altfel „feature_not_in_plan" scapă pe ecran ca atare.
  const poarta = parseFeatureGateError(error);
  if (poarta) return { titlu: poarta.message };

  const err = error as { message?: unknown; hint?: unknown; details?: unknown; code?: unknown };

  const titlu =
    typeof err.message === 'string' && err.message ? translateDbError(err.message) : deRezerva;

  const sfat =
    typeof err.hint === 'string' && err.hint && !esteIndiciuTehnic(err.hint) ? err.hint : undefined;

  return { titlu, descriere: sfat ?? numeleBlocajelor(err.code, err.details) };
}

/**
 * Cine ţine rândul, pe nume, din `DETAIL`.
 *
 * Fereastra de dinaintea ştergerii arată deja lista întreagă, cu linkuri, şi
 * ţine butonul stins — deci aici ajungem doar când baza refuză o ştergere pe
 * care ecranul o credea liberă. Se întâmplă când altcineva a mai adăugat ceva
 * între clipa în care s-a desenat fereastra şi clipa apăsării. Rar, dar atunci
 * „există înregistrări asociate" nu-i spune omului NIMIC despre ce s-a schimbat.
 */
function numeleBlocajelor(code: unknown, details: unknown): string | undefined {
  if (code !== '23503' || typeof details !== 'string') return undefined;
  const text = details.trim();
  if (!text.startsWith('[')) return undefined;

  let lista: unknown;
  try {
    lista = JSON.parse(text);
  } catch {
    // `DETAIL` nu e mereu JSON — la o cheie străină nativă e text englezesc.
    // Nu e o defecţiune, doar n-avem ce afişa. Titlul rămâne.
    return undefined;
  }
  if (!Array.isArray(lista)) return undefined;

  const nume = lista
    .map((b) => (b && typeof b === 'object' ? (b as { label?: unknown }).label : undefined))
    .filter((l): l is string => typeof l === 'string' && l !== '');

  return nume.length > 0 ? nume.join(' · ') : undefined;
}

export function translateDbError(msg: string): string {
  // Match `Tranziție status invalidă: X → Y.` and replace with a path hint.
  // `change_service_status` ridică ACEEAŞI idee în engleză („Invalid status
  // transition: X → Y"), iar ecranul o arăta ca atare — de aia intră şi ea aici.
  const m = msg.match(
    /(?:Tranziție status invalidă|Invalid status transition):\s*(\w+)\s*→\s*(\w+)/
  );
  if (m) {
    const key = `${m[1]}→${m[2]}`;
    const hint = CONTRACT_TRANSITION_HINTS[key];
    if (hint) return hint;
    // No specific hint — keep the literal pair but rephrase.
    return `Nu se poate trece de la „${m[1]}" la „${m[2]}". Folosește „Acțiuni" sau dropdown-ul de status pentru opțiunile valide.`;
  }
  for (const [en, ro] of Object.entries(ERROR_MAP)) {
    if (msg.includes(en)) return ro;
  }
  return msg;
}
