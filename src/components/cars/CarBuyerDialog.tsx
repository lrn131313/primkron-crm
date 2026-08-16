import { Check, HandCoins, Loader2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import type { Car as CarType } from '@/hooks/useCars';
import { useCustomerSearch } from '@/hooks/useCustomers';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

/**
 * „Cine cumpără mașina?" — pasul care lipsea înainte de „Vândut".
 *
 * 🟥 Meniul de status marca mașina vândută și, în aceeași mișcare, ștergea
 * cumpărătorul de pe ea (`sold_to: null`). Rezultatul: 22 de mașini vândute
 * nimănui. Fișa clientului nu știa că a cumpărat, raportul pe sursă de lead nu
 * le vedea, iar la întrebarea „cui am vândut-o?" nu exista răspuns nicăieri.
 *
 * Spre deosebire de rezervare, aici NU există varianta „fără client": dintr-o
 * vânzare ies factură, contract și garanție, iar toate trei au nevoie de un
 * nume. Paza din bază (`vanzarea_sta_lipita_de_status`) refuză oricum o intrare
 * în „Vândut" fără cumpărător — dialogul ăsta e ca să nu ajungi la refuz.
 */
interface CarBuyerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  car: CarType | null;
  onConfirm: (params: { carId: string; customerId: string }) => Promise<void>;
  isLoading?: boolean;
}

export function CarBuyerDialog({
  open,
  onOpenChange,
  car,
  onConfirm,
  isLoading: externalLoading,
}: CarBuyerDialogProps) {
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isPending = isSubmitting || externalLoading;

  useEffect(() => {
    if (open) {
      // Dacă mașina era rezervată pentru cineva, ăla e cel mai probabil și
      // cumpărătorul — se pre-bifează, dar tot trebuie confirmat.
      setSelectedCustomerId(car?.sold_to ?? null);
      setSearch('');
    }
  }, [open, car?.sold_to]);

  const debouncedSearch = useDebouncedValue(search, 300);
  const { data: filteredCustomers = [] } = useCustomerSearch(debouncedSearch, { enabled: open });

  const handleConfirm = async () => {
    if (!car || !selectedCustomerId) return;
    setIsSubmitting(true);
    try {
      await onConfirm({ carId: car.id, customerId: selectedCustomerId });
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const carLabel = car ? `${car.make} ${car.model} (${car.year}) - #${car.stock_number}` : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2 text-base">
            <HandCoins className="h-5 w-5" />
            Cine cumpără mașina?
          </DialogTitle>
          <DialogDescription>
            Alege clientul care cumpără {carLabel}. Fără el, vânzarea nu poate fi înregistrată.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută client..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-sm"
          />
        </div>

        {filteredCustomers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground py-8 text-sm">
            {search.trim()
              ? 'Niciun client găsit pentru căutarea ta.'
              : 'Nu există clienți în baza de date.'}
          </div>
        ) : (
          <div className="max-h-[40vh] overflow-y-auto">
            {filteredCustomers.map((c) => {
              const isSelected = selectedCustomerId === c.id;
              const name =
                c.customer_type === 'business'
                  ? c.company_name || '—'
                  : `${c.first_name || ''} ${c.last_name || ''}`.trim() || '—';
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setSelectedCustomerId(isSelected ? null : c.id)}
                  className={`flex items-center gap-2 px-2 py-2 w-full text-left transition-all rounded-sm ${isSelected ? 'bg-muted/60' : 'hover:bg-muted/40 cursor-pointer'}`}
                >
                  <Check
                    className={`h-4 w-4 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                  />
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-sm font-medium truncate">{name}</span>
                    <span className="text-xs text-muted-foreground truncate">
                      {c.phone || c.email || '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <DialogFooter className="pt-3 border-t">
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Anulează
          </Button>
          <Button
            size="sm"
            className="h-8"
            onClick={handleConfirm}
            disabled={isPending || !selectedCustomerId}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Marchează vândută
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
