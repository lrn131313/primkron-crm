import { Banknote, Trash2 } from 'lucide-react';

import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
import { PaymentActionButtons } from '@/components/sales/PaymentViewEditDialog';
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
  const isCancelled = saleStatus === 'cancelled';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Banknote className="h-4 w-4 text-primary" />
          Plăți ({payments.length})
        </h3>
        {!isCancelled && (
          <AddPaymentDialog addPayment={addPayment} remainingAmount={remainingAmount} />
        )}
      </div>
      {payments.length === 0 ? (
        <EmptyTabState icon={Banknote} message="Nicio plată înregistrată." />
      ) : (
        <div className="space-y-2">
          {payments.map((payment) => (
            <div
              key={payment.id}
              className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 p-3 transition-colors hover:bg-muted/50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={cn(
                      'text-sm font-medium',
                      payment.type === 'refund' && 'text-red-600'
                    )}
                  >
                    {payment.type === 'refund' ? '- ' : '+ '}
                    {fmt(payment.amount)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {PAYMENT_METHODS.find((method) => method.value === payment.payment_method)
                      ?.label || payment.payment_method}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {safeFormatDate(payment.payment_date, 'dd MMM yyyy')}
                  {payment.receipt_number && ` · ${payment.receipt_number}`}
                  {payment.notes && ` · ${payment.notes}`}
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <PaymentActionButtons
                  onView={() => onViewPayment(payment)}
                  onEdit={!isCancelled ? () => onEditPayment(payment) : undefined}
                />
                {!isCancelled && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => onDeletePayment(payment)}
                    title="Șterge"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
