import { Banknote } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import type { DealFormValues } from '@/hooks/useDealForm';
import { DEAL_PRIORITIES, LEAD_SOURCES } from '@/hooks/usePipeline';

interface DealCommercialTabProps {
  form: UseFormReturn<DealFormValues>;
}

export const DealCommercialTab = ({ form }: DealCommercialTabProps) => {
  const stage = form.watch('stage');
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Banknote className="h-4 w-4 text-primary" />
        Comercial
      </p>

      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="source"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Sursă</FormLabel>
              <Select
                onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                value={field.value || 'none'}
              >
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Sursă" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="none">Fără sursă</SelectItem>
                  {LEAD_SOURCES.map((source) => (
                    <SelectItem key={source.value} value={source.value}>
                      {source.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="priority"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Prioritate</FormLabel>
              <Select onValueChange={field.onChange} value={field.value || 'medium'}>
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Prioritate" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {DEAL_PRIORITIES.map((priority) => (
                    <SelectItem key={priority.value} value={priority.value}>
                      {priority.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="expected_price"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Valoare așteptată (€)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  placeholder="0"
                  {...field}
                  value={field.value ?? ''}
                  onChange={(e) => {
                    if (!e.target.value) {
                      field.onChange(null);
                      return;
                    }
                    const parsed = Number(e.target.value);
                    field.onChange(Number.isFinite(parsed) ? parsed : null);
                  }}
                  className="h-8 text-sm"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={form.control}
        name="probability_percentage"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-sm">Probabilitate: {field.value ?? 0}%</FormLabel>
            <FormControl>
              <Slider
                min={0}
                max={100}
                step={5}
                value={[field.value ?? 0]}
                onValueChange={([value]) => field.onChange(value)}
                className="py-4"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="follow_up_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Data Follow-up</FormLabel>
              <FormControl>
                <DatePicker
                  value={field.value || ''}
                  onChange={(date) => field.onChange(date || null)}
                  placeholder="Selectează data"
                  className="h-8 text-sm"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div />
      </div>

      {stage === 'pierdut' && (
        <FormField
          control={form.control}
          name="loss_reason"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Motiv pierdere *</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  value={field.value ?? ''}
                  placeholder="De ce a fost pierdut deal-ul?"
                  rows={3}
                  className="text-sm"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
};
