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
  'Car not found': 'Mașina nu mai există — poate a șters-o altcineva între timp.',
  'Customer not found': 'Clientul nu mai există — poate l-a șters altcineva între timp.',
  'Sale not found': 'Vânzarea nu mai există — poate a șters-o altcineva între timp.',
  'Service order not found': 'Comanda de service nu mai există — poate a șters-o altcineva.',
  'Task not found': 'Sarcina nu mai există — poate a șters-o altcineva între timp.',
  'Message not found': 'Mesajul nu mai există — poate l-a șters altcineva între timp.',
  'invoice not found': 'Factura nu mai există — poate a șters-o altcineva între timp.',
  'upload not found': 'Fișierul încărcat nu mai există.',

  // ── Uşi închise ───────────────────────────────────────────────────────────
  //
  // De la cea mai precisă la cea mai largă: `Unauthorized` prinde tot ce începe
  // aşa, deci trebuie ULTIMUL din grup.
  'Cross-tenant access denied': 'Înregistrarea nu e a firmei tale.',
  'Access denied: you are not assigned to this task':
    'Sarcina nu e a ta. Doar cine e pus pe ea o poate închide.',
  'Access denied: caller does not belong to dealership': 'Nu ești în firma asta.',
  'Not authorized for this dealership': 'Nu ai drepturi în firma asta.',
  'Unauthorized: user does not belong to this dealership': 'Nu ești în firma asta.',
  'Unauthorized: user does not belong to dealership': 'Nu ești în firma asta.',
  'Unauthorized: no dealership profile': 'Contul tău nu e legat de nicio firmă.',
  'Unauthorized: no dealership': 'Contul tău nu e legat de nicio firmă.',
  'Unauthorized: no auth.uid()': 'Te-ai deconectat. Intră din nou în cont.',
  'User has no dealership': 'Contul tău nu e legat de nicio firmă.',
  'Not authenticated': 'Te-ai deconectat. Intră din nou în cont.',
  'authentication required': 'Te-ai deconectat. Intră din nou în cont.',
  'Access denied': 'Nu ai dreptul la acțiunea asta.',
  Unauthorized: 'Nu ai dreptul la acțiunea asta.',

  // ── Semnale de test drive, scrise ca etichete pentru cod ──────────────────
  TD_UNAUTHENTICATED: 'Te-ai deconectat. Intră din nou în cont.',
  TD_FORBIDDEN: 'Nu ai dreptul la acțiunea asta.',

  // ── Rest ──────────────────────────────────────────────────────────────────
  'Subscription inactive': 'Abonamentul firmei nu e activ.',
  'At least one assignee is required': 'Pune cel puțin o persoană pe sarcină.',
  'car_id does not belong to this dealership': 'Mașina nu e a firmei tale.',
  'mechanic_id does not belong to this dealership': 'Mecanicul nu e al firmei tale.',
  'Agent does not belong to this dealership': 'Agentul nu e al firmei tale.',
  'service order id is required': 'Lipsește comanda de service.',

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
