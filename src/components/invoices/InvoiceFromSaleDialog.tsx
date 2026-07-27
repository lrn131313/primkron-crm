import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Check, FileText, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { createInvoiceDataFromSale, useInvoices } from '@/hooks/useInvoices';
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
 * Sale picker for "+ Factură nouă". Layout cloned from CarReserveDialog
 * (the customer picker step) — click a row to select (Check icon flips
 * opacity), Anulează + Selectează in the footer. Only fires the create
 * mutation when the user clicks Selectează, mirroring the 48h-reservation
 * UX so the picker behaves like every other selection modal in the app.
 *
 * On confirm: auto-creates a DRAFT invoice prefilled via
 * `createInvoiceDataFromSale`, then navigates to the detail page so the
 * user can review + send to ANAF.
 */
export function InvoiceFromSaleDialog({ open, onOpenChange }: InvoiceFromSaleDialogProps) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();
  // Vânzarea e în euro, factura se emite în lei — conversia cere cursul BNR.
  const { exchangeRate } = useCurrency();
  const { createInvoice } = useInvoices();
  const [search, setSearch] = useState('');
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset on close (clones CarReserveDialog useEffect pattern).
  useEffect(() => {
    if (open) {
      setSearch('');
      setSelectedSaleId(null);
    }
  }, [open]);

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

  const handleConfirm = async () => {
    if (!selectedSaleId || !dealershipId) return;
    setIsSubmitting(true);
    try {
      const { invoiceData, lines } = await createInvoiceDataFromSale(
        selectedSaleId,
        dealershipId,
        exchangeRate
      );
      const created = await createInvoice.mutateAsync({ invoice: invoiceData, lines });
      onOpenChange(false);
      navigate(`/facturi/${created.id}`);
    } catch (err) {
      toast.error('Nu am putut crea factura din vânzare', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPending = isSubmitting || createInvoice.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2 text-base">
            <FileText className="h-5 w-5" />
            Selectează vânzarea pentru factură
          </DialogTitle>
          <DialogDescription>
            Factura va fi creată ca draft, prefill-uită din vânzare. O poți edita și trimite la ANAF
            după aceea.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută după client, marcă, model, VIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-sm"
            autoFocus
          />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground py-8 text-sm">
            {search ? 'Nicio vânzare nu corespunde căutării.' : 'Nu există vânzări eligibile.'}
          </div>
        ) : (
          <div className="max-h-[40vh] overflow-y-auto">
            <div>
              {filtered.map((sale) => {
                const isSelected = selectedSaleId === sale.id;
                const customerName =
                  sale.customer?.customer_type === 'business'
                    ? sale.customer?.company_name || '—'
                    : [sale.customer?.first_name, sale.customer?.last_name]
                        .filter(Boolean)
                        .join(' ') || '—';
                const carText = sale.car
                  ? `${sale.car.make} ${sale.car.model}${sale.car.year ? ` ${sale.car.year}` : ''}`
                  : '—';
                return (
                  <button
                    type="button"
                    key={sale.id}
                    onClick={() => setSelectedSaleId(isSelected ? null : sale.id)}
                    className={cn(
                      'flex items-center gap-2 px-2 py-2 w-full text-left transition-all rounded-sm',
                      isSelected ? 'bg-muted/60' : 'hover:bg-muted/40 cursor-pointer'
                    )}
                  >
                    <Check
                      className={cn('h-4 w-4 shrink-0', isSelected ? 'opacity-100' : 'opacity-0')}
                    />
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-medium truncate">
                          {customerName} · {carText}
                        </span>
                        {sale.has_invoice && (
                          <Badge
                            variant="outline"
                            className="shrink-0 border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800 gap-1 text-xs font-normal"
                          >
                            <AlertCircle className="h-3 w-3" />
                            Are factură
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {sale.sale_price ? fmt(sale.sale_price, 'EUR') : '—'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter className="pt-3 border-t">
          <Button variant="outline" size="sm" className="h-8" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          <Button
            size="sm"
            className="h-8"
            disabled={!selectedSaleId || isPending}
            onClick={handleConfirm}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Selectează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
