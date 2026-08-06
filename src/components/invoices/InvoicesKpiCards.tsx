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
      // RPC-ul aduce în LEI și facturile emise în euro (cele generate automat
      // din vânzări), cu cursul înghețat pe factură. Înainte le aduna orb.
      value: data ? fmt(data.total_invoiced, 'RON') : null,
      icon: FileText,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
      nota:
        data && data.facturi_fara_curs > 0
          ? `${data.facturi_fara_curs} ${data.facturi_fara_curs === 1 ? 'factură necontabilizată' : 'facturi necontabilizate'} (curs indisponibil)`
          : null,
    },
    {
      label: 'Total încasat',
      // `sale_payments.amount` e în EURO, dar RPC-ul îl aduce în LEI cu cursul
      // înghețat pe factură, ca să poată sta lângă „Total facturat".
      value: data ? fmt(data.total_collected, 'RON') : null,
      icon: HandCoins,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'De încasat',
      // Soldul se socotește pe TOT istoricul, nu pe perioada aleasă: banii
      // intrați în august pot plăti o factură din mai, iar factura din august
      // se încasează în octombrie. „Facturat în perioadă − încasat în perioadă"
      // scădea două grupuri de dosare diferite și nu era un sold.
      value: data ? fmt(data.total_outstanding, 'RON') : null,
      icon: Receipt,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
      nota:
        data && data.plati_fara_curs > 0
          ? // Când o plată n-a putut fi convertită, ea lipsește din „încasat",
            // deci restul de încasat e mai mare decât în realitate.
            `${data.plati_fara_curs} ${data.plati_fara_curs === 1 ? 'plată necontabilizată' : 'plăți necontabilizate'} (curs indisponibil)`
          : data && data.total_outstanding < 0
            ? // Negativ e o stare reală, nu un defect: s-au încasat bani pentru
              // care încă nu s-a emis factură. Vechea formulă îl tăia la zero,
              // adică arăta exact ca „totul e la zi".
              'Încasat mai mult decât s-a facturat — sunt avansuri fără factură emisă'
            : null,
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
                {'nota' in card && card.nota ? (
                  <p className="text-[11px] leading-tight text-amber-700 dark:text-amber-400">
                    {card.nota}
                  </p>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
