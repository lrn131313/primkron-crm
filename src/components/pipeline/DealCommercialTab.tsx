import type { UseFormReturn } from 'react-hook-form';
import { Banknote } from 'lucide-react';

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
import { type DealFormValues } from '@/hooks/useDealForm';
import { DEAL_PRIORITIES, LEAD_SOURCES } from '@/hooks/usePipeline';

interface DealCommercialTabProps {
  form: UseFormReturn<DealFormValues>;
}

export const DealCommercialTab = ({ form }: DealCommercialTabProps) => {
  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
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
              <FormLabel className="text-xs">Sursă</FormLabel>
              <Select
                onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                value={field.value || 'none'}
              >
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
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
              <FormLabel className="text-xs">Prioritate</FormLabel>
              <Select onValueChange={field.onChange} value={field.value || 'medium'}>
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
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
              <FormLabel className="text-xs">Valoare așteptată (€)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  placeholder="0"
                  {...field}
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  className="h-9 text-sm"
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
            <FormLabel className="text-xs">Probabilitate: {field.value ?? 0}%</FormLabel>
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
              <FormLabel className="text-xs">Data Follow-up</FormLabel>
              <FormControl>
                <DatePicker
                  value={field.value || ''}
                  onChange={(date) => field.onChange(date || null)}
                  placeholder="Selectează data"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div />
      </div>
    </div>
  );
};
