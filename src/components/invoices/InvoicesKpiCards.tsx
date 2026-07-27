import { CloudUpload, FileText, HandCoins, Receipt } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useInvoiceKpis } from '@/hooks/useInvoices';

/**
 * KPI strip above the /facturi tabs. Four cards driven by the
 * `get_invoice_kpis` RPC (single round-trip) for the current calendar
 * month. Mirrors the CustomersKpiCards layout — icon + value + label —
 * with currency formatting on money KPIs and tabular numerals so the
 * column rhythm stays clean.
 */
export function InvoicesKpiCards() {
  const fmt = useCurrencyFormat();
  const { data, isLoading } = useInvoiceKpis();

  const cards = [
    {
      label: 'Total facturat',
      // SUM(invoices.total_with_vat) în RPC-ul get_invoice_kpis — lei.
      value: data ? fmt(data.total_invoiced, 'RON') : null,
      icon: FileText,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Total încasat',
      // SUM(sale_payments.amount) în RPC — plățile pe vânzări sunt în EURO.
      value: data ? fmt(data.total_collected, 'EUR') : null,
      icon: HandCoins,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'De încasat',
      // RPC-ul calculează total_invoiced (RON) − total_collected (EUR) fără
      // conversie — cifra e nominal în lei, dar termenul scăzut e în euro.
      // Amestecul se repară în RPC (cu curs explicit), nu prin etichetă.
      value: data ? fmt(data.total_outstanding, 'RON') : null,
      icon: Receipt,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Trimise la ANAF',
      value: data ? String(data.sent_to_anaf) : null,
      icon: CloudUpload,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-4 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                {isLoading || card.value === null ? (
                  <Skeleton className="h-5 w-20" />
                ) : (
                  <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                )}
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
