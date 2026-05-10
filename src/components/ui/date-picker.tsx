import { format, isValid, parse } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface DatePickerProps {
  /** Value as YYYY-MM-DD string (compatible with form fields) */
  value?: string;
  onChange: (date: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Optional override for the trigger button — e.g. `"h-8"` to match form-page 32px inputs */
  className?: string;
  /**
   * Initial month/year shown when no value is selected. Defaults to the
   * current month. Birthday-style fields (`Data nașterii`, etc.) should
   * pass a date ~30 years in the past so the user doesn't have to
   * scroll three decades back every time.
   */
  defaultMonth?: Date;
}

const MONTHS = [
  'Ianuarie',
  'Februarie',
  'Martie',
  'Aprilie',
  'Mai',
  'Iunie',
  'Iulie',
  'August',
  'Septembrie',
  'Octombrie',
  'Noiembrie',
  'Decembrie',
];

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: currentYear - 1930 + 1 }, (_, i) => currentYear - i);

function parseDateSafe(value: string): Date | undefined {
  const parsed = parse(value, 'yyyy-MM-dd', new Date());
  if (!isValid(parsed)) return undefined;
  // Roundtrip check: ensure "2024-02-31" doesn't silently become March
  return format(parsed, 'yyyy-MM-dd') === value ? parsed : undefined;
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Selectează data',
  disabled = false,
  className,
  defaultMonth,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const dateValue = value ? parseDateSafe(value) : undefined;
  const [displayMonth, setDisplayMonth] = React.useState<Date>(
    dateValue || defaultMonth || new Date()
  );

  // Sync displayMonth when value changes externally
  React.useEffect(() => {
    if (value) {
      const parsed = parseDateSafe(value);
      if (parsed) setDisplayMonth(parsed);
    }
  }, [value]);

  const handleDateSelect = (date: Date | undefined) => {
    if (!date) {
      onChange('');
      setOpen(false);
      return;
    }
    onChange(format(date, 'yyyy-MM-dd'));
    setOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onChange('');
  };

  const handleClearPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  const handleMonthSelect = (monthStr: string) => {
    setDisplayMonth(new Date(displayMonth.getFullYear(), parseInt(monthStr, 10), 1));
  };

  const handleYearSelect = (yearStr: string) => {
    setDisplayMonth(new Date(parseInt(yearStr, 10), displayMonth.getMonth(), 1));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          disabled={disabled}
          className={cn(
            'w-full justify-start text-left font-normal',
            !value && 'text-muted-foreground',
            className
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
          {dateValue ? (
            <span className="flex-1 truncate">
              {format(dateValue, 'd MMMM yyyy', { locale: ro })}
            </span>
          ) : (
            <span className="flex-1 truncate">{placeholder}</span>
          )}
          {value && !disabled && (
            // Rendered as a span (not a button) to avoid nesting an
            // interactive <button> inside the outer PopoverTrigger
            // <button> — invalid HTML that triggers a React
            // validateDOMNesting warning.
            <span
              role="button"
              tabIndex={0}
              aria-label="Șterge data"
              className="shrink-0 rounded-sm p-0.5 hover:bg-muted inline-flex items-center"
              onClick={handleClear}
              onPointerDown={handleClearPointerDown}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('');
                }
              }}
            >
              <X className="h-3.5 w-3.5 opacity-50 hover:opacity-100" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="center" sideOffset={4} collisionPadding={8}>
        <div className="flex items-center gap-2 p-3 pb-0">
          <Select value={displayMonth.getMonth().toString()} onValueChange={handleMonthSelect}>
            <SelectTrigger className="flex-1 h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((month, i) => (
                <SelectItem key={i} value={i.toString()}>
                  {month}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={displayMonth.getFullYear().toString()} onValueChange={handleYearSelect}>
            <SelectTrigger className="w-[90px] h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {YEARS.map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Calendar
          mode="single"
          selected={dateValue}
          month={displayMonth}
          onMonthChange={setDisplayMonth}
          onSelect={handleDateSelect}
          locale={ro}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
