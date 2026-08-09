import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react';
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
import { FormItem, FormLabel } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { VanzarePentruDocument } from '@/features/document-form/hooks/useVanzariPentruDocument';
import { cn } from '@/lib/utils';

const normalizeaza = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Props {
  vanzari: VanzarePentruDocument[];
  seIncarca: boolean;
  vanzareAleasaId: string | undefined;
  onAlege: (vanzare: VanzarePentruDocument) => void;
  onGoleste: () => void;
  disabled?: boolean;
}

/**
 * „Pornește de la o vânzare" — scurtătura din capul asistentului de documente.
 *
 * Alegi afacerea, iar clientul, mașina și cele trei prețuri se completează din
 * ea. Fără asta, agentul retasta ce ştia deja aplicaţia, iar preţul venea de pe
 * MAŞINĂ — deci hârtia putea tipări preţul de listă unui client care negociase.
 *
 * E opţional cu bună ştiinţă: contractul cadru trebuie să se poată face şi fără
 * vânzare, fiindcă **semnarea lui e ceea ce naşte vânzarea**. Dacă aş cere una,
 * lanţul s-ar muşca de coadă.
 */
export function VanzareSursaPicker({
  vanzari,
  seIncarca,
  vanzareAleasaId,
  onAlege,
  onGoleste,
  disabled = false,
}: Props) {
  const [deschis, setDeschis] = useState(false);
  const [cautare, setCautare] = useState('');

  const aleasa = vanzari.find((v) => v.id === vanzareAleasaId);

  const filtrate = useMemo(() => {
    const termen = normalizeaza(cautare.trim());
    if (!termen) return vanzari;
    return vanzari.filter((v) => normalizeaza(v.eticheta).includes(termen));
  }, [vanzari, cautare]);

  return (
    <FormItem className="flex flex-col">
      <FormLabel className="text-sm">Pornește de la o vânzare</FormLabel>
      <Popover open={disabled ? false : deschis} onOpenChange={setDeschis}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            disabled={disabled}
            aria-expanded={deschis}
            className={cn(
              'h-8 w-full justify-between overflow-hidden text-sm font-normal',
              !aleasa && 'text-muted-foreground'
            )}
          >
            <span className="truncate">
              {aleasa ? aleasa.eticheta : 'Opțional — alege afacerea'}
            </span>
            {aleasa && !disabled ? (
              <span
                role="button"
                tabIndex={0}
                aria-label="Renunță la vânzare"
                className="ml-2 shrink-0 cursor-pointer opacity-50 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onGoleste();
                  setDeschis(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    e.preventDefault();
                    onGoleste();
                    setDeschis(false);
                  }
                }}
              >
                <X className="h-4 w-4" />
              </span>
            ) : (
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[--radix-popover-trigger-width] min-w-[280px] p-0"
          align="start"
        >
          <Command shouldFilter={false}>
            <CommandInput
              className="h-8"
              placeholder="Caută după client sau mașină..."
              value={cautare}
              onValueChange={setCautare}
            />
            <CommandList className="max-h-[240px]">
              {seIncarca ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  <CommandEmpty>Nicio vânzare deschisă.</CommandEmpty>
                  <CommandGroup className="[&_[cmdk-item]+[cmdk-item]]:border-t [&_[cmdk-item]+[cmdk-item]]:border-border/40">
                    {filtrate.map((v) => (
                      <CommandItem
                        key={v.id}
                        value={v.id}
                        onSelect={() => {
                          onAlege(v);
                          setDeschis(false);
                          setCautare('');
                        }}
                      >
                        <Check
                          className={cn(
                            'mr-2 h-4 w-4 shrink-0',
                            vanzareAleasaId === v.id ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{v.eticheta}</span>
                          <span className="truncate text-xs text-muted-foreground">{v.stare}</span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <p className="text-xs text-muted-foreground">
        {aleasa
          ? 'Clientul, mașina și prețurile vin din vânzare.'
          : 'Sau completează mai jos clientul și mașina, ca până acum.'}
      </p>
    </FormItem>
  );
}
