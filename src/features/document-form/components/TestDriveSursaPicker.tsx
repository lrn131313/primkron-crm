import { AlertTriangle, Check, ChevronsUpDown, Loader2 } from 'lucide-react';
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
import { FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  motivulBlocarii,
  type TestDrivePentruDocument,
} from '@/features/document-form/hooks/useTestDriveuriPentruDocument';
import { cn } from '@/lib/utils';

const normalizeaza = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Props {
  testDriveuri: TestDrivePentruDocument[];
  seIncarca: boolean;
  alesId: string | undefined;
  onAlege: (td: TestDrivePentruDocument) => void;
  disabled?: boolean;
}

/**
 * „Programarea de test drive" — POARTA acordului, nu o scurtătură.
 *
 * Ownerul, 22 aug 2026: *„dacă vrei să generezi document test drive de pe
 * modulul de documente, trebuie să selectezi intrarea de test drive, nu client
 * şi mașină individual"* şi *„nu poţi genera acord test drive fără să ai
 * intrare de test drive"*.
 *
 * Deci: alegi plimbarea din agendă, iar clientul, mașina, data, traseul,
 * durata şi kilometrii vin din ea. Fără ea, formularul nu trece mai departe —
 * şi nici baza nu l-ar lăsa (`contracts_acordul_nou_are_programare`).
 *
 * Programările care au deja un acord viu rămân în listă, dar **blocate**, cu
 * numărul hârtiei scris pe ele. O uşă zidită fără explicaţie e mai rea decât
 * una încuiată cu bilet pe ea.
 */
export function TestDriveSursaPicker({
  testDriveuri,
  seIncarca,
  alesId,
  onAlege,
  disabled = false,
}: Props) {
  const [deschis, setDeschis] = useState(false);
  const [cautare, setCautare] = useState('');

  const ales = testDriveuri.find((t) => t.id === alesId);

  const filtrate = useMemo(() => {
    const termen = normalizeaza(cautare.trim());
    if (!termen) return testDriveuri;
    return testDriveuri.filter((t) => normalizeaza(t.eticheta).includes(termen));
  }, [testDriveuri, cautare]);

  return (
    <FormItem className="flex flex-col">
      <FormLabel className="text-sm">Programarea de test drive *</FormLabel>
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
              !ales && 'text-muted-foreground'
            )}
          >
            <span className="truncate">{ales ? ales.eticheta : 'Alege programarea'}</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[--radix-popover-trigger-width] min-w-[280px] p-0"
          align="start"
        >
          <Command shouldFilter={false}>
            <CommandInput
              className="h-8"
              placeholder="Caută după client, mașină sau dată..."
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
                  <CommandEmpty>Nicio programare de test drive.</CommandEmpty>
                  <CommandGroup className="[&_[cmdk-item]+[cmdk-item]]:border-t [&_[cmdk-item]+[cmdk-item]]:border-border/40">
                    {filtrate.map((t) => {
                      const blocat = motivulBlocarii(t);
                      return (
                        <CommandItem
                          key={t.id}
                          value={t.id}
                          disabled={Boolean(blocat)}
                          onSelect={() => {
                            if (blocat) return;
                            onAlege(t);
                            setDeschis(false);
                            setCautare('');
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4 shrink-0',
                              alesId === t.id ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">{t.eticheta}</span>
                            {blocat ? (
                              <span className="flex items-center gap-1 truncate text-xs text-amber-600 dark:text-amber-500">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                {blocat}
                              </span>
                            ) : (
                              <span className="truncate text-xs text-muted-foreground">
                                {t.stare}
                              </span>
                            )}
                          </div>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <p className="text-xs text-muted-foreground">
        {ales
          ? 'Clientul, mașina, data, traseul și kilometrii vin din programare.'
          : 'Acordul se tipărește dintr-o programare existentă. Dacă nu e în listă, adaug-o întâi în Test Drive.'}
      </p>
      <FormMessage />
    </FormItem>
  );
}
