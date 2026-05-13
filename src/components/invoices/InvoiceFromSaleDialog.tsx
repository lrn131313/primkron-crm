import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, Car, FileText, Loader2, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { createInvoiceDataFromSale, useInvoices } from '@/hooks/useInvoices';
import { getStatusLabel as getSaleStatusLabel } from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface EligibleSale {
  id: string;
  status: string;
  sale_price: number | null;
  updated_at: string;
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number | null;
    vin: string | null;
  } | null;
  /** True if this sale already has a non-cancelled standard/advance invoice. */
  has_invoice: boolean;
}

interface InvoiceFromSaleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Sale picker for "+ Factură nouă". Lists every active sale in the
 * dealership (status != pierdut, has car + customer), flags ones that
 * already have an invoice, and on selection auto-creates a DRAFT
 * invoice prefilled via `createInvoiceDataFromSale` then navigates to
 * the detail page so the user can review + send to ANAF.
 *
 * Replaces the legacy /facturi/nou redirect that pointed at the Contracts
 * wizard — wrong destination entirely.
 */
export function InvoiceFromSaleDialog({ open, onOpenChange }: InvoiceFromSaleDialogProps) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();
  const { createInvoice } = useInvoices();
  const [search, setSearch] = useState('');
  const [creatingFor, setCreatingFor] = useState<string | null>(null);

  const { data: sales = [], isLoading } = useQuery({
    queryKey: ['invoice-sale-picker', dealershipId],
    enabled: !!dealershipId && open,
    staleTime: 30_000,
    queryFn: async (): Promise<EligibleSale[]> => {
      if (!dealershipId) return [];
      // Sales eligible for invoicing: any active sale with a car + customer.
      // We deliberately don't restrict by status — dealers sometimes invoice
      // earlier (advance invoice at signing, etc). Pierdut sales are excluded.
      const { data: saleRows, error } = await supabase
        .from('sales')
        .select(
          `id, status, sale_price, updated_at,
           customer:customers!customer_id(id, first_name, last_name, company_name, customer_type),
           car:cars!car_id(id, make, model, year, vin)`
        )
        .eq('dealership_id', dealershipId)
        .neq('status', 'pierdut')
        .not('car_id', 'is', null)
        .not('customer_id', 'is', null)
        .order('updated_at', { ascending: false })
        .limit(100);
      if (error) throw error;

      const ids = (saleRows ?? []).map((s) => s.id);
      let invoicedSet = new Set<string>();
      if (ids.length > 0) {
        const { data: invRows } = await supabase
          .from('invoices')
          .select('sale_id')
          .in('sale_id', ids)
          .is('deleted_at', null)
          .neq('anaf_status', 'cancelled')
          .in('invoice_type', ['standard', 'advance']);
        invoicedSet = new Set((invRows ?? []).map((r) => r.sale_id).filter(Boolean) as string[]);
      }

      return (saleRows ?? []).map((s) => ({
        id: s.id as string,
        status: s.status as string,
        sale_price: s.sale_price as number | null,
        updated_at: s.updated_at as string,
        customer: s.customer as EligibleSale['customer'],
        car: s.car as EligibleSale['car'],
        has_invoice: invoicedSet.has(s.id as string),
      }));
    },
  });

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return sales;
    return sales.filter((s) => {
      const customerName =
        s.customer?.customer_type === 'business'
          ? s.customer?.company_name || ''
          : [s.customer?.first_name, s.customer?.last_name].filter(Boolean).join(' ');
      const carText = s.car
        ? `${s.car.make} ${s.car.model} ${s.car.year ?? ''} ${s.car.vin ?? ''}`
        : '';
      return customerName.toLowerCase().includes(needle) || carText.toLowerCase().includes(needle);
    });
  }, [sales, search]);

  const handlePick = async (sale: EligibleSale) => {
    if (!dealershipId) return;
    setCreatingFor(sale.id);
    try {
      const { invoiceData, lines } = await createInvoiceDataFromSale(sale.id, dealershipId);
      const created = await createInvoice.mutateAsync({ invoice: invoiceData, lines });
      onOpenChange(false);
      // Reset for next open.
      setSearch('');
      navigate(`/facturi/${created.id}`);
    } catch (err) {
      toast.error('Nu am putut crea factura din vânzare', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setCreatingFor(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-0 p-0">
        <DialogHeader className="px-5 pt-5 pb-3 border-b">
          <DialogTitle className="text-base">Selectează vânzarea pentru factură</DialogTitle>
          <DialogDescription className="text-xs">
            Factura va fi creată ca draft, prefill-uită din vânzare. O poți edita și trimite la ANAF
            după aceea.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 pt-3 pb-2 border-b">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Caută după client, marcă, model, VIN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-sm"
              autoFocus
            />
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto">
          {isLoading ? (
            <div className="p-5 space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Car className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">
                {search ? 'Nicio vânzare nu corespunde căutării.' : 'Nu există vânzări eligibile.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {filtered.map((sale) => {
                const customerName =
                  sale.customer?.customer_type === 'business'
                    ? sale.customer?.company_name || '—'
                    : [sale.customer?.first_name, sale.customer?.last_name]
                        .filter(Boolean)
                        .join(' ') || '—';
                const isCreating = creatingFor === sale.id;
                return (
                  <li key={sale.id}>
                    <button
                      type="button"
                      disabled={isCreating || createInvoice.isPending}
                      onClick={() => handlePick(sale)}
                      className={cn(
                        'w-full px-5 py-3 flex items-start gap-3 text-left transition-colors',
                        'hover:bg-muted/50 disabled:opacity-50 disabled:cursor-wait',
                        sale.has_invoice && 'bg-amber-50/30 dark:bg-amber-950/10'
                      )}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{customerName}</span>
                          <Badge
                            variant="outline"
                            className="text-[10px] uppercase tracking-wider shrink-0"
                          >
                            {getSaleStatusLabel(sale.status)}
                          </Badge>
                          {sale.has_invoice && (
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase tracking-wider shrink-0 border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800 gap-1"
                            >
                              <AlertCircle className="h-3 w-3" />
                              Are factură
                            </Badge>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="truncate">
                            {sale.car
                              ? `${sale.car.make} ${sale.car.model}${sale.car.year ? ` ${sale.car.year}` : ''}`
                              : '—'}
                          </span>
                          {sale.car?.vin && (
                            <span className="font-mono truncate">{sale.car.vin}</span>
                          )}
                          <span>
                            {format(new Date(sale.updated_at), 'dd MMM yyyy', { locale: ro })}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums">
                          {sale.sale_price ? fmt(sale.sale_price) : '—'}
                        </span>
                        {isCreating ? (
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : (
                          <FileText className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-sm"
            onClick={() => onOpenChange(false)}
          >
            Anulează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
