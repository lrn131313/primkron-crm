import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckCircle2, Loader2, PauseCircle, ReceiptText, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type InvoiceSeries,
  useDeleteInvoiceSeries,
  useInvoiceSeries,
  useToggleInvoiceSeries,
  useUpdateInvoiceSeries,
} from '@/hooks/useInvoiceSeries';
import { AddInvoiceSeriesDialog } from './AddInvoiceSeriesDialog';

/* ───────────────────────── Inline Edit Cell ───────────────────────── */

function InlineEditCell({
  series,
  field,
  value,
  type = 'text',
}: {
  series: InvoiceSeries;
  field: 'prefix' | 'description' | 'declared_at';
  value: string;
  type?: 'text' | 'date';
}) {
  const [localValue, setLocalValue] = useState(value);
  const updateSeries = useUpdateInvoiceSeries();
  const prevValueRef = useRef(value);

  // Keep local state in sync when external data changes
  if (prevValueRef.current !== value) {
    prevValueRef.current = value;
    setLocalValue(value);
  }

  const disabled = field === 'prefix' && series.current_number > 0;
  const today = new Date().toISOString().slice(0, 10);

  const handleBlur = () => {
    const trimmed = localValue.trim();
    if (trimmed === value) return;
    updateSeries.mutate({ id: series.id, [field]: trimmed || null });
  };

  return (
    <Input
      type={type}
      value={localValue}
      onChange={(e) => setLocalValue(e.target.value)}
      onBlur={handleBlur}
      disabled={disabled}
      className={field === 'prefix' ? 'w-24 font-mono' : field === 'declared_at' ? 'w-36' : 'w-44'}
      max={type === 'date' ? today : undefined}
      maxLength={field === 'prefix' ? 10 : undefined}
    />
  );
}

/* ───────────────────────── Series Actions ──────────────────────────── */

function SeriesActions({ series }: { series: InvoiceSeries }) {
  const toggleSeries = useToggleInvoiceSeries();
  const deleteSeries = useDeleteInvoiceSeries();

  return (
    <div className="flex items-center gap-1">
      {series.is_active ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="text-muted-foreground">
              <PauseCircle className="h-4 w-4 mr-1" />
              Dezactivează
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Dezactivează seria {series.prefix}?</AlertDialogTitle>
              <AlertDialogDescription>
                Dezactivarea oprește emiterea facturilor pe această serie. Facturile storno vor
                putea folosi în continuare seria originală.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Anulează</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => toggleSeries.mutate({ id: series.id, is_active: false })}
              >
                {toggleSeries.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                Dezactivează
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => toggleSeries.mutate({ id: series.id, is_active: true })}
          disabled={toggleSeries.isPending}
        >
          <CheckCircle2 className="h-4 w-4 mr-1" />
          Activează
        </Button>
      )}

      {series.current_number === 0 && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
              <Trash2 className="h-4 w-4" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Șterge seria {series.prefix}?</AlertDialogTitle>
              <AlertDialogDescription>
                Seria nu a fost folosită și poate fi ștearsă definitiv. Acțiunea este ireversibilă.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Anulează</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteSeries.mutate(series.id)}
              >
                {deleteSeries.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                Șterge
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

/* ───────────────────────── Helpers ─────────────────────────────────── */

function formatDeclaredAt(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy', { locale: ro });
  } catch {
    return '—';
  }
}

/* ───────────────────────── Main Component ─────────────────────────── */

export function InvoiceSeriesCard() {
  const { data: seriesList, isLoading } = useInvoiceSeries();

  return (
    <Card>
      <CardHeader className="shrink-0 pb-3">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base flex items-center gap-2">
              <ReceiptText className="h-5 w-5" />
              Serii Facturi Fiscale
            </CardTitle>
            <CardDescription>
              Serii declarate la ANAF pentru numerotarea facturilor fiscale. Numerotarea este
              secvențială și fără goluri.
            </CardDescription>
          </div>
          <AddInvoiceSeriesDialog />
        </div>
      </CardHeader>

      <CardContent>
        {/* Loading */}
        {isLoading && (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-10 w-24" />
                <Skeleton className="h-10 w-44" />
                <Skeleton className="h-10 w-20" />
                <Skeleton className="h-10 w-36" />
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-8 w-28" />
              </div>
            ))}
          </div>
        )}

        {/* Empty */}
        {!isLoading && (!seriesList || seriesList.length === 0) && (
          <div className="py-16 text-center">
            <div className="rounded-full bg-muted p-4 mx-auto w-fit">
              <ReceiptText className="h-12 w-12 text-muted-foreground" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">Nicio serie de facturi configurată.</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Adăugați o serie pentru a putea emite facturi fiscale.
            </p>
          </div>
        )}

        {/* Desktop Table */}
        {!isLoading && seriesList && seriesList.length > 0 && (
          <>
            <div className="hidden md:block rounded-md border overflow-auto">
              <Table className="table-fixed w-full">
                <colgroup>
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '24%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '22%' }} />
                </colgroup>
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                      Prefix
                    </TableHead>
                    <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                      Descriere
                    </TableHead>
                    <TableHead className="h-12 px-4 text-center font-medium text-muted-foreground">
                      Nr. Curent
                    </TableHead>
                    <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                      Declarată la
                    </TableHead>
                    <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                      Status
                    </TableHead>
                    <TableHead className="h-12 px-4 text-right font-medium text-muted-foreground">
                      Acțiuni
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {seriesList.map((s) => (
                    <TableRow key={s.id} className="border-b">
                      {/* Prefix */}
                      <TableCell className="p-4 align-middle">
                        {s.current_number > 0 ? (
                          <Badge variant="outline" className="rounded-md font-mono text-sm">
                            {s.prefix}
                          </Badge>
                        ) : (
                          <InlineEditCell series={s} field="prefix" value={s.prefix} />
                        )}
                      </TableCell>

                      {/* Descriere */}
                      <TableCell className="p-4 align-middle">
                        <InlineEditCell
                          series={s}
                          field="description"
                          value={s.description ?? ''}
                        />
                      </TableCell>

                      {/* Nr. Curent */}
                      <TableCell className="p-4 align-middle text-center font-mono">
                        {s.current_number}
                      </TableCell>

                      {/* Declarată la */}
                      <TableCell className="p-4 align-middle">
                        <InlineEditCell
                          series={s}
                          field="declared_at"
                          value={s.declared_at ?? ''}
                          type="date"
                        />
                      </TableCell>

                      {/* Status */}
                      <TableCell className="p-4 align-middle">
                        {s.is_active ? (
                          <Badge className="bg-green-500/10 text-green-700 border-green-500/20 hover:bg-green-500/10">
                            Activă
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Inactivă</Badge>
                        )}
                      </TableCell>

                      {/* Acțiuni */}
                      <TableCell className="p-4 align-middle text-right">
                        <SeriesActions series={s} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Cards */}
            <div className="grid gap-3 md:hidden">
              {seriesList.map((s) => (
                <div key={s.id} className="rounded-md border p-3">
                  <div className="space-y-3">
                    {/* Header: prefix + status */}
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="rounded-md font-mono text-sm">
                        {s.prefix}
                      </Badge>
                      {s.is_active ? (
                        <Badge className="bg-green-500/10 text-green-700 border-green-500/20 hover:bg-green-500/10">
                          Activă
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Inactivă</Badge>
                      )}
                    </div>

                    {/* Current number */}
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Nr. Curent</span>
                      <span className="font-mono">{s.current_number}</span>
                    </div>

                    {/* Description */}
                    {s.description && (
                      <p className="text-sm text-muted-foreground">{s.description}</p>
                    )}

                    {/* Declared date */}
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Declarată la</span>
                      <span>{formatDeclaredAt(s.declared_at)}</span>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end pt-1 border-t">
                      <SeriesActions series={s} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
