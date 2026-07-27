import { Banknote, Calendar, ExternalLink, Info } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { PAYMENT_METHODS, useSalePayments } from '@/hooks/useSalePayments';
import { cn, safeFormatDate } from '@/lib/utils';

interface InvoicePaymentsTabProps {
  /** Parent sale id — payments live at the sale level. When null/undefined,
   *  the invoice was created stand-alone and there are no linked payments. */
  saleId: string | null;
}

/** Read-only payment list for the invoice's parent sale. Allocation of
 *  individual payments to specific invoices isn't tracked in the data model
 *  yet — fiscal payments are recorded at sale level. This tab surfaces what
 *  exists so the user has the full financial picture without leaving the
 *  invoice page, and points them to the sale for add/edit. */
export function InvoicePaymentsTab({ saleId }: InvoicePaymentsTabProps) {
  const fmt = useCurrencyFormat();
  const navigate = useNavigate();
  const { payments, isLoading } = useSalePayments(saleId ?? undefined);

  const totalPaid = payments
    .filter((p) => p.type !== 'refund')
    .reduce((sum, p) => sum + (p.amount ?? 0), 0);
  const totalRefunded = payments
    .filter((p) => p.type === 'refund')
    .reduce((sum, p) => sum + (p.amount ?? 0), 0);

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Banknote className="h-4 w-4 text-primary" />
          Plăți
        </h3>
        {saleId && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            onClick={() => navigate(`/vanzari/${saleId}#plati`)}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Deschide vânzarea
          </Button>
        )}
      </div>

      {!saleId ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Banknote className="h-10 w-10 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">
            Această factură nu este atașată unei vânzări. Plățile se înregistrează pe vânzare.
          </p>
        </div>
      ) : (
        <>
          {/* Info banner */}
          <div className="mb-4 flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>
              Plățile sunt înregistrate la nivel de vânzare. Pentru a adăuga, edita sau șterge
              plăți, deschide pagina vânzării.
            </span>
          </div>

          {/* Summary row */}
          {payments.length > 0 && (
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-md border border-border bg-muted/20 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Total încasat
                </p>
                <p className="text-sm font-semibold text-foreground tabular-nums mt-0.5">
                  {fmt(totalPaid, 'EUR')}
                </p>
              </div>
              {totalRefunded > 0 && (
                <div className="rounded-md border border-border bg-muted/20 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Total restituit
                  </p>
                  <p className="text-sm font-semibold text-destructive tabular-nums mt-0.5">
                    -{fmt(totalRefunded, 'EUR')}
                  </p>
                </div>
              )}
            </div>
          )}

          {isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Se încarcă…</p>
          ) : payments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Banknote className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">Nicio plată înregistrată pe vânzare.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {payments.map((payment) => {
                const methodLabel =
                  PAYMENT_METHODS.find((m) => m.value === payment.payment_method)?.label ||
                  payment.payment_method;
                return (
                  <div
                    key={payment.id}
                    className="rounded-md border border-border/60 bg-muted/30 px-3 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span
                        className={cn(
                          'text-sm font-semibold tabular-nums',
                          payment.type === 'refund' && 'text-destructive'
                        )}
                      >
                        {payment.type === 'refund' ? '- ' : '+ '}
                        {fmt(payment.amount, 'EUR')}
                      </span>
                      <span className="text-xs text-muted-foreground">{methodLabel}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                      <Calendar className="h-3 w-3" />
                      <span>{safeFormatDate(payment.payment_date, 'dd MMM yyyy')}</span>
                      {payment.receipt_number && (
                        <>
                          <span className="text-muted-foreground/40">•</span>
                          <span className="font-mono">{payment.receipt_number}</span>
                        </>
                      )}
                      {payment.notes && (
                        <>
                          <span className="text-muted-foreground/40">•</span>
                          <span className="truncate">{payment.notes}</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
