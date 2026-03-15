import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Banknote,
  Calendar,
  CreditCard,
  Eye,
  FileText,
  Loader2,
  MessageSquare,
  Pencil,
  Tag,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { PAYMENT_METHODS, type SalePayment } from '@/hooks/useSalePayments';

interface PaymentViewEditDialogProps {
  payment: SalePayment;
  mode: 'view' | 'edit';
  onClose: () => void;
  onSave?: (paymentId: string, data: Partial<SalePayment>) => void;
  isSaving?: boolean;
}

function formatAmount(amount: number, type: string) {
  const formatted = amount.toLocaleString('ro-RO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  if (type === 'refund') {
    return `-${formatted} RON`;
  }
  return `${formatted} RON`;
}

function PaymentViewContent({ payment, onClose }: { payment: SalePayment; onClose: () => void }) {
  const methodLabel =
    PAYMENT_METHODS.find((m) => m.value === payment.payment_method)?.label ??
    payment.payment_method;
  const isRefund = payment.type === 'refund';

  return (
    <>
      <div className="space-y-1">
        <div className="flex items-center gap-3 py-2">
          <Banknote className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm text-muted-foreground w-24 shrink-0">Sumă</span>
          <span className={`text-sm font-medium ${isRefund ? 'text-destructive' : ''}`}>
            {formatAmount(payment.amount, payment.type)}
          </span>
        </div>
        <div className="flex items-center gap-3 py-2">
          <Tag className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm text-muted-foreground w-24 shrink-0">Tip</span>
          <span className="text-sm font-medium">
            {payment.type === 'refund' ? 'Refund' : payment.type === 'advance' ? 'Avans' : 'Plată'}
          </span>
        </div>
        <div className="flex items-center gap-3 py-2">
          <CreditCard className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm text-muted-foreground w-24 shrink-0">Metodă</span>
          <span className="text-sm font-medium">{methodLabel}</span>
        </div>
        <div className="flex items-center gap-3 py-2">
          <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm text-muted-foreground w-24 shrink-0">Data</span>
          <span className="text-sm font-medium">
            {format(new Date(payment.payment_date), 'dd MMM yyyy', { locale: ro })}
          </span>
        </div>
        {payment.receipt_number && (
          <div className="flex items-center gap-3 py-2">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="text-sm text-muted-foreground w-24 shrink-0">Chitanță</span>
            <span className="text-sm font-medium">{payment.receipt_number}</span>
          </div>
        )}
        {payment.notes && (
          <div className="flex items-start gap-3 py-2">
            <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <span className="text-sm text-muted-foreground w-24 shrink-0">Note</span>
            <span className="text-sm font-medium">{payment.notes}</span>
          </div>
        )}
      </div>

      {payment.created_at && (
        <>
          <Separator />
          <div className="flex items-center justify-end">
            <span className="text-xs text-muted-foreground">
              {format(new Date(payment.created_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
            </span>
          </div>
        </>
      )}
    </>
  );
}

function PaymentEditForm({
  payment,
  onClose,
  onSave,
  isSaving,
}: {
  payment: SalePayment;
  onClose: () => void;
  onSave?: (paymentId: string, data: Partial<SalePayment>) => void;
  isSaving?: boolean;
}) {
  const [amount, setAmount] = useState(payment.amount.toString());
  const [method, setMethod] = useState(payment.payment_method);
  const [type, setType] = useState<'payment' | 'refund'>(payment.type as 'payment' | 'refund');
  const [date, setDate] = useState(payment.payment_date);
  const [receiptNumber, setReceiptNumber] = useState(payment.receipt_number || '');
  const [notes, setNotes] = useState(payment.notes || '');

  useEffect(() => {
    setAmount(payment.amount.toString());
    setMethod(payment.payment_method);
    setType(payment.type as 'payment' | 'refund');
    setDate(payment.payment_date);
    setReceiptNumber(payment.receipt_number || '');
    setNotes(payment.notes || '');
  }, [payment]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSave) return;
    onSave(payment.id, {
      amount: Number.parseFloat(amount),
      payment_method: method,
      type,
      payment_date: date,
      receipt_number: receiptNumber || null,
      notes: notes || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Sumă (RON)</Label>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label>Tip</Label>
          <Select value={type} onValueChange={(v) => setType(v as 'payment' | 'refund')}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="payment">Plată</SelectItem>
              <SelectItem value="advance">Avans</SelectItem>
              <SelectItem value="refund">Refund</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Metodă</Label>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger>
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
          <Label>Data</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Nr. chitanță / factură</Label>
        <Input
          value={receiptNumber}
          onChange={(e) => setReceiptNumber(e.target.value)}
          placeholder="Opțional"
        />
      </div>

      <div className="space-y-2">
        <Label>Note</Label>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Opțional"
          rows={2}
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Anulează
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Salvează
        </Button>
      </div>
    </form>
  );
}

export function PaymentViewEditDialog({
  payment,
  mode,
  onClose,
  onSave,
  isSaving,
}: PaymentViewEditDialogProps) {
  const isView = mode === 'view';

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isView ? 'Detalii plată' : 'Editare plată'}</DialogTitle>
        </DialogHeader>
        {isView ? (
          <PaymentViewContent payment={payment} onClose={onClose} />
        ) : (
          <PaymentEditForm
            payment={payment}
            onClose={onClose}
            onSave={onSave}
            isSaving={isSaving}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PaymentActionButtons({
  onView,
  onEdit,
}: {
  onView: () => void;
  onEdit?: () => void;
}) {
  return (
    <div className="flex items-center gap-0.5 shrink-0">
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-muted-foreground hover:text-foreground"
        onClick={onView}
        title="Vezi detalii"
      >
        <Eye className="h-3.5 w-3.5" />
      </Button>
      {onEdit && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-foreground"
          onClick={onEdit}
          title="Editează"
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
