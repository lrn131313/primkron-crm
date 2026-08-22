import { AlertTriangle, Loader2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useBnrRateLaData } from '@/hooks/useBnrRate';
import { PAYMENT_METHODS, type useSalePayments } from '@/hooks/useSalePayments';
import { effectiveLeiRate, type LeiRateMode } from '@/lib/leiConversion';

interface AddPaymentDialogProps {
  addPayment: ReturnType<typeof useSalePayments>['addPayment'];
  remainingAmount: number;
  triggerVariant?: 'default' | 'sidebar';
  /** Controlled mode — when set, the built-in trigger is hidden and the
   * caller manages open/close. Used for row-action dropdowns where the
   * dialog opens from a menu click rather than its own button. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function AddPaymentDialog({
  addPayment,
  remainingAmount,
  triggerVariant = 'default',
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: AddPaymentDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (isControlled) controlledOnOpenChange?.(next);
    else setUncontrolledOpen(next);
  };
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [type, setType] = useState<'payment' | 'refund'>('payment');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [receiptNumber, setReceiptNumber] = useState('');
  const [notes, setNotes] = useState('');
  // Implicit LEI: ăștia intră efectiv în contul din România. Euro rămâne
  // disponibil pentru dealerii care încasează direct în valută.
  const [currency, setCurrency] = useState<'RON' | 'EUR'>('RON');
  const [rateMode, setRateMode] = useState<LeiRateMode>('bnr');
  const [manualRate, setManualRate] = useState('');

  /**
   * Cursul se cere pentru DATA PLĂȚII, nu pentru ziua în care se completează
   * formularul. Oamenii înregistrează banii cu două-trei zile întârziere; luat
   * de la tastare ar fi alt număr, iar fiind înghețat n-ar mai putea fi corectat.
   *
   * `bnr.date` poate fi ANTERIOARĂ zilei alese — weekendul n-are curs propriu,
   * se ia ultimul publicat (art. 290 Cod fiscal). Se arată ca atare, ca omul să
   * vadă cărei zile îi aparține cursul pe care îl îngheață.
   */
  const { data: bnr } = useBnrRateLaData(date);
  const cursEfectiv = effectiveLeiRate({
    mode: rateMode,
    bnrRate: bnr?.rate ?? null,
    manualRate: Number.parseFloat(manualRate) || null,
  });
  /**
   * Prețul vânzării e în EURO, iar banii intră de obicei în lei. Deci ORICE
   * încasare are nevoie de curs: fie ca să afle câți lei valorează euro
   * încasați, fie ca să afle ce parte din datoria în euro sting leii primiți.
   */
  const cursLipsa = cursEfectiv == null;
  const numAmount = Number.parseFloat(amount);
  const sumaValida = Number.isFinite(numAmount) && numAmount > 0;
  /** Cât face încasarea în lei — indiferent în ce monedă a fost tastată. */
  const valoareaInLei =
    !sumaValida || cursEfectiv == null
      ? null
      : currency === 'EUR'
        ? numAmount * cursEfectiv
        : numAmount;
  const echivalent =
    !sumaValida || cursEfectiv == null
      ? null
      : currency === 'EUR'
        ? `≈ ${Math.round(numAmount * cursEfectiv).toLocaleString('ro-RO')} lei`
        : `≈ ${(numAmount / cursEfectiv).toLocaleString('ro-RO', { maximumFractionDigits: 2 })} € din datorie`;

  const reset = () => {
    setAmount('');
    setMethod('bank_transfer');
    setType('payment');
    setDate(new Date().toISOString().split('T')[0]);
    setReceiptNumber('');
    setNotes('');
    setCurrency('RON');
    setRateMode('bnr');
    setManualRate('');
  };

  const handleSubmit = () => {
    if (!numAmount || numAmount <= 0) return;
    // Fără curs, suma n-are echivalent în cealaltă monedă. Salvată așa, ar
    // rămâne pe jumătate calculată — și înghețată în starea aia.
    if (cursLipsa) return;

    addPayment.mutate(
      {
        amount: numAmount,
        payment_method: method,
        type,
        payment_date: date,
        receipt_number: receiptNumber || null,
        notes: notes || null,
        currency,
        exchange_rate: cursEfectiv,
        rate_mode: rateMode,
        // Ziua căreia îi aparține cursul, nu ziua plății: pot să difere când
        // plata a picat în weekend.
        rate_date: bnr?.date ?? null,
      },
      {
        onSuccess: () => {
          reset();
          setOpen(false);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          {triggerVariant === 'sidebar' ? (
            <Button variant="outline" size="sm" className="w-full justify-start gap-2">
              <Plus className="h-4 w-4" />
              Adaugă plată
            </Button>
          ) : (
            <Button size="sm" className="h-8 gap-1.5 text-sm">
              <Plus className="h-4 w-4" />
              Adaugă plată
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Înregistrează plată</DialogTitle>
          {/* Și pentru cititoarele de ecran: Radix cerea un `Description` pe
              orice `DialogContent`, iar dialogul ăsta n-avea niciunul. */}
          <DialogDescription>
            Cursul se ia din ziua plății și rămâne înghețat pe încasare — nu se mai poate schimba
            după salvare.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amount" className="text-sm">
                Sumă încasată
              </Label>
              <Input
                id="pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder={remainingAmount > 0 ? remainingAmount.toString() : '0'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-currency" className="text-sm">
                Monedă
              </Label>
              <Select value={currency} onValueChange={(v) => setCurrency(v as 'RON' | 'EUR')}>
                <SelectTrigger id="pay-currency" className="h-8 w-24 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RON">RON</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            {echivalent && <p className="text-xs text-muted-foreground">{echivalent}</p>}
            {/* Plafonul legal e în LEI, deci se compară valoarea în lei — o
                încasare de 2.500 € e peste plafon, chiar dacă cifra e sub
                10.000. Înainte se compara numărul brut, oricare ar fi fost
                moneda. */}
            {method === 'cash' && valoareaInLei != null && valoareaInLei > 10000 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Atenție: Plafon numerar depășit! Limita legală este de 10.000 RON/zi per persoană
                  fizică (Legea 70/2015).
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pay-type" className="text-sm">
                Tip
              </Label>
              <Select value={type} onValueChange={(v) => setType(v as 'payment' | 'refund')}>
                <SelectTrigger id="pay-type" className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="payment">Plată</SelectItem>
                  <SelectItem value="refund">Rambursare</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-method" className="text-sm">
                Metodă
              </Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger id="pay-method" className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm">Data</Label>
            <DatePicker value={date} onChange={setDate} className="h-8 text-sm" />
          </div>

          {/* Cursul se îngheață aici și nu se mai poate schimba niciodată —
              baza refuză rescrierea (`prevent_payment_fx_overwrite`). De asta
              e arătat pe față, cu ziua căreia îi aparține, înainte de salvare. */}
          <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
            <p className="text-sm font-medium">Curs de conversie</p>
            <div className="space-y-1.5">
              {(
                [
                  {
                    valoare: 'bnr' as const,
                    eticheta: bnr?.rate
                      ? `Curs BNR (${bnr.rate.toFixed(4)} lei/€)`
                      : 'Curs BNR (indisponibil)',
                  },
                  {
                    valoare: 'bnr_plus1' as const,
                    eticheta: bnr?.rate
                      ? `Curs BNR +1% (${(bnr.rate * 1.01).toFixed(4)} lei/€)`
                      : 'Curs BNR +1% (indisponibil)',
                  },
                  { valoare: 'manual' as const, eticheta: 'Curs manual' },
                ] as const
              ).map((optiune) => (
                <label
                  key={optiune.valoare}
                  className="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="radio"
                    name="curs-incasare"
                    checked={rateMode === optiune.valoare}
                    onChange={() => setRateMode(optiune.valoare)}
                    className="h-3.5 w-3.5"
                  />
                  <span>{optiune.eticheta}</span>
                </label>
              ))}
            </div>

            {rateMode === 'manual' && (
              <Input
                type="number"
                step="0.0001"
                min="0.0001"
                placeholder="5,2460"
                value={manualRate}
                onChange={(e) => setManualRate(e.target.value)}
                className="h-8 text-sm"
              />
            )}

            {cursLipsa ? (
              <p className="text-xs text-destructive">
                Fără curs, încasarea nu poate fi transformată în lei. Alege „Curs manual" sau
                încearcă din nou.
              </p>
            ) : (
              /* Ziua cursului, nu ziua plății: weekendul n-are curs propriu,
                 deci o încasare de sâmbătă îl folosește pe cel de vineri
                 (art. 290 Cod fiscal — „ultimul curs comunicat"). */
              <p className="text-xs text-muted-foreground">
                Se îngheață {cursEfectiv?.toFixed(4)} lei/€
                {bnr?.date && rateMode !== 'manual' ? ` — cursul BNR din ${bnr.date}` : ''}.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-receipt" className="text-sm">
              Nr. chitanță / factură
            </Label>
            <Input
              id="pay-receipt"
              value={receiptNumber}
              onChange={(e) => setReceiptNumber(e.target.value)}
              placeholder="Opțional"
              className="h-8 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-notes" className="text-sm">
              Note
            </Label>
            <Textarea
              id="pay-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opțional"
              rows={2}
              className="text-sm resize-none min-h-[56px]"
            />
          </div>
        </div>

        <DialogFooter className="pt-1">
          <Button variant="outline" className="h-8" onClick={() => setOpen(false)}>
            Anulează
          </Button>
          {/* Blocat și fără curs: o încasare salvată fără el ar rămâne pe
              jumătate calculată, iar cursul se îngheață la scriere — deci n-ar
              mai putea fi completat după. */}
          <Button
            className="h-8"
            onClick={handleSubmit}
            disabled={addPayment.isPending || cursLipsa}
          >
            {addPayment.isPending ? (
              <>
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                Se salvează...
              </>
            ) : (
              'Salvează'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
