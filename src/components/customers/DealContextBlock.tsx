import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Banknote,
  Building2,
  CalendarClock,
  Car,
  CreditCard,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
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
import { supabase } from '@/integrations/supabase/client';
import { TRADE_IN_ACTIV } from '@/lib/features/launchScope';
import { cn } from '@/lib/utils';

interface DealContext {
  id: string;
  model_interes?: string | null;
  buget?: number | null;
  tip_finantare?: string | null;
  trade_in?: boolean | null;
  trade_in_descriere?: string | null;
  competitor?: string | null;
  data_estimata_cumparare?: string | null;
}

interface DealContextBlockProps {
  customer: DealContext;
  editing?: boolean;
  onEditingChange?: (v: boolean) => void;
}

const FINANTARE_LABELS: Record<string, string> = {
  cash: 'Cash',
  leasing: 'Leasing',
  credit_auto: 'Credit Auto',
  rate_dealer: 'Rate Dealer',
};

const FINANTARE_COLORS: Record<string, string> = {
  cash: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400',
  leasing: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400',
  credit_auto: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-400',
  rate_dealer: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-400',
};

export const DealContextBlock = ({
  customer,
  editing: editingProp,
  onEditingChange,
}: DealContextBlockProps) => {
  const [editingInternal, setEditingInternal] = useState(false);
  const editing = editingProp ?? editingInternal;
  const setEditing = (v: boolean) => {
    setEditingInternal(v);
    onEditingChange?.(v);
  };
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    model_interes: customer.model_interes ?? '',
    buget: customer.buget?.toString() ?? '',
    tip_finantare: customer.tip_finantare ?? '',
    trade_in: customer.trade_in ?? false,
    trade_in_descriere: customer.trade_in_descriere ?? '',
    competitor: customer.competitor ?? '',
    data_estimata_cumparare: customer.data_estimata_cumparare ?? '',
  });

  // Re-sync form when customer data changes (after save + query invalidation)
  useEffect(() => {
    if (!editing) {
      setForm({
        model_interes: customer.model_interes ?? '',
        buget: customer.buget?.toString() ?? '',
        tip_finantare: customer.tip_finantare ?? '',
        trade_in: customer.trade_in ?? false,
        trade_in_descriere: customer.trade_in_descriere ?? '',
        competitor: customer.competitor ?? '',
        data_estimata_cumparare: customer.data_estimata_cumparare ?? '',
      });
    }
  }, [customer, editing]);

  const mutation = useMutation({
    mutationFn: async (data: Partial<DealContext>) => {
      const { error } = await supabase.from('customers').update(data).eq('id', customer.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['customers', customer.id] });
      toast.success('Context actualizat');
      setEditing(false);
    },
    onError: () => toast.error('Eroare la salvare'),
  });

  const handleSave = () => {
    mutation.mutate({
      model_interes: form.model_interes || null,
      buget: form.buget ? Number(form.buget) : null,
      tip_finantare: form.tip_finantare || null,
      trade_in: form.trade_in,
      trade_in_descriere: form.trade_in ? form.trade_in_descriere || null : null,
      competitor: form.competitor || null,
      data_estimata_cumparare: form.data_estimata_cumparare || null,
    });
  };

  // Trade-in-ul intră în socoteala „are omul ceva de arătat?" doar cât timp
  // rubrica lui se vede. Cât e stinsă de `TRADE_IN_ACTIV`, un client care are
  // DOAR bifa de trade-in pusă ar deschide un card cu antet și corp gol; așa,
  // vede în loc butonul „Adaugă context vânzare...".
  const hasData =
    customer.model_interes ||
    customer.buget ||
    customer.tip_finantare ||
    (TRADE_IN_ACTIV && customer.trade_in) ||
    customer.competitor ||
    customer.data_estimata_cumparare;

  return (
    <div>
      {editing ? (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-sm">Model interes</Label>
            <Input
              className="h-8 text-sm"
              placeholder="ex: Dacia Duster 2024"
              value={form.model_interes}
              onChange={(e) => setForm((f) => ({ ...f, model_interes: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-sm">Buget (RON)</Label>
              <Input
                className="h-8 text-sm"
                type="number"
                placeholder="ex: 25000"
                value={form.buget}
                onChange={(e) => setForm((f) => ({ ...f, buget: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Tip finanțare</Label>
              <Select
                value={form.tip_finantare}
                onValueChange={(v) => setForm((f) => ({ ...f, tip_finantare: v }))}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Alege..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="leasing">Leasing</SelectItem>
                  <SelectItem value="credit_auto">Credit Auto</SelectItem>
                  <SelectItem value="rate_dealer">Rate Dealer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-sm">Competitor</Label>
            <Input
              className="h-8 text-sm"
              placeholder="ex: Renault Sibiu"
              value={form.competitor}
              onChange={(e) => setForm((f) => ({ ...f, competitor: e.target.value }))}
            />
          </div>

          <div className="space-y-1 min-w-0 overflow-hidden">
            <Label className="text-sm">Data estimată cumpărare</Label>
            <DatePicker
              value={form.data_estimata_cumparare}
              onChange={(date) => setForm((f) => ({ ...f, data_estimata_cumparare: date }))}
              placeholder="Selectează data"
              className="h-8"
            />
          </div>

          {/* Bifa „Dorește trade-in" și descrierea ei sunt ASCUNSE, nu șterse:
              comutatorul e `TRADE_IN_ACTIV` din `src/lib/features/launchScope.ts`
              și tot de acolo se reaprind. Starea formularului, salvarea și
              coloanele rămân neatinse dinadins — așa, la editarea unui client
              care avea deja bifa pusă, valorile vechi se rescriu identic în bază
              în loc să fie șterse tăcut. */}
          {TRADE_IN_ACTIV && (
            <div className="space-y-2">
              <label
                className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${form.trade_in ? 'border-foreground/80 bg-white shadow-sm dark:bg-background dark:border-foreground/60' : 'border-border/60 bg-white hover:border-border hover:bg-muted/20 dark:bg-background dark:hover:bg-muted/30'}`}
              >
                <Checkbox
                  checked={form.trade_in}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, trade_in: !!checked }))}
                />
                <span className="text-sm leading-none">Dorește trade-in</span>
              </label>
              {form.trade_in && (
                <Textarea
                  className="text-sm min-h-[56px] resize-none"
                  placeholder="ex: Dacia Logan 2018, 80.000 km, stare bună"
                  value={form.trade_in_descriere}
                  onChange={(e) => setForm((f) => ({ ...f, trade_in_descriere: e.target.value }))}
                />
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-sm"
              onClick={() => setEditing(false)}
            >
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8 text-sm"
              onClick={handleSave}
              disabled={mutation.isPending}
            >
              Salvează
            </Button>
          </div>
        </div>
      ) : (
        <div>
          {!hasData ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="w-full text-left text-[13px] text-muted-foreground hover:text-foreground transition-colors py-2 px-2 rounded-md hover:bg-muted/50 flex items-center gap-2"
            >
              <Pencil className="h-3.5 w-3.5" />
              Adaugă context vânzare...
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-x-4">
              {customer.model_interes && (
                <div className="group col-span-2 flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    Model interes
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium truncate" title={customer.model_interes}>
                      {customer.model_interes}
                    </span>
                  </div>
                </div>
              )}
              {customer.buget && (
                <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    Buget
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium">
                      {new Intl.NumberFormat('ro-RO', {
                        style: 'currency',
                        currency: 'RON',
                        minimumFractionDigits: 0,
                      }).format(customer.buget)}
                    </span>
                  </div>
                </div>
              )}
              {customer.tip_finantare && (
                <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    Finanțare
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium">
                      {FINANTARE_LABELS[customer.tip_finantare] ?? customer.tip_finantare}
                    </span>
                  </div>
                </div>
              )}
              {/* Aceeași rubrică la citire, ascunsă prin același comutator.
                  Ocupa un rând întreg (`col-span-2`), deci dispariția ei nu lasă
                  jumătate de rând gol — rândurile de sub ea urcă la locul lor. */}
              {TRADE_IN_ACTIV && customer.trade_in && (
                <div className="group col-span-2 flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    Trade-in
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-sm font-medium truncate"
                      title={customer.trade_in_descriere ?? 'Da'}
                    >
                      {customer.trade_in_descriere ?? 'Da'}
                    </span>
                  </div>
                </div>
              )}
              {customer.competitor && (
                <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    Competitor
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium">{customer.competitor}</span>
                  </div>
                </div>
              )}
              {customer.data_estimata_cumparare && (
                <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    Termen estimat
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium">
                      {format(new Date(customer.data_estimata_cumparare), 'd MMM yyyy', {
                        locale: ro,
                      })}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
