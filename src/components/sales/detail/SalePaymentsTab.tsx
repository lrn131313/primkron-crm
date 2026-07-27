import { Banknote, Calendar, Pencil, Trash2 } from 'lucide-react';

import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
import { Button } from '@/components/ui/button';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { PAYMENT_METHODS, type SalePayment, type useSalePayments } from '@/hooks/useSalePayments';
import { cn, safeFormatDate } from '@/lib/utils';
import { EmptyTabState } from './SaleDetailFields';

interface SalePaymentsTabProps {
  saleStatus: string;
  remainingAmount: number;
  payments: SalePayment[];
  addPayment: ReturnType<typeof useSalePayments>['addPayment'];
  onViewPayment: (payment: SalePayment) => void;
  onEditPayment: (payment: SalePayment) => void;
  onDeletePayment: (payment: SalePayment) => void;
}

export function SalePaymentsTab({
  saleStatus,
  remainingAmount,
  payments,
  addPayment,
  onViewPayment,
  onEditPayment,
  onDeletePayment,
}: SalePaymentsTabProps) {
  const fmt = useCurrencyFormat();
  const isCancelled = saleStatus === 'pierdut';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Banknote className="h-4 w-4 text-primary" />
          Plăți
        </h3>
        {!isCancelled && (
          <AddPaymentDialog addPayment={addPayment} remainingAmount={remainingAmount} />
        )}
      </div>
      {payments.length === 0 ? (
        <EmptyTabState icon={Banknote} message="Nicio plată înregistrată." />
      ) : (
        <div className="space-y-3">
          {payments.map((payment) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: view dialog trigger
            // biome-ignore lint/a11y/noStaticElementInteractions: card click area
            <div
              key={payment.id}
              className="group rounded-md border border-border/60 bg-muted/30 p-3 transition-all hover:border-border hover:shadow-sm cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0" onClick={() => onViewPayment(payment)}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={cn(
                        'text-sm font-medium',
                        payment.type === 'refund' && 'text-red-600'
                      )}
                    >
                      {payment.type === 'refund' ? '- ' : '+ '}
                      {fmt(payment.amount, 'EUR')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {safeFormatDate(payment.payment_date, 'dd MMM yyyy')}
                    </span>
                    <span className="text-muted-foreground/40">•</span>
                    <span>
                      {PAYMENT_METHODS.find((method) => method.value === payment.payment_method)
                        ?.label || payment.payment_method}
                    </span>
                    {payment.receipt_number && (
                      <>
                        <span className="text-muted-foreground/40">•</span>
                        <span>{payment.receipt_number}</span>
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
                {!isCancelled && (
                  <div className="flex gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditPayment(payment);
                      }}
                      aria-label="Editează plata"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePayment(payment);
                      }}
                      aria-label="Șterge plata"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
