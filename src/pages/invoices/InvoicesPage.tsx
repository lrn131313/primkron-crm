import { format, formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  CloudOff,
  Download,
  Eye,
  FileText,
  Inbox,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DeleteInvoiceDialog } from '@/components/invoices/DeleteInvoiceDialog';
import { InvoicesFilters } from '@/components/invoices/InvoicesFilters';
import { InvoicesKpiCards } from '@/components/invoices/InvoicesKpiCards';
import {
  applyReceivedInvoicesFilters,
  type ReceivedInvoicesFilterShape,
  ReceivedInvoicesFilters,
} from '@/components/invoices/ReceivedInvoicesFilters';
import { StornoInvoiceDialog } from '@/components/invoices/StornoInvoiceDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useSpvSettings } from '@/hooks/useEfactura';
import {
  getAnafStatusColor,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  type Invoice,
  type InvoicesFilters as InvoicesFiltersShape,
  useInvoicesPaginated,
} from '@/hooks/useInvoices';
import { useListPagination } from '@/hooks/useListPagination';
import {
  MESSAGE_TYPE_LABELS,
  RECEIVED_STATUS_COLORS,
  RECEIVED_STATUS_LABELS,
  useDownloadReceivedInvoice,
  useReceivedInvoices,
  useSpvSyncInfo,
  useSyncSpvInbox,
} from '@/hooks/useReceivedInvoices';
import { canStorno } from '@/lib/stornoValidation';

function ReceivedInvoicesTab() {
  const { receivedInvoices, isLoading } = useReceivedInvoices();
  const syncInbox = useSyncSpvInbox();
  const downloadInvoice = useDownloadReceivedInvoice();
  const { data: syncInfo } = useSpvSyncInfo();
  const [filters, setFilters] = useState<ReceivedInvoicesFilterShape>({});

  const filteredInvoices = useMemo(
    () => applyReceivedInvoicesFilters(receivedInvoices, filters),
    [receivedInvoices, filters]
  );

  const hasActiveFilters =
    !!filters.search ||
    (filters.statuses?.length ?? 0) > 0 ||
    !!filters.dateFrom ||
    !!filters.dateTo;

  // Not-connected state is handled by the parent InvoicesPage wrapper so the
  // two tabs (Emise / Primite) show identical empty cards. By the time this
  // component renders, isConnected is guaranteed true.

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <ReceivedInvoicesFilters filters={filters} onFiltersChange={setFilters} />
      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-4 border-b">
            <div className="text-sm text-muted-foreground">
              {syncInfo?.spv_last_synced_at ? (
                <>
                  Ultima sincronizare:{' '}
                  {formatDistanceToNow(new Date(syncInfo.spv_last_synced_at), {
                    addSuffix: true,
                    locale: ro,
                  })}
                  {syncInfo.spv_last_sync_count != null && (
                    <span className="ml-1">({syncInfo.spv_last_sync_count} mesaje)</span>
                  )}
                </>
              ) : (
                'Niciodată sincronizat'
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => syncInbox.mutate({ zile: 30 })}
              disabled={syncInbox.isPending}
            >
              {syncInbox.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Sincronizează
            </Button>
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Inbox className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground">
                {hasActiveFilters
                  ? 'Nicio factură primită nu corespunde filtrelor active.'
                  : 'Nu sunt facturi primite.'}
              </p>
              <Button
                variant="outline"
                className="mt-4 gap-2"
                onClick={() => (hasActiveFilters ? setFilters({}) : syncInbox.mutate({ zile: 60 }))}
                disabled={!hasActiveFilters && syncInbox.isPending}
              >
                {hasActiveFilters ? (
                  <>
                    <X className="h-4 w-4" />
                    Resetează filtrele
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Sincronizează ultimele 60 zile
                  </>
                )}
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tip</TableHead>
                  <TableHead>Furnizor (CUI)</TableHead>
                  <TableHead>Detalii</TableHead>
                  <TableHead>Data ANAF</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[100px]">Acțiuni</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {MESSAGE_TYPE_LABELS[inv.message_type] || inv.message_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {inv.matched_customer ? (
                        <Link
                          to={`/clienti/${inv.matched_customer.id}`}
                          className="font-medium text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {inv.matched_customer.name}
                        </Link>
                      ) : (
                        <span className="font-mono">{inv.sender_cui || '—'}</span>
                      )}
                      {inv.matched_customer && inv.sender_cui && (
                        <span className="block text-xs text-muted-foreground font-mono">
                          {inv.sender_cui}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[300px] truncate text-sm">
                      {inv.message_details || inv.invoice_number || '—'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {inv.anaf_created_at
                        ? format(new Date(inv.anaf_created_at), 'dd MMM yyyy', { locale: ro })
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={RECEIVED_STATUS_COLORS[inv.status] || ''}>
                        {RECEIVED_STATUS_LABELS[inv.status] || inv.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Descarcă factura"
                        disabled={
                          downloadInvoice.isPending &&
                          downloadInvoice.variables?.messageId === inv.id
                        }
                        onClick={() =>
                          downloadInvoice.mutate({
                            messageId: inv.id,
                            anafMessageId: inv.anaf_message_id,
                          })
                        }
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function InvoicesPage() {
  const navigate = useNavigate();
  const [emiseFilters, setEmiseFilters] = useState<InvoicesFiltersShape>({});
  const {
    data: invoices,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    deleteInvoice,
  } = useInvoicesPaginated(emiseFilters);
  const { data: spvSettings, isLoading: spvLoading } = useSpvSettings();
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [stornoInvoice, setStornoInvoice] = useState<(Invoice & { has_storno: boolean }) | null>(
    null
  );

  // Pagination parity with Customer module (CustomersList.tsx): client-side
  // window paging on top of server keyset loads, plus an IntersectionObserver
  // sentinel at the bottom that fires loadMore when the user scrolls close.
  const sentinelRef = useRef<HTMLDivElement>(null);
  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount: windowCount,
    paginated,
    goToPage,
  } = useListPagination(invoices);

  useEffect(() => {
    if (!hasMore || isFetchingNextPage) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { rootMargin: '300px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isFetchingNextPage, loadMore]);

  const isConnected =
    !!spvSettings?.spv_token &&
    !!spvSettings.spv_token_expires_at &&
    new Date(spvSettings.spv_token_expires_at) > new Date();

  const hasActiveEmiseFilters =
    !!emiseFilters.search ||
    (emiseFilters.invoiceType?.length ?? 0) > 0 ||
    (emiseFilters.anafStatus?.length ?? 0) > 0 ||
    !!emiseFilters.dateFrom ||
    !!emiseFilters.dateTo ||
    typeof emiseFilters.amountMin === 'number' ||
    typeof emiseFilters.amountMax === 'number';

  const handleDelete = async (id: string) => {
    await deleteInvoice.mutateAsync(id);
    setDeleteTarget(null);
  };

  const fmt = useCurrencyFormat();

  if (isLoading || spvLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Facturi</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează facturile și integrarea e-Factura ANAF.
          </p>
        </div>
        <Button onClick={() => navigate('/facturi/nou')} className="gap-2" disabled={!isConnected}>
          <Plus className="h-4 w-4" />
          Factură nouă
        </Button>
      </div>

      {isConnected && <InvoicesKpiCards />}

      <Tabs defaultValue="emise">
        <TabsList>
          <TabsTrigger value="emise" className="gap-1.5">
            <FileText className="h-4 w-4" />
            Emise
          </TabsTrigger>
          <TabsTrigger value="primite" className="gap-1.5">
            <Inbox className="h-4 w-4" />
            Primite
          </TabsTrigger>
        </TabsList>

        {/* ============================================================ */}
        {/* TAB: Emise (issued invoices — existing list)                  */}
        {/* ============================================================ */}
        <TabsContent value="emise" className="space-y-3">
          {isConnected && (
            <InvoicesFilters filters={emiseFilters} onFiltersChange={setEmiseFilters} />
          )}
          <Card>
            <CardContent className="p-0">
              {!isConnected ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                  <div className="p-4 bg-muted/50 rounded-full mb-4">
                    <CloudOff className="h-10 w-10 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-base font-semibold mb-2">e-Factura nu este conectat</h3>
                  <p className="text-sm text-muted-foreground max-w-md mb-4">
                    Pentru a vedea facturile emise, conectează-te mai întâi la ANAF SPV din setările
                    e-Factura. Poți folosi un token manual sau conectarea automată OAuth2.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => navigate('/setari/integrari')}
                    className="gap-2"
                  >
                    <Settings className="h-4 w-4" />
                    Mergi la Setări e-Factura
                  </Button>
                </div>
              ) : invoices.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <FileText className="h-12 w-12 text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">
                    {hasActiveEmiseFilters
                      ? 'Nicio factură nu corespunde filtrelor active.'
                      : 'Nu există facturi încă.'}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-4 gap-2"
                    onClick={() =>
                      hasActiveEmiseFilters ? setEmiseFilters({}) : navigate('/facturi/nou')
                    }
                  >
                    {hasActiveEmiseFilters ? (
                      <>
                        <X className="h-4 w-4" />
                        Resetează filtrele
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Creează prima factură
                      </>
                    )}
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nr. factură</TableHead>
                      <TableHead>Tip</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Data emiterii</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status ANAF</TableHead>
                      <TableHead className="w-[100px]">Acțiuni</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginated.map((invoice: Invoice) => (
                      <TableRow
                        key={invoice.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/facturi/${invoice.id}`)}
                      >
                        <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                        <TableCell>{getInvoiceTypeLabel(invoice.invoice_type)}</TableCell>
                        <TableCell>{invoice.customer_name}</TableCell>
                        <TableCell>
                          {format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro })}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {fmt(invoice.total_with_vat)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getAnafStatusColor(invoice.anaf_status)}
                          >
                            {getAnafStatusLabel(invoice.anaf_status)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div
                            className="flex gap-1"
                            role="group"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => navigate(`/facturi/${invoice.id}`)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {(() => {
                              const check = canStorno({
                                invoice_type: invoice.invoice_type,
                                anaf_status: invoice.anaf_status,
                                has_storno: (invoice as any).has_storno ?? false,
                              });
                              if (!check.allowed) return null;
                              return (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="Emite storno"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStornoInvoice({
                                      ...(invoice as any),
                                      has_storno: (invoice as any).has_storno ?? false,
                                    });
                                  }}
                                >
                                  <RotateCcw className="h-4 w-4" />
                                </Button>
                              );
                            })()}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget({ id: invoice.id, label: invoice.invoice_number });
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Pagination parity with Customer module (CustomersList.tsx) —
              IntersectionObserver sentinel auto-loads next server page; the
              footer offers numbered pages + "Afișare X-Y din N facturi". Gated
              on isConnected since the table card is replaced by the SPV
              "not connected" prompt when disconnected. */}
          {isConnected && hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
          {isConnected && isFetchingNextPage && (
            <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
          )}
          {isConnected && (
            <ListPaginationFooter
              page={page}
              totalPages={totalPages}
              totalCount={windowCount}
              startIndex={startIndex}
              pageSize={pageSize}
              itemLabel={{ singular: 'factură', plural: 'facturi' }}
              onPageChange={goToPage}
            />
          )}
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB: Primite (received invoices from SPV)                     */}
        {/* ============================================================ */}
        <TabsContent value="primite">
          {!isConnected ? (
            <Card>
              <CardContent className="p-0">
                <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                  <div className="p-4 bg-muted/50 rounded-full mb-4">
                    <CloudOff className="h-10 w-10 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-base font-semibold mb-2">e-Factura nu este conectat</h3>
                  <p className="text-sm text-muted-foreground max-w-md mb-4">
                    Conectează-te la ANAF SPV pentru a sincroniza facturile primite.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => navigate('/setari/integrari')}
                    className="gap-2"
                  >
                    <Settings className="h-4 w-4" />
                    Mergi la Setări e-Factura
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <ReceivedInvoicesTab />
          )}
        </TabsContent>
      </Tabs>

      <DeleteInvoiceDialog
        invoiceId={deleteTarget?.id ?? null}
        invoiceLabel={deleteTarget?.label}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        isDeleting={deleteInvoice.isPending}
      />

      {stornoInvoice && (
        <StornoInvoiceDialog
          invoice={stornoInvoice}
          open={!!stornoInvoice}
          onOpenChange={(open) => {
            if (!open) setStornoInvoice(null);
          }}
        />
      )}
    </div>
  );
}
