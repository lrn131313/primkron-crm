import { Loader2, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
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
import { useAddInvoiceSeries } from '@/hooks/useInvoiceSeries';
import { isValidDeclaredAt, isValidPrefix, normalizePrefix } from '@/lib/invoiceSeriesValidation';

export function AddInvoiceSeriesDialog() {
  const [open, setOpen] = useState(false);
  const [prefix, setPrefix] = useState('');
  const [description, setDescription] = useState('');
  const [declaredAt, setDeclaredAt] = useState('');

  const addSeries = useAddInvoiceSeries();

  const normalizedPrefix = normalizePrefix(prefix);
  const prefixValid = normalizedPrefix.length === 0 || isValidPrefix(normalizedPrefix);
  const dateValid = isValidDeclaredAt(declaredAt || null);
  const canSubmit = normalizedPrefix.length > 0 && isValidPrefix(normalizedPrefix) && dateValid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    await addSeries.mutateAsync({
      prefix: normalizedPrefix,
      description: description.trim() || null,
      declared_at: declaredAt || null,
    });

    setPrefix('');
    setDescription('');
    setDeclaredAt('');
    setOpen(false);
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-8">
          <Plus className="h-4 w-4 mr-2" />
          Adaugă serie
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Serie nouă de facturi fiscale</DialogTitle>
          <DialogDescription>
            Adăugați o serie declarată la ANAF pentru numerotarea facturilor fiscale.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="series-prefix">Prefix *</Label>
            <Input
              id="series-prefix"
              value={normalizedPrefix}
              onChange={(e) => setPrefix(normalizePrefix(e.target.value))}
              placeholder="Ex: FACT"
              maxLength={10}
              className="h-8 text-sm"
            />
            {normalizedPrefix.length > 0 && !prefixValid && (
              <p className="text-sm text-destructive">1-10 caractere, doar litere mari și cifre</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="series-description">Descriere</Label>
            <Input
              id="series-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Facturi vânzări auto"
              className="h-8 text-sm"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="series-declared-at">Declarată la ANAF</Label>
            <Input
              id="series-declared-at"
              type="date"
              value={declaredAt}
              onChange={(e) => setDeclaredAt(e.target.value)}
              max={today}
              className="h-8 text-sm"
            />
            {declaredAt && !dateValid && (
              <p className="text-sm text-destructive">Data nu poate fi în viitor</p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setOpen(false)}
              disabled={addSeries.isPending}
            >
              <X className="h-4 w-4 mr-2" />
              Anulează
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-8"
              disabled={!canSubmit || addSeries.isPending}
            >
              {addSeries.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Plus className="h-4 w-4 mr-2" />
              )}
              Adaugă
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
