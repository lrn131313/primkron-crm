import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  Clock,
  Copy,
  Eye,
  Pencil,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AlertItem, AlertLevel, FilterType } from '@/hooks/useCarAlerts';
import { useCarAlerts } from '@/hooks/useCarAlerts';
import { cn } from '@/lib/utils';

/* ── constants ── */

const ITEMS_PER_PAGE = 20;

const STATUS_OPTIONS: { value: AlertLevel; label: string }[] = [
  { value: 'expired', label: 'Expirate' },
  { value: 'critical', label: '< 7 zile' },
  { value: 'warning', label: '< 30 zile' },
];

/* ── helpers ── */

function getRowBg(_level: AlertLevel) {
  return 'bg-white dark:bg-background hover:bg-muted/50';
}

function formatDaysLeft(alert: AlertItem) {
  if (alert.level === 'expired') return 'Expirat';
  return `${alert.daysLeft} ${alert.daysLeft === 1 ? 'zi' : 'zile'}`;
}

function getStatusBadge(alert: AlertItem) {
  const label =
    alert.level === 'expired'
      ? 'Expirat'
      : `${alert.daysLeft} ${alert.daysLeft === 1 ? 'zi' : 'zile'}`;
  if (alert.level === 'expired') {
    return (
      <Badge variant="destructive" className="rounded-md text-xs w-[72px] justify-center">
        {label}
      </Badge>
    );
  }
  if (alert.level === 'critical') {
    return (
      <Badge
        variant="outline"
        className="rounded-md text-xs w-[72px] justify-center border-orange-300 text-orange-700 dark:border-orange-700 dark:text-orange-400"
      >
        {label}
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="rounded-md text-xs w-[72px] justify-center border-yellow-300 text-yellow-700 dark:border-yellow-700 dark:text-yellow-400"
    >
      {label}
    </Badge>
  );
}

/* ── Page ── */

export default function AlertsPage() {
  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [statusOpen, setStatusOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);

  const {
    alerts,
    kpis,
    isLoading,
    filterType,
    setFilterType,
    filterStatus,
    setFilterStatus,
    search,
    setSearch,
  } = useCarAlerts();

  /* pagination */
  const totalPages = Math.max(1, Math.ceil(alerts.length / ITEMS_PER_PAGE));
  const validPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const startIndex = (validPage - 1) * ITEMS_PER_PAGE;
  const paginatedAlerts = alerts.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* filter helpers */
  const toggleStatus = (value: AlertLevel) => {
    setFilterStatus((prev) =>
      prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value]
    );
  };

  const getStatusLabel = () => {
    if (filterStatus.length === 0) return 'Perioadă';
    if (filterStatus.length === 1)
      return STATUS_OPTIONS.find((o) => o.value === filterStatus[0])?.label || '';
    return `${filterStatus.length} statusuri`;
  };

  const hasActiveFilters = search || filterType !== 'all' || filterStatus.length > 0;
  const activeFilterCount = [filterType !== 'all', filterStatus.length > 0].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setFilterType('all');
    setFilterStatus([]);
  };

  /* ── Status Popover Content (desktop vs mobile) ── */
  const statusPopoverContent = (
    open: boolean,
    setOpen: (v: boolean) => void,
    widthClass: string,
    compact = false
  ) => (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size={compact ? 'sm' : 'default'}
          role="combobox"
          className={cn(
            `${widthClass} justify-between font-normal`,
            compact && 'text-xs h-8',
            filterStatus.length > 0 && 'border-primary/50'
          )}
        >
          {getStatusLabel()}
          <ChevronsUpDown
            className={
              compact
                ? 'ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50'
                : 'ml-2 h-4 w-4 shrink-0 opacity-50'
            }
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(compact ? 'w-[180px]' : 'w-[--radix-popover-trigger-width]', 'p-0')}
        align="start"
      >
        <div className="flex flex-col">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                compact
                  ? 'flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left'
                  : 'flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left'
              }
              onClick={() => toggleStatus(option.value)}
            >
              <Checkbox
                checked={filterStatus.includes(option.value)}
                className={compact ? 'pointer-events-none h-3.5 w-3.5' : 'pointer-events-none'}
              />
              {option.label}
            </button>
          ))}
          {filterStatus.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className={
                  compact
                    ? 'flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors'
                    : 'flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors'
                }
                onClick={() => {
                  setFilterStatus([]);
                  setOpen(false);
                }}
              >
                <X className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} /> Resetează
              </button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );

  return (
    <div className="space-y-4 md:space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Alerte ITP / RCA</h1>
          <p className="text-sm text-muted-foreground">
            Monitorizare documente expirate sau aproape de expirare.
          </p>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className="rounded-md p-2 bg-muted">
                <ShieldAlert className="h-5 w-5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-lg font-bold">{kpis.total}</p>
                <p className="text-xs text-muted-foreground">Total Alerte</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className="rounded-md p-2 bg-red-100 dark:bg-red-950">
                <XCircle className="h-5 w-5 text-red-700 dark:text-red-400" />
              </div>
              <div>
                <p className="text-lg font-bold">{kpis.expired}</p>
                <p className="text-xs text-muted-foreground">Expirate</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className="rounded-md p-2 bg-orange-100 dark:bg-orange-950">
                <AlertTriangle className="h-5 w-5 text-orange-700 dark:text-orange-400" />
              </div>
              <div>
                <p className="text-lg font-bold">{kpis.critical}</p>
                <p className="text-xs text-muted-foreground">&lt; 7 Zile</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className="rounded-md p-2 bg-yellow-100 dark:bg-yellow-950">
                <Clock className="h-5 w-5 text-yellow-700 dark:text-yellow-400" />
              </div>
              <div>
                <p className="text-lg font-bold">{kpis.warning}</p>
                <p className="text-xs text-muted-foreground">&lt; 30 Zile</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Filters ── */}
      <div className="space-y-2">
        {/* Mobile/Tablet */}
        <div className="lg:hidden space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Caută mașină, VIN, nr. stoc..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen} modal={false}>
            <SheetTrigger asChild>
              <Button variant="outline" className="w-full">
                <SlidersHorizontal className="h-4 w-4 mr-2" />
                Filtre
                {activeFilterCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-1.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
                  >
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[320px] sm:w-[380px]">
              <SheetHeader>
                <SheetTitle>Filtre</SheetTitle>
              </SheetHeader>
              <div className="mt-6 space-y-4">
                {/* Type */}
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Tip document</p>
                  <Select value={filterType} onValueChange={(v) => setFilterType(v as FilterType)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">ITP / RCA</SelectItem>
                      <SelectItem value="ITP">ITP</SelectItem>
                      <SelectItem value="RCA">RCA</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Status */}
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Status</p>
                  {statusPopoverContent(mobileStatusOpen, setMobileStatusOpen, 'w-full')}
                </div>

                {hasActiveFilters && (
                  <Button variant="secondary" size="sm" onClick={resetFilters} className="w-full">
                    <X className="h-4 w-4 mr-1" />
                    Resetează toate filtrele
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {/* Desktop */}
        <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Caută mașină, VIN, nr. stoc..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>

          {/* Type filter */}
          <Select value={filterType} onValueChange={(v) => setFilterType(v as FilterType)}>
            <SelectTrigger className="sm:w-[160px] text-xs md:text-xs h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                ITP / RCA
              </SelectItem>
              <SelectItem value="ITP" className="text-xs">
                ITP
              </SelectItem>
              <SelectItem value="RCA" className="text-xs">
                RCA
              </SelectItem>
            </SelectContent>
          </Select>

          {/* Status filter */}
          {statusPopoverContent(statusOpen, setStatusOpen, 'sm:w-[180px]', true)}

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters} className="text-xs h-8">
              <X className="h-3 w-3 mr-1" />
              Resetează
            </Button>
          )}
        </div>
      </div>

      {/* ── List ── */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[52px] w-full rounded-md" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          {hasActiveFilters ? (
            <>
              <div className="rounded-full bg-muted p-4">
                <Search className="h-12 w-12 text-muted-foreground" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">
                Nu există rezultate pentru filtrele curente.
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Încearcă să modifici sau să resetezi filtrele.
              </p>
            </>
          ) : (
            <>
              <div className="rounded-full bg-muted p-4">
                <CheckCircle2 className="h-12 w-12 text-green-500" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">Toate documentele sunt în regulă</h3>
              <p className="mt-1 text-sm text-muted-foreground">Nu există alerte ITP/RCA active.</p>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
          {/* Mobile: Card view */}
          <div className="grid gap-3 lg:hidden">
            {paginatedAlerts.map((alert) => (
              <Card
                key={`${alert.car.id}-${alert.type}`}
                className={cn('p-4', getRowBg(alert.level))}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        className="font-medium truncate cursor-pointer hover:underline text-left"
                        onClick={() => navigate(`/cars?carId=${alert.car.id}`)}
                      >
                        {alert.car.make} {alert.car.model}
                      </button>
                      <Badge variant="outline" className="rounded-md text-xs shrink-0">
                        {alert.type}
                      </Badge>
                    </div>
                    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                      <span className="truncate">Nr. stoc: {alert.car.stock_number || '—'}</span>
                      {alert.car.vin && (
                        <span className="truncate flex items-center gap-1">
                          VIN: <VinCopyButton vin={alert.car.vin} />
                        </span>
                      )}
                      <span>
                        Expiră: {format(parseISO(alert.date), 'd MMM yyyy', { locale: ro })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {getStatusBadge(alert)}
                      <span className="text-xs text-muted-foreground">{formatDaysLeft(alert)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => navigate(`/cars?carId=${alert.car.id}`)}
                      title="Vezi mașina"
                      aria-label="Vezi mașina"
                    >
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => navigate(`/cars/${alert.car.id}/edit?tab=details`)}
                      title="Editează ITP/RCA"
                      aria-label="Editează ITP/RCA"
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop: Table view */}
          <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
            <Table className="table-fixed w-full">
              <colgroup>
                <col style={{ width: '10%' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '8%' }} />
              </colgroup>
              <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
                <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead>Nr. Stoc</TableHead>
                  <TableHead>Mașină</TableHead>
                  <TableHead>VIN</TableHead>
                  <TableHead>Tip</TableHead>
                  <TableHead>Data Expirare</TableHead>
                  <TableHead>Zile Rămase</TableHead>
                  <TableHead className="whitespace-nowrap">Acțiuni</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedAlerts.map((alert) => (
                  <TableRow
                    key={`${alert.car.id}-${alert.type}`}
                    className={cn(getRowBg(alert.level))}
                  >
                    <TableCell className="text-sm font-medium">
                      {alert.car.stock_number || '—'}
                    </TableCell>
                    <TableCell className="font-medium truncate">
                      <button
                        type="button"
                        className="cursor-pointer hover:underline text-left"
                        onClick={() => navigate(`/cars?carId=${alert.car.id}`)}
                      >
                        {alert.car.make} {alert.car.model}
                      </button>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {alert.car.vin ? <VinCopyButton vin={alert.car.vin} /> : '—'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{alert.type}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(parseISO(alert.date), 'd MMM yyyy', { locale: ro })}
                    </TableCell>
                    <TableCell>{getStatusBadge(alert)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => navigate(`/cars?carId=${alert.car.id}`)}
                          title="Vezi mașina"
                          aria-label="Vezi mașina"
                        >
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => navigate(`/cars/${alert.car.id}/edit?tab=details`)}
                          title="Editează ITP/RCA"
                          aria-label="Editează ITP/RCA"
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col items-center gap-2 px-2">
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                >
                  Anterior
                </Button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum: number;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => goToPage(pageNum)}
                    >
                      {pageNum}
                    </Button>
                  );
                })}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                >
                  Următor
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, alerts.length)} din{' '}
                {alerts.length} alerte
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function VinCopyButton({ vin }: { vin: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(vin);
      toast.success('VIN copiat!');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Nu s-a putut copia');
    }
  };

  return (
    <button
      type="button"
      className="truncate hover:text-foreground transition-colors flex items-center gap-1.5 text-left group"
      onClick={handleCopy}
      title="Click pentru a copia VIN"
    >
      <span className="truncate">{vin}</span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-green-500" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 opacity-50 group-hover:opacity-100 transition-opacity" />
      )}
    </button>
  );
}
