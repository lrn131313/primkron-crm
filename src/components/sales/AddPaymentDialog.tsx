import { AlertTriangle, Loader2, Plus, Save } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Înregistrează plată</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label htmlFor="pay-amount">Sumă (RON)</Label>
              <Input
                id="pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder={remainingAmount > 0 ? remainingAmount.toString() : '0'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="h-8 text-sm"
              />
              {method === 'cash' && Number.parseFloat(amount) > 10000 && (
                <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Atenție: Plafon numerar depășit! Limita legală este de 10.000 RON/zi per
                    persoană fizică (Legea 70/2015).
                  </span>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-type">Tip</Label>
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
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label htmlFor="pay-method">Metodă</Label>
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
            <div className="space-y-2">
              <Label htmlFor="pay-date">Data</Label>
              <Input
                id="pay-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="h-8 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pay-receipt">Nr. chitanță / factură</Label>
            <Input
              id="pay-receipt"
              value={receiptNumber}
              onChange={(e) => setReceiptNumber(e.target.value)}
              placeholder="Opțional"
              className="h-8 text-sm"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pay-notes">Note</Label>
            <Textarea
              id="pay-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opțional"
              rows={2}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-sm"
              onClick={() => setOpen(false)}
            >
              Anulează
            </Button>
            <Button type="submit" size="sm" className="h-8 text-sm" disabled={addPayment.isPending}>
              {addPayment.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Salvează
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
