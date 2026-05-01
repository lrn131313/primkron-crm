import { ChevronsUpDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface MultiSelectPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  items: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
  onReset: () => void;
  /** Desktop trigger width (Tailwind) — default `sm:w-[130px]` */
  width?: string;
  /** Mobile trigger width override (Tailwind). Switches the trigger to a
   *  full-width / larger style and bumps interior padding for tap targets. */
  mobileWidth?: string;
}

/**
 * Shared filter popover used by SalesFilters / SalesIndex (and intended for
 * CustomersFilters / CarsList / TaskFilters as they get refactored). Renders
 * a button trigger that opens a checkbox list; "Resetează" footer appears
 * when at least one item is selected.
 *
 * V-U11 — extracted from `src/components/sales/SalesFilters.tsx` so that
 * other modules can adopt the same control without copy-pasting.
 */
export function MultiSelectPopover({
  open,
  onOpenChange,
  label,
  items,
  selected,
  onToggle,
  onReset,
  width = 'sm:w-[130px]',
  mobileWidth,
}: MultiSelectPopoverProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size={mobileWidth ? undefined : 'sm'}
          role="combobox"
          className={cn(
            mobileWidth || width,
            'justify-between font-normal',
            mobileWidth ? 'h-8 text-sm' : 'h-8 text-sm',
            selected.length > 0 && 'border-primary/50'
          )}
        >
          {label}
          <ChevronsUpDown
            className={cn(
              'shrink-0 opacity-50',
              mobileWidth ? 'ml-2 h-4 w-4' : 'ml-1.5 h-3.5 w-3.5'
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(mobileWidth ? 'w-[--radix-popover-trigger-width]' : 'w-[180px]', 'p-0')}
        align="start"
      >
        <div className="flex flex-col max-h-[280px] overflow-auto">
          {items.map((item) => (
            <label
              key={item.value}
              className={cn(
                'flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer',
                mobileWidth ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-sm'
              )}
            >
              <Checkbox
                checked={selected.includes(item.value)}
                onCheckedChange={() => onToggle(item.value)}
              />
              {item.label}
            </label>
          ))}
        </div>
        {selected.length > 0 && (
          <>
            <div className="border-t" />
            <button
              type="button"
              className={cn(
                'flex items-center gap-2 text-muted-foreground hover:bg-muted transition-colors w-full',
                mobileWidth ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-sm'
              )}
              onClick={() => {
                onReset();
                onOpenChange(false);
              }}
            >
              <X className={mobileWidth ? 'h-3.5 w-3.5' : 'h-3 w-3'} /> Resetează
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
