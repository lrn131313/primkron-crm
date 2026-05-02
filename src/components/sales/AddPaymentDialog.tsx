import { AlertTriangle, Loader2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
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
import { PAYMENT_METHODS, type useSalePayments } from '@/hooks/useSalePayments';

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

  const reset = () => {
    setAmount('');
    setMethod('bank_transfer');
    setType('payment');
    setDate(new Date().toISOString().split('T')[0]);
    setReceiptNumber('');
    setNotes('');
  };

  const handleSubmit = () => {
    const numAmount = Number.parseFloat(amount);
    if (!numAmount || numAmount <= 0) return;

    addPayment.mutate(
      {
        amount: numAmount,
        payment_method: method,
        type,
        payment_date: date,
        receipt_number: receiptNumber || null,
        notes: notes || null,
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
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pay-amount" className="text-sm">
              Sumă (RON)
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
            {method === 'cash' && Number.parseFloat(amount) > 10000 && (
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
          <Button className="h-8" onClick={handleSubmit} disabled={addPayment.isPending}>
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
