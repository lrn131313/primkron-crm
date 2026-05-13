import { Loader2, RotateCcw } from 'lucide-react';
import { useState } from 'react';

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
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { useCreateStornoInvoice } from '@/hooks/useCreateStornoInvoice';
import type { Invoice } from '@/hooks/useInvoices';
import { isValidStornoDate } from '@/lib/stornoValidation';

interface StornoInvoiceDialogProps {
  invoice: Invoice & { has_storno: boolean };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatCurrency(value: number, currency: string) {
  return new Intl.NumberFormat('ro-RO', { style: 'currency', currency }).format(value);
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function StornoInvoiceDialog({ invoice, open, onOpenChange }: StornoInvoiceDialogProps) {
  const [issueDate, setIssueDate] = useState(todayISO);
  const [stornoReason, setStornoReason] = useState('');
  const [notes, setNotes] = useState('');

  const createStorno = useCreateStornoInvoice();

  const dateValid = isValidStornoDate(issueDate, invoice.issue_date);
  const canSubmit = stornoReason.trim().length > 0 && dateValid && !createStorno.isPending;

  function handleSubmit() {
    if (!canSubmit) return;
    createStorno.mutate(
      {
        originalInvoiceId: invoice.id,
        issueDate,
        stornoReason: stornoReason.trim(),
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          onOpenChange(false);
        },
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-destructive" />
            Emite factură storno
          </DialogTitle>
          <DialogDescription>
            Se va genera o factură storno pentru factura <strong>{invoice.invoice_number}</strong>.
          </DialogDescription>
        </DialogHeader>

        {/* Read-only original invoice info */}
        <div className="rounded-md border bg-muted/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Factură originală</span>
            <Badge variant="outline">{invoice.invoice_number}</Badge>
          </div>

          <div className="space-y-1 text-sm">
            <p>
              <span className="text-muted-foreground">Client:</span> {invoice.customer_name}
            </p>
            {(invoice.customer_cui || invoice.customer_cnp) && (
              <p>
                <span className="text-muted-foreground">
                  {invoice.customer_cui ? 'CUI' : 'CNP'}:
                </span>{' '}
                {invoice.customer_cui || invoice.customer_cnp}
              </p>
            )}
          </div>

          <Separator />

          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total fără TVA</span>
              <span className="text-destructive">
                {formatCurrency(-invoice.total_without_vat, invoice.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">TVA</span>
              <span className="text-destructive">
                {formatCurrency(-invoice.vat_total, invoice.currency)}
              </span>
            </div>
            <div className="flex justify-between font-bold">
              <span className="text-muted-foreground">Total cu TVA</span>
              <span className="text-destructive">
                {formatCurrency(-invoice.total_with_vat, invoice.currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Editable fields */}
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="storno-date">Dată emitere</Label>
            <Input
              id="storno-date"
              type="date"
              value={issueDate}
              min={invoice.issue_date}
              max={todayISO()}
              onChange={(e) => setIssueDate(e.target.value)}
            />
            {!dateValid && issueDate && (
              <p className="text-xs text-destructive">
                Data trebuie să fie între data facturii originale și astăzi.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="storno-reason">
              Motiv stornare <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="storno-reason"
              value={stornoReason}
              onChange={(e) => setStornoReason(e.target.value)}
              placeholder="Ex: Anulare tranzacție, eroare de facturare..."
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="storno-notes">Note suplimentare</Label>
            <Textarea
              id="storno-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opțional"
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit} variant="destructive">
            {createStorno.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Se procesează...
              </>
            ) : (
              'Emite storno'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
