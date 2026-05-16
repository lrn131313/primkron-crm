import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Check, ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type DatePreset = 'all' | 'today' | '7d' | '30d' | '90d' | 'mtd' | 'qtd' | 'ytd' | 'custom';

const PRESET_LABELS: Record<DatePreset, string> = {
  all: 'Toate perioadele',
  today: 'Astăzi',
  '7d': 'Ultimele 7 zile',
  '30d': 'Ultimele 30 zile',
  '90d': 'Ultimele 90 zile',
  mtd: 'Luna curentă',
  qtd: 'Trimestrul curent',
  ytd: 'Anul curent',
  custom: 'Personalizat',
};

const SHORTCUTS: Record<Exclude<DatePreset, 'all' | 'custom'>, string> = {
  today: 'T',
  '7d': '7',
  '30d': '3',
  '90d': '9',
  mtd: 'M',
  qtd: 'Q',
  ytd: 'Y',
};

/** UTC-based start of day — 00:00:00.000 UTC on the same calendar date as `d` in UTC. */
const utcStartOfDay = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));

/** UTC-based end of day — 23:59:59.999 UTC on the same calendar date as `d` in UTC. */
const utcEndOfDay = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));

/**
 * Pure helper — exported for unit testing.
 * Given a preset + reference "now", returns the date range.
 * All arithmetic is UTC-based so `from.toISOString()` / `to.toISOString()` yield
 * predictable strings regardless of the runtime timezone.
 */
export const computeRangeForPreset = (
  preset: DatePreset,
  ref: Date = new Date()
): { from: Date | null; to: Date | null } => {
  if (preset === 'all' || preset === 'custom') return { from: null, to: null };

  const to = utcEndOfDay(ref);

  switch (preset) {
    case 'today':
      return { from: utcStartOfDay(ref), to };

    case '7d': {
      const from = utcStartOfDay(ref);
      from.setUTCDate(from.getUTCDate() - 7);
      return { from, to };
    }
    case '30d': {
      const from = utcStartOfDay(ref);
      from.setUTCDate(from.getUTCDate() - 30);
      return { from, to };
    }
    case '90d': {
      const from = utcStartOfDay(ref);
      from.setUTCDate(from.getUTCDate() - 90);
      return { from, to };
    }

    case 'mtd':
      return {
        from: new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 1)),
        to,
      };

    case 'qtd': {
      const quarter = Math.floor(ref.getUTCMonth() / 3);
      return {
        from: new Date(Date.UTC(ref.getUTCFullYear(), quarter * 3, 1)),
        to,
      };
    }

    case 'ytd':
      return {
        from: new Date(Date.UTC(ref.getUTCFullYear(), 0, 1)),
        to,
      };
  }
};

export interface DatePresetButtonProps {
  preset: DatePreset;
  customFrom: Date | null;
  customTo: Date | null;
  onChange: (preset: DatePreset, from: Date | null, to: Date | null) => void;
}

export const DatePresetButton = ({
  preset,
  customFrom,
  customTo,
  onChange,
}: DatePresetButtonProps) => {
  const [open, setOpen] = useState(false);

  const buttonLabel = useMemo(() => {
    if (preset === 'custom' && customFrom && customTo) {
      return `${format(customFrom, 'd MMM', { locale: ro })} – ${format(customTo, 'd MMM yyyy', { locale: ro })}`;
    }
    return PRESET_LABELS[preset];
  }, [preset, customFrom, customTo]);

  const selectPreset = (next: DatePreset) => {
    if (next === 'custom') {
      onChange('custom', customFrom, customTo);
      return;
    }
    const { from, to } = computeRangeForPreset(next);
    onChange(next, from, to);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2 font-normal">
          <span className="text-sm">{buttonLabel}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="flex">
          <ul className="border-r p-1 text-sm min-w-[180px] space-y-1">
            {(Object.keys(PRESET_LABELS) as DatePreset[]).map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => selectPreset(p)}
                  className="flex h-8 w-full items-center gap-2 rounded px-2 hover:bg-muted"
                >
                  <Check
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      preset === p ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <span className="flex-1 text-left">{PRESET_LABELS[p]}</span>
                  {p !== 'all' && p !== 'custom' && (
                    <kbd className="rounded border bg-card px-1 text-[10px] text-muted-foreground">
                      {SHORTCUTS[p]}
                    </kbd>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {preset === 'custom' && (
            <div className="p-2">
              <Calendar
                mode="range"
                selected={{ from: customFrom ?? undefined, to: customTo ?? undefined }}
                onSelect={(range) => {
                  onChange('custom', range?.from ?? null, range?.to ? utcEndOfDay(range.to) : null);
                }}
                numberOfMonths={2}
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
