/**
 * Reports module schema — single source of truth for filter shape and per-tab
 * filter capability. Imported by `ReportsIndex` (orchestrator + filter bar) and
 * by every tab component that wants to declare which filters it actually
 * consumes. The `supportedFilters` array drives the filter bar UI: any control
 * not listed for the active tab is hidden, so the user never sees a control
 * that would silently be ignored.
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

export type ReportTabGroup = 'Operațional' | 'Comercial' | 'Financiar & Strategic';

export interface ReportTabConfig {
  id: ReportTabId;
  label: string;
  group: ReportTabGroup;
  supportedFilters: readonly FilterKind[];
}

export const REPORT_TABS: readonly ReportTabConfig[] = [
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
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'pipeline',
    label: 'Pipeline',
    group: 'Comercial',
    // TODO Fix #3: usePipelineForecast does not yet read filters — keep
    // supportedFilters = [] until that lands so the bar doesn't lie about
    // filters being active. Spec target after Fix #3: ['agent', 'brand'].
    supportedFilters: [],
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

export const REPORT_TAB_IDS: readonly ReportTabId[] = REPORT_TABS.map((t) => t.id);

export const getTabConfig = (id: string): ReportTabConfig | undefined =>
  REPORT_TABS.find((t) => t.id === id);

export const tabSupports = (id: string, filter: FilterKind): boolean => {
  const tab = getTabConfig(id);
  return tab?.supportedFilters.includes(filter) ?? false;
};
