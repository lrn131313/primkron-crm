import { Car, Check, ChevronsUpDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface BrandMultiSelectProps {
  brands: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export const BrandMultiSelect = ({
  brands,
  selected,
  onChange,
  disabled,
}: BrandMultiSelectProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const label = useMemo(() => {
    if (selected.length === 0) return 'Toate mărcile';
    if (selected.length === 1) return selected[0];
    return `${selected.length} mărci selectate`;
  }, [selected]);

  const filtered = useMemo(() => {
    if (!search) return brands;
    const q = normalize(search);
    return brands.filter((b) => normalize(b).includes(q));
  }, [brands, search]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2" disabled={disabled}>
          <Car className="h-3.5 w-3.5" />
          <span className="text-sm">{label}</span>
          <ChevronsUpDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Caută marcă…"
            value={search}
            onValueChange={setSearch}
            className="h-8 py-0 text-sm"
          />
          <CommandList>
            <CommandEmpty>Nicio marcă găsită.</CommandEmpty>
            <CommandGroup>
              {filtered.map((b) => (
                <CommandItem key={b} onSelect={() => toggle(b)}>
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      selected.includes(b) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {b}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
