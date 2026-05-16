import { Check, ChevronsUpDown } from 'lucide-react';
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

export interface AgentOption {
  id: string;
  full_name: string | null;
}

export interface AgentMultiSelectProps {
  agents: AgentOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

const normalize = (s?: string | null) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export const AgentMultiSelect = ({
  agents,
  selected,
  onChange,
  disabled,
}: AgentMultiSelectProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const label = useMemo(() => {
    if (selected.length === 0) return 'Toți agenții';
    if (selected.length === 1) {
      const a = agents.find((x) => x.id === selected[0]);
      return a?.full_name || '1 agent';
    }
    return `${selected.length} agenți selectați`;
  }, [selected, agents]);

  const filtered = useMemo(() => {
    if (!search) return agents;
    const q = normalize(search);
    return agents.filter((a) => normalize(a.full_name).includes(q));
  }, [agents, search]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2 font-normal" disabled={disabled}>
          <span className="text-sm">{label}</span>
          <ChevronsUpDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Caută agent…"
            value={search}
            onValueChange={setSearch}
            className="h-8 py-0 text-sm"
          />
          <CommandList>
            <CommandEmpty>Niciun agent găsit.</CommandEmpty>
            <CommandGroup>
              {filtered.map((a) => (
                <CommandItem
                  key={a.id}
                  onSelect={() => toggle(a.id)}
                  className="h-8 my-0.5 text-sm"
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      selected.includes(a.id) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {a.full_name || '—'}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
