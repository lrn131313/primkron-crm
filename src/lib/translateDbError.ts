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

export function translateDbError(msg: string): string {
  // Match `Tranziție status invalidă: X → Y.` and replace with a path hint.
  const m = msg.match(/Tranziție status invalidă:\s*(\w+)\s*→\s*(\w+)/);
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
