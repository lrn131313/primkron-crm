import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Car,
  Banknote,
  CreditCard,
  RefreshCw,
  Building2,
  CalendarClock,
  Pencil,
} from 'lucide-react';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';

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
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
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

  const hasData =
    customer.model_interes ||
    customer.buget ||
    customer.tip_finantare ||
    customer.trade_in ||
    customer.competitor ||
    customer.data_estimata_cumparare;

  return (
    <div>
      {editing ? (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-sm">Model interes</Label>
            <Input
              className="h-10 text-sm"
              placeholder="ex: Dacia Duster 2024"
              value={form.model_interes}
              onChange={(e) => setForm((f) => ({ ...f, model_interes: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-sm">Buget (RON)</Label>
              <Input
                className="h-10 text-sm"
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
                <SelectTrigger className="h-10 text-sm">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-sm">Data estimată cumpărare</Label>
              <Input
                className="h-10 text-sm"
                type="date"
                value={form.data_estimata_cumparare}
                onChange={(e) =>
                  setForm((f) => ({ ...f, data_estimata_cumparare: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Competitor</Label>
              <Input
                className="h-10 text-sm"
                placeholder="ex: Renault Sibiu"
                value={form.competitor}
                onChange={(e) => setForm((f) => ({ ...f, competitor: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-3 cursor-pointer rounded-md border border-border/60 bg-background h-10 px-3">
              <input
                type="checkbox"
                className="rounded"
                checked={form.trade_in}
                onChange={(e) => setForm((f) => ({ ...f, trade_in: e.target.checked }))}
              />
              <span className="text-sm">Dorește trade-in</span>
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

          <div className="flex items-center justify-end gap-2 pt-1">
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
        <div className="space-y-0.5">
          {!hasData ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="w-full text-left text-[13px] text-muted-foreground hover:text-foreground transition-colors py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 flex items-center gap-2"
            >
              <Pencil className="h-3.5 w-3.5" />
              Adaugă context vânzare...
            </button>
          ) : (
            <>
              {customer.model_interes && (
                <div className="flex items-center justify-between py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 transition-colors gap-3">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground shrink-0">
                    <Car className="h-3.5 w-3.5" />
                    Model interes
                  </span>
                  <span className="text-sm font-medium truncate" title={customer.model_interes}>
                    {customer.model_interes}
                  </span>
                </div>
              )}
              {customer.buget && (
                <div className="flex items-center justify-between py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 transition-colors">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Banknote className="h-3.5 w-3.5" />
                    Buget
                  </span>
                  <span className="text-sm font-medium">
                    {new Intl.NumberFormat('ro-RO', {
                      style: 'currency',
                      currency: 'RON',
                      minimumFractionDigits: 0,
                    }).format(customer.buget)}
                  </span>
                </div>
              )}
              {customer.tip_finantare && (
                <div className="flex items-center justify-between py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 transition-colors">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CreditCard className="h-3.5 w-3.5" />
                    Finanțare
                  </span>
                  <span
                    className={cn(
                      'text-sm font-semibold px-2 py-0.5 rounded-md',
                      FINANTARE_COLORS[customer.tip_finantare] ?? 'bg-muted text-muted-foreground'
                    )}
                  >
                    {FINANTARE_LABELS[customer.tip_finantare] ?? customer.tip_finantare}
                  </span>
                </div>
              )}
              {customer.trade_in && (
                <div className="flex items-center justify-between py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 transition-colors gap-3">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground shrink-0">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Trade-in
                  </span>
                  <span
                    className="text-sm font-medium truncate"
                    title={customer.trade_in_descriere ?? 'Da'}
                  >
                    {customer.trade_in_descriere ?? 'Da'}
                  </span>
                </div>
              )}
              {customer.competitor && (
                <div className="flex items-center justify-between py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 transition-colors">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5" />
                    Competitor
                  </span>
                  <span className="text-sm font-medium">{customer.competitor}</span>
                </div>
              )}
              {customer.data_estimata_cumparare && (
                <div className="flex items-center justify-between py-2 px-3 -mx-3 rounded-md hover:bg-muted/50 transition-colors">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Termen estimat
                  </span>
                  <span className="text-sm font-medium">
                    {format(new Date(customer.data_estimata_cumparare), 'd MMM yyyy', {
                      locale: ro,
                    })}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
