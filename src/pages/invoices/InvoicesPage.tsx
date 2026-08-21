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
  Settings,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DeleteInvoiceDialog } from '@/components/invoices/DeleteInvoiceDialog';
import { InvoiceActionsDropdown } from '@/components/invoices/InvoiceActionsDropdown';
import { InvoiceFromSaleDialog } from '@/components/invoices/InvoiceFromSaleDialog';
import { InvoicesFilters } from '@/components/invoices/InvoicesFilters';
import { InvoicesKpiCards } from '@/components/invoices/InvoicesKpiCards';
import { InvoicesMobileCards } from '@/components/invoices/InvoicesMobileCards';
import {
  applyReceivedInvoicesFilters,
  type ReceivedInvoicesFilterShape,
  ReceivedInvoicesFilters,
} from '@/components/invoices/ReceivedInvoicesFilters';
import { ReceivedInvoicesMobileCards } from '@/components/invoices/ReceivedInvoicesMobileCards';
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
  areFiltreActive,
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
import { numeleFurnizorului } from '@/lib/efactura/furnizorulDePeFactura';
import { exportInvoicesCsv } from '@/lib/exportInvoicesCsv';
import { CONEXIUNE_SPV_ACTIVA } from '@/lib/features/launchScope';
import { areNumarFiscal, ETICHETA_FARA_NUMAR } from '@/lib/invoices/numarFactura';
import { invoiceCurrency } from '@/lib/money';

function ReceivedInvoicesTab() {
  const { receivedInvoices, isLoading } = useReceivedInvoices();
  const fmt = useCurrencyFormat();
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

  // Starea „neconectat" e tratată de InvoicesPage, care nu montează fila
  // „Primite" fără token SPV — sincronizarea chiar are nevoie de el. Când
  // ajunge aici, conexiunea e garantat validă.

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
    <div className="space-y-5">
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
            <>
              <div className="lg:hidden p-4">
                <ReceivedInvoicesMobileCards
                  invoices={filteredInvoices}
                  isDownloadingId={
                    downloadInvoice.isPending ? downloadInvoice.variables?.messageId : undefined
                  }
                  onDownload={(inv) =>
                    downloadInvoice.mutate({
                      messageId: inv.id,
                      anafMessageId: inv.anaf_message_id,
                    })
                  }
                />
              </div>
              <Table className="hidden lg:table table-fixed w-full">
                <colgroup>
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '21%' }} />
                  <col style={{ width: '19%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '8%' }} />
                </colgroup>
                <TableHeader>
                  <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Furnizor (CUI)
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Factură</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider text-right">
                      Total
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Data ANAF</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                      Acțiuni
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((inv) => (
                    <TableRow
                      key={inv.id}
                      className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                    >
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {MESSAGE_TYPE_LABELS[inv.message_type] || inv.message_type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {/* Numele vine DOAR de pe factura ANAF — un act venit din
                            afară nu se rescrie. Potrivirea pe client rămâne, dar
                            ca link pe CUI, nu ca înlocuitor al numelui.
                            Regula: `lib/efactura/furnizorulDePeFactura`. */}
                        {(() => {
                          const furnizor = numeleFurnizorului(inv);
                          return (
                            <span
                              className={
                                furnizor.fel === 'nume'
                                  ? 'font-medium'
                                  : furnizor.fel === 'cui'
                                    ? 'font-mono'
                                    : 'text-muted-foreground'
                              }
                            >
                              {furnizor.text}
                            </span>
                          );
                        })()}
                        {inv.sender_cui && (
                          <span className="block text-xs font-mono">
                            {inv.matched_customer ? (
                              <Link
                                to={`/clienti/${inv.matched_customer.id}`}
                                className="text-primary hover:underline"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {inv.sender_cui}
                              </Link>
                            ) : (
                              <span className="text-muted-foreground">{inv.sender_cui}</span>
                            )}
                          </span>
                        )}
                      </TableCell>
                      {/* Numărul şi data facturii, citite din XML-ul furnizorului.
                          Cât timp arhiva n-a fost desfăcută, scrie „date lipsă",
                          NU „—": liniuţa înseamnă „nu există", iar aici doar
                          încă n-am aflat. Sunt stări diferite pentru dealer. */}
                      <TableCell className="text-sm">
                        {inv.invoice_number ? (
                          <>
                            <span className="font-medium">{inv.invoice_number}</span>
                            {inv.invoice_date && (
                              <span className="block text-xs text-muted-foreground">
                                {format(new Date(inv.invoice_date), 'dd MMM yyyy', { locale: ro })}
                              </span>
                            )}
                          </>
                        ) : (
                          <span
                            className="text-muted-foreground italic"
                            title={
                              inv.import_error ?? 'Factura n-a fost încă citită din arhiva ANAF'
                            }
                          >
                            date lipsă
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-right tabular-nums">
                        {inv.total_with_vat != null && inv.currency ? (
                          fmt(inv.total_with_vat, invoiceCurrency(inv.currency))
                        ) : (
                          <span className="text-muted-foreground italic">date lipsă</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {inv.anaf_created_at
                          ? format(new Date(inv.anaf_created_at), 'dd MMM yyyy', { locale: ro })
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <div
                          className={`inline-flex h-7 w-[120px] items-center justify-center rounded-md border px-2.5 py-1 text-xs font-medium ${RECEIVED_STATUS_COLORS[inv.status] || ''}`}
                          title="Status SPV (read-only — vine de la ANAF)"
                        >
                          <span className="truncate">
                            {RECEIVED_STATUS_LABELS[inv.status] || inv.status}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="Descarcă factura"
                          title="Descarcă factura"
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
                          <Download className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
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
  const [stornoInvoice, setStornoInvoice] = useState<Invoice | null>(null);
  const [salePickerOpen, setSalePickerOpen] = useState(false);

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

  /* Conexiunea SPV contează DOAR pentru fila „Primite", care chiar întreabă
     ANAF-ul ce facturi ai primit. Emiterea nu are nevoie de ea: XML-ul se
     construiește local (generateInvoiceXml.ts nu atinge niciun token) și se
     încarcă manual în portal. Înainte, tot modulul stătea după această
     verificare — cu 7 din 8 dealeri fără token, nu puteau nici măcar să-și
     vadă facturile deja emise, iar la expirarea celor 90 de zile lista
     dispărea de sub ei. */
  const isConnected =
    !!spvSettings?.are_token &&
    !!spvSettings.spv_token_expires_at &&
    new Date(spvSettings.spv_token_expires_at) > new Date();

  // Citit din obiect, nu dintr-o listă scrisă de mână — vezi `areFiltreActive`.
  const hasActiveEmiseFilters = areFiltreActive(emiseFilters);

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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Facturi</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează facturile și integrarea e-Factura ANAF.
          </p>
        </div>
        <Button onClick={() => setSalePickerOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Factură nouă
        </Button>
      </div>

      <InvoicesKpiCards />

      <Tabs defaultValue="emise">
        {/* Cu SPV-ul ascuns rămâne o singură filă, iar un rând de file cu un
            singur element arată a ecran neterminat — deci dispare tot rândul,
            nu doar fila „Primite". */}
        {CONEXIUNE_SPV_ACTIVA && (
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
        )}

        {/* ============================================================ */}
        {/* TAB: Emise (issued invoices — existing list)                  */}
        {/* ============================================================ */}
        <TabsContent value="emise" className="space-y-5">
          <InvoicesFilters
            filters={emiseFilters}
            onFiltersChange={setEmiseFilters}
            onExport={invoices.length > 0 ? () => exportInvoicesCsv(invoices) : undefined}
          />
          <Card>
            <CardContent className="p-0">
              {invoices.length === 0 ? (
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
                      hasActiveEmiseFilters ? setEmiseFilters({}) : setSalePickerOpen(true)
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
                <>
                  <div className="lg:hidden p-4">
                    <InvoicesMobileCards
                      invoices={paginated}
                      onStorno={(inv) => setStornoInvoice(inv)}
                      onDelete={(inv) => setDeleteTarget({ id: inv.id, label: inv.invoice_number })}
                    />
                  </div>
                  <Table className="hidden lg:table table-fixed w-full">
                    <colgroup>
                      <col style={{ width: '20%' }} />
                      <col style={{ width: '10%' }} />
                      <col style={{ width: '22%' }} />
                      <col style={{ width: '12%' }} />
                      <col style={{ width: '12%' }} />
                      <col style={{ width: '16%' }} />
                      <col style={{ width: '8%' }} />
                    </colgroup>
                    <TableHeader>
                      <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                        <TableHead className="text-xs uppercase tracking-wider">
                          Nr. factură
                        </TableHead>
                        <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
                        <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
                        <TableHead className="text-xs uppercase tracking-wider">
                          Data emiterii
                        </TableHead>
                        <TableHead className="text-xs uppercase tracking-wider">Total</TableHead>
                        <TableHead className="text-xs uppercase tracking-wider">
                          Status ANAF
                        </TableHead>
                        <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                          Acțiuni
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginated.map((invoice: Invoice) => (
                        <TableRow
                          key={invoice.id}
                          className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30 cursor-pointer"
                          onClick={() => navigate(`/facturi/${invoice.id}`)}
                        >
                          <TableCell className="text-xs font-medium truncate">
                            {areNumarFiscal(invoice.invoice_number) ? (
                              invoice.invoice_number
                            ) : (
                              <span className="text-muted-foreground italic">
                                {ETICHETA_FARA_NUMAR}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {getInvoiceTypeLabel(invoice.invoice_type)}
                          </TableCell>
                          <TableCell className="text-xs truncate">
                            {invoice.customer_name}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro })}
                          </TableCell>
                          <TableCell className="text-xs font-medium tabular-nums">
                            {fmt(invoice.total_with_vat, invoiceCurrency(invoice.currency))}
                          </TableCell>
                          <TableCell>
                            <div
                              className={`inline-flex h-7 w-[120px] items-center justify-center rounded-md border px-2.5 py-1 text-xs font-medium ${getAnafStatusColor(invoice.anaf_status)}`}
                              title="Status ANAF (read-only — vine de la ANAF)"
                            >
                              <span className="truncate">
                                {getAnafStatusLabel(invoice.anaf_status)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div
                              className="flex items-center gap-0.5"
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Detalii"
                                aria-label="Detalii factură"
                                onClick={() => navigate(`/facturi/${invoice.id}`)}
                              >
                                <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                              <InvoiceActionsDropdown
                                invoice={invoice}
                                onView={(inv) => navigate(`/facturi/${inv.id}`)}
                                onStorno={(inv) => setStornoInvoice(inv)}
                                onDelete={(inv) =>
                                  setDeleteTarget({ id: inv.id, label: inv.invoice_number })
                                }
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>

          {/* Pagination parity with Customer module (CustomersList.tsx) —
              IntersectionObserver sentinel auto-loads next server page; the
              footer offers numbered pages + "Afișare X-Y din N facturi". */}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
          {isFetchingNextPage && (
            <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
          )}
          <ListPaginationFooter
            page={page}
            totalPages={totalPages}
            totalCount={windowCount}
            startIndex={startIndex}
            pageSize={pageSize}
            itemLabel={{ singular: 'factură', plural: 'facturi' }}
            onPageChange={goToPage}
          />
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB: Primite (received invoices from SPV)                     */}
        {/* ============================================================ */}
        {CONEXIUNE_SPV_ACTIVA && (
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
        )}
      </Tabs>

      <InvoiceFromSaleDialog open={salePickerOpen} onOpenChange={setSalePickerOpen} />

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
