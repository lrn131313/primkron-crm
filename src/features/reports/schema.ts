/**
 * Reports module schema — single source of truth for filter shape, per-tab
 * filter capability, and per-role tab visibility.
 */

export type FilterKind = 'date' | 'agent' | 'brand';

export interface ReportFilters {
  from: Date | null;
  to: Date | null;
  agentIds: string[];
  brands: string[];
}

export const EMPTY_FILTERS: ReportFilters = {
  from: null,
  to: null,
  agentIds: [],
  brands: [],
};

export type ReportTabId =
  | 'acasa'
  | 'inventory'
  | 'service'
  | 'leads'
  | 'sales'
  | 'sales-detail'
  | 'agents'
  | 'pipeline'
  | 'financial'
  | 'intrastat'
  | 'dashboard';

export type ReportTabGroup = 'Acasă' | 'Operațional' | 'Comercial' | 'Financiar & Strategic';

export interface ReportTabConfig {
  id: ReportTabId;
  label: string;
  /** Optional override shown to agent role — e.g. "Performanța mea" for `agents`. */
  agentLabel?: string;
  group: ReportTabGroup;
  supportedFilters: readonly FilterKind[];
}

export const REPORT_TABS: readonly ReportTabConfig[] = [
  {
    id: 'acasa',
    label: 'Acasă',
    group: 'Acasă',
    supportedFilters: [],
  },
  {
    id: 'inventory',
    label: 'Inventar',
    group: 'Operațional',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'service',
    label: 'Service',
    group: 'Operațional',
    supportedFilters: ['date', 'agent'],
  },
  {
    id: 'leads',
    label: 'Lead-uri',
    group: 'Operațional',
    supportedFilters: ['date', 'agent'],
  },
  {
    id: 'sales',
    label: 'Vânzări & Agenți',
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'sales-detail',
    label: 'Rapoarte vânzări',
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'agents',
    label: 'Agenți',
    agentLabel: 'Performanța mea',
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'pipeline',
    label: 'Pipeline',
    group: 'Comercial',
    // Date intentionally excluded — Pipeline reflects current state, not a
    // historical window; activity-log transitions are filtered in-memo to
    // match the displayed deal cohort.
    supportedFilters: ['agent', 'brand'],
  },
  {
    id: 'financial',
    label: 'Financiar',
    group: 'Financiar & Strategic',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'intrastat',
    label: 'Intrastat',
    group: 'Financiar & Strategic',
    supportedFilters: ['date', 'brand'],
  },
  {
    id: 'dashboard',
    label: 'Dashboard Antreprenor',
    group: 'Financiar & Strategic',
    supportedFilters: [],
  },
] as const;

/** Tabs visible to owner / saas_admin. */
export const OWNER_TAB_IDS: readonly ReportTabId[] = [
  'inventory',
  'service',
  'leads',
  'sales',
  'sales-detail',
  'agents',
  'pipeline',
  'financial',
  'intrastat',
  'dashboard',
] as const;

/** Tabs visible to agent role. Acasă is the default landing. */
export const AGENT_TAB_IDS: readonly ReportTabId[] = [
  'acasa',
  'sales',
  'pipeline',
  'agents',
  'leads',
] as const;

export const REPORT_TAB_IDS: readonly ReportTabId[] = REPORT_TABS.map((t) => t.id);

export const getTabConfig = (id: string): ReportTabConfig | undefined =>
  REPORT_TABS.find((t) => t.id === id);

export const tabSupports = (id: string, filter: FilterKind): boolean => {
  const tab = getTabConfig(id);
  return tab?.supportedFilters.includes(filter) ?? false;
};

/** Resolve the label shown to a given role. */
export const tabLabelForRole = (
  id: ReportTabId,
  role: 'saas_admin' | 'owner' | 'agent' | null
): string => {
  const cfg = getTabConfig(id);
  if (!cfg) return id;
  if (role === 'agent' && cfg.agentLabel) return cfg.agentLabel;
  return cfg.label;
};

/** Default tab id for the role. */
export const defaultTabForRole = (role: 'saas_admin' | 'owner' | 'agent' | null): ReportTabId =>
  role === 'agent' ? 'acasa' : 'inventory';
