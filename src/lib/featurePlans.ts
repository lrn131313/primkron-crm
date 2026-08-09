// Plan tier gating — typed source of truth.
//
// Mirrored in DB via migration 20260519120200_plan_gating_seed_features.sql.
// Drift checker (Slice 10) keeps the two in sync.
//
// Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md

export type FeatureKey =
  | 'module.test_drive'
  | 'module.documents'
  | 'module.tasks'
  | 'module.messages'
  | 'module.sales'
  | 'module.service'
  | 'module.invoices'
  | 'module.integrations';

export type PlanCode = 'basic' | 'premium' | 'enterprise';

const premiumExtras: FeatureKey[] = [
  'module.test_drive',
  'module.documents',
  'module.tasks',
  'module.messages',
  'module.sales',
];

// 🟥 `module.service` stă AICI, nu în `premiumExtras`.
//
// Pe 7 aug 2026 s-a schimbat doar eticheta de mai jos (`minPlan: 'Platinum'`),
// nu şi lista care dă efectiv accesul. Rezultatul: ecranul scria „Platinum",
// iar poarta deschidea pentru Gold. Reparat 9 aug, după ce owner-ul a
// confirmat a doua oară: **Service e doar pe Platinum**, cum scrie şi pe
// primkron.ro/planuri.
//
// Eticheta e ce PROMIŢI, lista e ce DAI. Când se schimbă una, se schimbă
// amândouă — testul de mai jos le ţine legate.
const enterpriseExtras: FeatureKey[] = ['module.service', 'module.invoices', 'module.integrations'];

export const PLAN_FEATURES: Record<PlanCode, readonly FeatureKey[]> = {
  basic: [],
  premium: premiumExtras,
  enterprise: [...premiumExtras, ...enterpriseExtras],
};

export const FEATURE_LABELS: Record<
  FeatureKey,
  { title: string; description: string; minPlan: 'Gold' | 'Platinum' }
> = {
  'module.test_drive': {
    title: 'Test Drive',
    description: 'Programare și gestionare test drive-uri.',
    minPlan: 'Gold',
  },
  'module.documents': {
    title: 'Documente',
    description: 'Generare contracte cu semnătură electronică.',
    minPlan: 'Gold',
  },
  'module.tasks': {
    title: 'Sarcini',
    description: 'Organizează echipa cu sarcini, atribuire pe agent și termene-limită.',
    minPlan: 'Gold',
  },
  'module.messages': {
    title: 'Mesaje',
    description: 'Chat intern între membrii dealership-ului.',
    minPlan: 'Gold',
  },
  'module.sales': {
    title: 'Vânzări',
    description: 'Închide vânzări, gestionează ciclul complet.',
    minPlan: 'Gold',
  },
  'module.service': {
    // Platinum din 7 aug 2026 (decizie owner). Era 'Gold' și aici, și în
    // `subscription_plans.features` din bază — dar Service e vândut ca Platinum,
    // deci dealerii Gold îl primeau fără să fi plătit pentru el.
    // Impact măsurat la schimbare: 1 abonat Gold, 0 comenzi de service.
    title: 'Service',
    description: 'Atelier auto: comenzi, piese, status.',
    minPlan: 'Platinum',
  },
  'module.invoices': {
    title: 'Facturi',
    description: 'Emitere și gestionare facturi fiscale.',
    minPlan: 'Platinum',
  },
  'module.integrations': {
    title: 'Integrări',
    description: 'Conectare cu servicii externe.',
    minPlan: 'Platinum',
  },
};

export function planGrantsFeature(plan: PlanCode | null | undefined, key: FeatureKey): boolean {
  if (!plan) return false;
  return PLAN_FEATURES[plan].includes(key);
}
