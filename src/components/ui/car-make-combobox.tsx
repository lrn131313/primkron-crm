import { Check, ChevronsUpDown } from 'lucide-react';
import * as React from 'react';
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

export const CAR_MAKES = [
  'Abarth',
  'Acura',
  'Alfa Romeo',
  'Aston Martin',
  'Audi',
  'Bentley',
  'BMW',
  'Bugatti',
  'Buick',
  'Cadillac',
  'Chevrolet',
  'Chrysler',
  'Citroën',
  'Cupra',
  'Dacia',
  'Daewoo',
  'Daihatsu',
  'Dodge',
  'DS',
  'Ferrari',
  'Fiat',
  'Ford',
  'Genesis',
  'GMC',
  'Honda',
  'Hummer',
  'Hyundai',
  'Infiniti',
  'Isuzu',
  'Iveco',
  'Jaguar',
  'Jeep',
  'Kia',
  'Koenigsegg',
  'Lada',
  'Lamborghini',
  'Lancia',
  'Land Rover',
  'Lexus',
  'Lincoln',
  'Lotus',
  'Maserati',
  'Maybach',
  'Mazda',
  'McLaren',
  'Mercedes-Benz',
  'MG',
  'Mini',
  'Mitsubishi',
  'Nissan',
  'Opel',
  'Pagani',
  'Peugeot',
  'Piaggio',
  'Polestar',
  'Pontiac',
  'Porsche',
  'RAM',
  'Renault',
  'Rolls-Royce',
  'Rover',
  'Saab',
  'Seat',
  'Škoda',
  'Smart',
  'SsangYong',
  'Subaru',
  'Suzuki',
  'Tesla',
  'Toyota',
  'Trabant',
  'Volkswagen',
  'Volvo',
  'Wiesmann',
] as const;

interface CarMakeComboboxProps {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function CarMakeCombobox({
  value,
  onValueChange,
  placeholder = 'Selectează marca...',
  disabled = false,
}: CarMakeComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');

  // Filter makes based on search (diacritic-insensitive: "skoda" finds "Škoda")
  const filteredMakes = React.useMemo(() => {
    if (!search) return CAR_MAKES;
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const term = normalize(search);
    return CAR_MAKES.filter((make) => normalize(make).includes(term));
  }, [search]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-8 w-full justify-between font-normal text-sm"
          disabled={disabled}
        >
          {value || placeholder}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Caută marca..."
            value={search}
            onValueChange={setSearch}
            className="h-8 py-0 text-sm"
          />
          <CommandList>
            <CommandEmpty>Nu s-a găsit nicio marcă.</CommandEmpty>
            <CommandGroup>
              {filteredMakes.map((make) => (
                <CommandItem
                  key={make}
                  value={make}
                  onSelect={() => {
                    onValueChange(make);
                    setOpen(false);
                    setSearch('');
                  }}
                >
                  <Check
                    className={cn('mr-2 h-4 w-4', value === make ? 'opacity-100' : 'opacity-0')}
                  />
                  {make}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
