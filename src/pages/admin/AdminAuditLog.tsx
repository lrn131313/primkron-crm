import { format, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, RotateCcw, ScrollText, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { type AuditLogEntry, type AuditLogFilters, useAuditLog } from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';

const ITEMS_PER_PAGE = 20;

// Color presets — keep semantic: green=created/accepted/activated, red=deleted/revoked,
// blue=modified neutrally, amber=changed (delta).
const GREEN =
  'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
const RED =
  'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
const BLUE =
  'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
const AMBER =
  'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';

const ACTION_CONFIG: Record<string, { label: string; colors: string }> = {
  // Invitations
  invite_dealership: { label: 'Invitație trimisă', colors: GREEN },
  accept_invite: { label: 'Invitație acceptată', colors: GREEN },
  delete_invite: { label: 'Invitație ștearsă', colors: RED },
  // Subscriptions
  activate_subscription: { label: 'Abonament activat', colors: GREEN },
  deactivate_subscription: { label: 'Abonament dezactivat', colors: RED },
  extend_subscription: { label: 'Abonament prelungit', colors: BLUE },
  change_plan: { label: 'Plan schimbat', colors: AMBER },
  // Access
  grant_access: { label: 'Acces acordat', colors: GREEN },
  revoke_access: { label: 'Acces revocat', colors: RED },
  // Dealerships
  delete_dealership: { label: 'Dealer șters', colors: RED },
  // Features + settings
  create_feature: { label: 'Funcționalitate creată', colors: GREEN },
  toggle_feature: { label: 'Funcționalitate activată/dezactivată', colors: BLUE },
  delete_feature: { label: 'Funcționalitate ștearsă', colors: RED },
  update_setting: { label: 'Setare modificată', colors: AMBER },
};

const ENTITY_TYPES = [
  { value: 'dealership', label: 'Dealer' },
  { value: 'subscription', label: 'Abonament' },
  { value: 'invite', label: 'Invitație' },
  { value: 'feature', label: 'Funcționalitate' },
  { value: 'setting', label: 'Setare' },
];

const ENTITY_LABEL: Record<string, string> = {
  dealership: 'Dealer',
  subscription: 'Abonament',
  invite: 'Invitație',
  feature: 'Funcționalitate',
  setting: 'Setare',
};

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

function ActionBadge({ action }: { action: string }) {
  const config = ACTION_CONFIG[action];
  if (!config) {
    return (
      <Badge variant="outline" className="rounded-md">
        {action}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={`rounded-md ${config.colors}`}>
      {config.label}
    </Badge>
  );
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
      // Generic fallback for older feature/setting actions.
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

export default function AdminAuditLog() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Initial search seeded from URL (?q=...) so deep-links from the Cmd+K
  // command palette land on the filtered view and back/reload keep it.
  const initialQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [actionFilter, setActionFilter] = useState<string>('');
  const [entityTypeFilter, setEntityTypeFilter] = useState<string>('');
  const [page, setPage] = useState(0);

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

  // Reset page when filters change
  useEffect(() => {
    setPage(0);
  }, []);

  const filters: AuditLogFilters = useMemo(
    () => ({
      ...(actionFilter ? { action: actionFilter } : {}),
      ...(entityTypeFilter ? { entityType: entityTypeFilter } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      page,
    }),
    [actionFilter, entityTypeFilter, debouncedSearch, page]
  );

  const { data, isLoading } = useAuditLog(filters);

  const entries = data?.entries ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
  const hasFilters = !!actionFilter || !!entityTypeFilter || !!search;

  // Guard: Only saas_admin can access
  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/', { replace: true });
    }
  }, [role, authLoading, navigate]);

  if (role !== 'saas_admin' && !authLoading) {
    return null;
  }

  const handleReset = () => {
    setSearch('');
    setDebouncedSearch('');
    setActionFilter('');
    setEntityTypeFilter('');
    setPage(0);
  };

  return (
    <div className="space-y-5 max-w-7xl">
      <AdminPageHeader title="Jurnal Audit" description="Toate acțiunile din sistem, pe perioadă" />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută în jurnal..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Select value={actionFilter || undefined} onValueChange={setActionFilter}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue placeholder="Toate acțiunile" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ACTION_CONFIG).map(([value, { label }]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={entityTypeFilter || undefined} onValueChange={setEntityTypeFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Toate entitățile" />
          </SelectTrigger>
          <SelectContent>
            {ENTITY_TYPES.map((et) => (
              <SelectItem key={et.value} value={et.value}>
                {et.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasFilters && (
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="h-4 w-4 mr-1.5" />
            Resetează
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-md border overflow-auto">
        <table className="table-fixed w-full min-w-[700px]">
          <thead className="sticky top-0 z-10 bg-muted/40">
            <tr className="[&>th]:py-1.5 [&>th]:text-[12.5px] [&>th]:font-medium [&>th]:text-muted-foreground [&>th]:text-left [&>th]:px-4">
              <th className="w-[170px]">Data/Ora</th>
              <th className="w-[180px]">Acțiune</th>
              <th className="w-[140px]">Entitate</th>
              <th>Detalii</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-t">
                  <td className="p-4 align-middle">
                    <Skeleton className="h-4 w-32" />
                  </td>
                  <td className="p-4 align-middle">
                    <Skeleton className="h-5 w-28 rounded-md" />
                  </td>
                  <td className="p-4 align-middle">
                    <Skeleton className="h-4 w-20" />
                  </td>
                  <td className="p-4 align-middle">
                    <Skeleton className="h-4 w-48" />
                  </td>
                </tr>
              ))
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <div className="py-16 text-center">
                    <ScrollText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-3" />
                    <p className="text-sm text-muted-foreground">
                      {hasFilters
                        ? 'Niciun rezultat pentru filtrele selectate'
                        : 'Nicio înregistrare în jurnal'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.id} className="border-t hover:bg-muted/50 transition-colors">
                  <td className="p-4 align-middle text-sm text-muted-foreground whitespace-nowrap">
                    {formatDate(entry.created_at)}
                  </td>
                  <td className="p-4 align-middle">
                    <ActionBadge action={entry.action} />
                  </td>
                  <td className="p-4 align-middle">
                    <span className="text-sm">
                      {ENTITY_LABEL[entry.entity_type] ?? entry.entity_type}
                    </span>
                    {entry.entity_id && (
                      <span
                        className="block text-xs text-muted-foreground truncate max-w-[120px] font-mono"
                        title={entry.entity_id}
                      >
                        {entry.entity_id.substring(0, 8)}…
                      </span>
                    )}
                  </td>
                  <td className="p-4 align-middle text-sm truncate">{renderDetails(entry)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {totalCount} înregistrări · Pagina {page + 1} din {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Anterior
            </Button>
            <Button
              variant={page < totalPages - 1 ? 'default' : 'outline'}
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
            >
              Următor
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
