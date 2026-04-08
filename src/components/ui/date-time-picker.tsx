import { format, setHours, setMinutes } from 'date-fns';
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

interface DateTimePickerProps {
  value?: Date;
  onChange: (date: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Minimum selectable hour (0-23). Default: 0 */
  minHour?: number;
  /** Maximum selectable hour (0-23). Default: 23 */
  maxHour?: number;
  /** Maximum selectable minute for maxHour. Default: 55 */
  maxMinute?: number;
  /** Maximum selectable date (dates after this are disabled) */
  maxDate?: Date;
  /** Additional classes for the trigger button (e.g. "h-8 text-xs" for compact mode) */
  className?: string;
}

// Generate minutes in 5-minute intervals
const allMinutes = Array.from({ length: 12 }, (_, i) => (i * 5).toString().padStart(2, '0'));

export function DateTimePicker({
  value,
  onChange,
  placeholder = 'Selectează data și ora',
  disabled = false,
  minHour = 0,
  maxHour = 23,
  maxMinute = 55,
  maxDate,
  className: triggerClassName,
}: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false);

  // Generate allowed hours based on min/max
  const allowedHours = React.useMemo(() => {
    const result: string[] = [];
    for (let h = minHour; h <= maxHour; h++) {
      result.push(h.toString().padStart(2, '0'));
    }
    return result;
  }, [minHour, maxHour]);

  // Default hour: use minHour if 10 is out of range
  const defaultHour = Math.max(minHour, Math.min(10, maxHour));

  const selectedHour = value ? format(value, 'HH') : defaultHour.toString().padStart(2, '0');
  const currentHourNum = parseInt(selectedHour, 10);

  // Filter minutes: if at maxHour, only show minutes <= maxMinute
  const allowedMinutes = React.useMemo(() => {
    if (currentHourNum === maxHour) {
      return allMinutes.filter((m) => parseInt(m, 10) <= maxMinute);
    }
    return allMinutes;
  }, [currentHourNum, maxHour, maxMinute]);

  // Round minute to nearest 5 for display
  const displayMinute = value
    ? (Math.round(parseInt(format(value, 'mm'), 10) / 5) * 5).toString().padStart(2, '0')
    : '00';

  // Clamp minute if it exceeds allowed range
  const clampedMinute =
    currentHourNum === maxHour && parseInt(displayMinute, 10) > maxMinute
      ? maxMinute.toString().padStart(2, '0')
      : displayMinute;

  const handleDateSelect = (date: Date | undefined) => {
    if (!date) {
      onChange(undefined);
      return;
    }

    // Preserve existing time or use default
    const hour = value ? value.getHours() : defaultHour;
    const minute = value ? value.getMinutes() : 0;

    // Clamp to allowed range
    const clampedHour = Math.max(minHour, Math.min(hour, maxHour));
    const clampedMin = clampedHour === maxHour ? Math.min(minute, maxMinute) : minute;

    const newDate = setMinutes(setHours(date, clampedHour), clampedMin);
    onChange(newDate);
  };

  const handleHourChange = (hour: string) => {
    const h = parseInt(hour, 10);
    const base = value || new Date();
    let minute = value ? value.getMinutes() : 0;

    // If at max hour, clamp minute
    if (h === maxHour && minute > maxMinute) {
      minute = maxMinute;
    }

    const newDate = setMinutes(setHours(base, h), minute);
    onChange(newDate);
  };

  const handleMinuteChange = (minute: string) => {
    const base = value || new Date();
    const hour = value ? value.getHours() : defaultHour;
    const newDate = setMinutes(setHours(base, hour), parseInt(minute, 10));
    onChange(newDate);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onChange(undefined);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative">
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            disabled={disabled}
            className={cn(
              'w-full justify-start text-left font-normal',
              !value && 'text-muted-foreground',
              value && 'pr-8',
              triggerClassName
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {value ? (
              <span className="flex-1">{format(value, 'd MMM yyyy, HH:mm', { locale: ro })}</span>
            ) : (
              <span className="flex-1">{placeholder}</span>
            )}
          </Button>
        </PopoverTrigger>
        {value && !disabled && (
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100 transition-opacity"
            onClick={handleClear}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={handleDateSelect}
          locale={ro}
          initialFocus
          toDate={maxDate}
        />
        <div className="border-t p-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Ora:</span>
            <Select value={selectedHour} onValueChange={handleHourChange}>
              <SelectTrigger className="w-[70px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedHours.map((hour) => (
                  <SelectItem key={hour} value={hour}>
                    {hour}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-sm font-medium">:</span>
            <Select value={clampedMinute} onValueChange={handleMinuteChange}>
              <SelectTrigger className="w-[70px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedMinutes.map((minute) => (
                  <SelectItem key={minute} value={minute}>
                    {minute}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
