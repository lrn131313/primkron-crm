import { format, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertTriangle, ScrollText, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminActivityFeed } from '@/components/admin/AdminActivityFeed';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import { MultiSelectPopover } from '@/components/ui/multi-select-popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { type AuditLogEntry, type AuditLogFilters, useAuditLog } from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';

const ITEMS_PER_PAGE = 20;

/**
 * Romanian labels for every audit action the system emits. Rendered as plain
 * text (no colored pill) in the Acțiune column; unknown codes fall back to the
 * raw value. Coverage of the emitted set is locked by
 * `__tests__/auditActionLabels.test.ts`.
 */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  // Invitations
  invite_dealership: 'Invitație trimisă',
  invite_dealership_resend: 'Invitație retrimisă',
  accept_invite: 'Invitație acceptată',
  delete_invite: 'Invitație ștearsă',
  // Subscriptions
  activate_subscription: 'Abonament activat',
  deactivate_subscription: 'Abonament dezactivat',
  extend_subscription: 'Abonament prelungit',
  change_plan: 'Plan schimbat',
  // Dealerships
  delete_dealership: 'Dealer șters',
  // Features (entitlement grants — emitted by useToggleFeature)
  enable_feature: 'Funcționalitate activată',
  disable_feature: 'Funcționalitate dezactivată',
  // SaaS team (server-side RPC logging)
  grant_saas_admin: 'Rol saas_admin acordat',
  revoke_saas_admin: 'Rol saas_admin revocat',
  // Support (emitted by useSetSupportStatus)
  set_support_status: 'Status suport actualizat',
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

// Filter options — the actions that actually occur (curated subset of the label
// map). New emitted actions get a label above + an entry here to be filterable.
const ACTION_OPTIONS = [
  'invite_dealership',
  'invite_dealership_resend',
  'accept_invite',
  'delete_invite',
  'activate_subscription',
  'deactivate_subscription',
  'extend_subscription',
  'change_plan',
  'enable_feature',
  'disable_feature',
  'delete_dealership',
  'grant_saas_admin',
  'revoke_saas_admin',
  'set_support_status',
].map((value) => ({ value, label: AUDIT_ACTION_LABELS[value] }));

const ENTITY_OPTIONS = [
  { value: 'dealership', label: 'Dealer' },
  { value: 'subscription', label: 'Abonament' },
  { value: 'invite', label: 'Invitație' },
  { value: 'feature', label: 'Funcționalitate' },
  { value: 'user', label: 'Utilizator' },
  { value: 'support_ticket', label: 'Ticket suport' },
];

const ENTITY_LABEL: Record<string, string> = {
  dealership: 'Dealer',
  subscription: 'Abonament',
  invite: 'Invitație',
  feature: 'Funcționalitate',
  setting: 'Setare',
  user: 'Utilizator',
  support_ticket: 'Ticket suport',
};

/** Trigger label: all-label when empty, the single option's label, else "N <noun>". */
function filterLabel(
  sel: string[],
  opts: { value: string; label: string }[],
  allLabel: string,
  plural: string
): string {
  if (!sel.length) return allLabel;
  if (sel.length === 1) return opts.find((o) => o.value === sel[0])?.label ?? allLabel;
  return `${sel.length} ${plural}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(s: string | null | undefined): boolean {
  return !!s && UUID_RE.test(s);
}

function formatShortDate(iso: unknown): string | null {
  if (typeof iso !== 'string' || !iso) return null;
  const d = new Date(iso);
  if (!isValid(d)) return null;
  return format(d, 'dd MMM yyyy', { locale: ro });
}

function asNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (!isValid(date)) return '—';
  return format(date, 'dd MMM yyyy, HH:mm', { locale: ro });
}

function renderDetails(entry: AuditLogEntry): string {
  const details = entry.details ?? {};
  const parts: string[] = [];

  // Show entity_name only if it's human-readable (not a raw UUID, common on the
  // "subscription" duplicate row that's emitted alongside extend_subscription etc).
  if (entry.entity_name && !isUuid(entry.entity_name)) {
    parts.push(entry.entity_name);
  }

  // Action-specific enrichment from the details JSONB.
  switch (entry.action) {
    case 'extend_subscription': {
      const days = asNumber(details.days) ?? asNumber(details.p_days);
      if (days != null) parts.push(`Prelungit cu ${days} zile`);
      const oldEnd = formatShortDate(details.old_end);
      const newEnd = formatShortDate(details.new_end);
      if (oldEnd && newEnd) parts.push(`${oldEnd} → ${newEnd}`);
      const reason = asString(details.reason);
      if (reason) parts.push(`Motiv: ${reason}`);
      break;
    }
    case 'activate_subscription': {
      const plan = asString(details.plan_code) ?? asString(details.plan);
      if (plan) parts.push(`Plan: ${plan}`);
      const days = asNumber(details.days);
      if (days != null) parts.push(`${days} zile`);
      break;
    }
    case 'deactivate_subscription': {
      const reason = asString(details.reason);
      if (reason) parts.push(`Motiv: ${reason}`);
      break;
    }
    case 'change_plan': {
      const oldPlan = asString(details.old_plan_code) ?? asString(details.old_plan);
      const newPlan = asString(details.new_plan_code) ?? asString(details.new_plan);
      if (oldPlan && newPlan) parts.push(`${oldPlan} → ${newPlan}`);
      break;
    }
    case 'invite_dealership': {
      const notes = asString(details.notes);
      if (notes) parts.push(`Notă: ${notes}`);
      break;
    }
    case 'delete_invite':
    case 'accept_invite':
      // entity_name (email) already added above; no extra fields needed.
      break;
    default: {
      // Generic fallback for feature/setting actions.
      const featureName = asString(details.feature_name);
      if (featureName) parts.push(`Funcționalitate: ${featureName}`);
      const featureCode = asString(details.feature_code);
      if (featureCode) parts.push(`Cod: ${featureCode}`);
      if (details.old_value !== undefined && details.new_value !== undefined) {
        parts.push(`${String(details.old_value)} → ${String(details.new_value)}`);
      }
      if (details.enabled !== undefined) {
        parts.push(details.enabled ? 'Activat' : 'Dezactivat');
      }
      const dealershipName = asString(details.dealership_name);
      if (dealershipName) parts.push(`Dealer: ${dealershipName}`);
      const settingKey = asString(details.setting_key);
      if (settingKey) parts.push(`Cheie: ${settingKey}`);
    }
  }

  return parts.length > 0 ? parts.join(' · ') : '—';
}

const SKELETON_ROWS = ['sk-a', 'sk-b', 'sk-c', 'sk-d', 'sk-e', 'sk-f', 'sk-g', 'sk-h'] as const;

export default function AdminAuditLog() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Initial search seeded from URL (?q=...) so deep-links from the Cmd+K
  // command palette land on the filtered view and back/reload keep it.
  const initialQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [actionSel, setActionSel] = useState<string[]>([]);
  const [entitySel, setEntitySel] = useState<string[]>([]);
  const [actionOpen, setActionOpen] = useState(false);
  const [entityOpen, setEntityOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [activeView, setActiveView] = useState(
    searchParams.get('view') === 'dealers' ? 'dealers' : 'admin'
  );

  const handleViewChange = (v: string) => {
    setActiveView(v);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === 'dealers') next.set('view', 'dealers');
        else next.delete('view');
        return next;
      },
      { replace: true }
    );
  };

  // Debounce search + sync to URL (?q=...) so reload/back preserve filter.
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (search.trim()) {
            next.set('q', search);
          } else {
            next.delete('q');
          }
          return next;
        },
        { replace: true }
      );
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, setSearchParams]);

  // React to URL ?q= changes from outside (e.g. navigating from Cmd+K while
  // already on this page). Functional updater bails out when the value is
  // already in sync, preventing a render loop with the debounce-write effect.
  useEffect(() => {
    const urlQuery = searchParams.get('q') ?? '';
    setSearch((current) => (current === urlQuery ? current : urlQuery));
  }, [searchParams]);

  const filters: AuditLogFilters = useMemo(
    () => ({
      ...(actionSel.length ? { action: actionSel } : {}),
      ...(entitySel.length ? { entityType: entitySel } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      page,
    }),
    [actionSel, entitySel, debouncedSearch, page]
  );

  const { data, isLoading, isError } = useAuditLog(filters);

  const entries = data?.entries ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
  const hasFilters = actionSel.length > 0 || entitySel.length > 0 || !!search;

  // Guard: Only saas_admin can access
  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/', { replace: true });
    }
  }, [role, authLoading, navigate]);

  if (role !== 'saas_admin' && !authLoading) {
    return null;
  }

  // Toggle one value within a multi-select filter (match-ANY); reset to page 0.
  const toggleIn = (setter: typeof setActionSel, value: string) => {
    setter((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]));
    setPage(0);
  };

  const handleReset = () => {
    setSearch('');
    setDebouncedSearch('');
    setActionSel([]);
    setEntitySel([]);
    setPage(0);
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Jurnal Audit" description="Acțiuni admin și activitatea dealerilor" />

      <Tabs value={activeView} onValueChange={handleViewChange}>
        <TabsList>
          <TabsTrigger value="admin">Acțiuni admin</TabsTrigger>
          <TabsTrigger value="dealers">Activitate dealeri</TabsTrigger>
        </TabsList>

        <TabsContent value="admin" className="mt-4 space-y-5">
          {/* Filters */}
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Caută în jurnal..."
                className="h-8 pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <MultiSelectPopover
              open={actionOpen}
              onOpenChange={setActionOpen}
              label={filterLabel(actionSel, ACTION_OPTIONS, 'Toate acțiunile', 'acțiuni')}
              items={ACTION_OPTIONS}
              selected={actionSel}
              onToggle={(v) => toggleIn(setActionSel, v)}
              onReset={() => {
                setActionSel([]);
                setPage(0);
              }}
              width="sm:w-48"
            />

            <MultiSelectPopover
              open={entityOpen}
              onOpenChange={setEntityOpen}
              label={filterLabel(entitySel, ENTITY_OPTIONS, 'Toate entitățile', 'entități')}
              items={ENTITY_OPTIONS}
              selected={entitySel}
              onToggle={(v) => toggleIn(setEntitySel, v)}
              onReset={() => {
                setEntitySel([]);
                setPage(0);
              }}
              width="sm:w-44"
            />

            {hasFilters && (
              <Button variant="ghost" size="sm" className="h-8 text-sm" onClick={handleReset}>
                <X className="h-3 w-3 mr-1" aria-hidden="true" />
                Resetează
              </Button>
            )}
          </div>

          {/* Table */}
          <div className="rounded-md border overflow-auto bg-white dark:bg-background">
            <Table className="table-fixed w-full min-w-[700px]">
              <colgroup>
                <col style={{ width: '16%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '44%' }} />
              </colgroup>
              <TableHeader className="sticky top-0 z-10">
                <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead className="text-xs uppercase tracking-wider">Data/Ora</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Acțiune</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Entitate</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Detalii</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  SKELETON_ROWS.map((rowKey, idx) => (
                    <TableRow
                      key={rowKey}
                      className="h-[57px] [&>td]:py-2 even:bg-muted/30"
                      {...(idx === 0
                        ? { role: 'status' as const, 'aria-live': 'polite' as const }
                        : {})}
                    >
                      {['c1', 'c2', 'c3', 'c4'].map((colKey, colIdx) => (
                        <TableCell key={`${rowKey}-${colKey}`}>
                          {idx === 0 && colIdx === 0 && (
                            <span className="sr-only">Se încarcă jurnalul</span>
                          )}
                          <div className="h-4 bg-muted/50 rounded animate-pulse" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <div className="py-16 text-center">
                        <AlertTriangle className="h-12 w-12 mx-auto text-destructive/50 mb-3" />
                        <p className="text-sm text-muted-foreground">
                          Eroare la încărcarea jurnalului. Reîncarcă pagina sau încearcă din nou.
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : entries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <div className="py-16 text-center">
                        <ScrollText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-3" />
                        <p className="text-sm text-muted-foreground">
                          {hasFilters
                            ? 'Niciun rezultat pentru filtrele selectate'
                            : 'Nicio înregistrare în jurnal'}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  entries.map((entry) => (
                    <TableRow
                      key={entry.id}
                      className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                    >
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {formatDate(entry.created_at)}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        {auditActionLabel(entry.action)}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">
                          {ENTITY_LABEL[entry.entity_type] ?? entry.entity_type}
                        </span>
                        {entry.entity_id && (
                          <span
                            className="block text-xs text-muted-foreground truncate font-mono"
                            title={entry.entity_id}
                          >
                            {entry.entity_id.substring(0, 8)}…
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm truncate">{renderDetails(entry)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination — shared Customers-style numbered footer (server-paged) */}
          <ListPaginationFooter
            page={page + 1}
            totalPages={totalPages}
            totalCount={totalCount}
            startIndex={page * ITEMS_PER_PAGE}
            pageSize={ITEMS_PER_PAGE}
            itemLabel={{ singular: 'înregistrare', plural: 'înregistrări' }}
            onPageChange={(p) => setPage(p - 1)}
          />
        </TabsContent>

        <TabsContent value="dealers" className="mt-4">
          <AdminActivityFeed />
        </TabsContent>
      </Tabs>
    </div>
  );
}
