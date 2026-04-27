import {
  Car as CarIcon,
  Check,
  ChevronsUpDown,
  Eye,
  EyeOff,
  FileText,
  Filter,
  GitCompareArrows,
  Link as LinkIcon,
  Loader2,
  Printer,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { CompareTable } from '@/components/compare/CompareTable';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { type Car, useCars } from '@/hooks/useCars';
import { useComparisonShare } from '@/hooks/useComparisonShare';
import { cn } from '@/lib/utils';

const MAX_CARS = 2;

const SIDE_LABELS = ['Alege prima mașină', 'Alege a doua mașină'];

interface Slot {
  uid: string;
  carId: string | null;
}

let slotCounter = 0;
const createSlot = (carId: string | null = null): Slot => ({
  uid: `slot-${++slotCounter}`,
  carId,
});

const CompareIndex = () => {
  const { cars, isLoading } = useCars();
  const { createShare, isCreating } = useComparisonShare();
  const [searchParams, setSearchParams] = useSearchParams();
  const [slots, setSlots] = useState<Slot[]>(() => [createSlot(), createSlot()]);
  const [openStates, setOpenStates] = useState<Record<string, boolean>>({});
  const [clientMode, setClientMode] = useState(false);
  const [showOnlyDifferences, setShowOnlyDifferences] = useState(false);

  // Derived: flat list of selected car IDs
  const selectedIds = useMemo(() => slots.map((s) => s.carId), [slots]);

  // Pre-select cars from URL query params
  useEffect(() => {
    const carId = searchParams.get('carId');
    const carsParam = searchParams.get('cars');

    if (carsParam) {
      const ids = carsParam.split(',').filter(Boolean);
      const unique = [...new Set(ids)].slice(0, MAX_CARS);
      const newSlots = unique.map((id) => createSlot(id));
      while (newSlots.length < 2) newSlots.push(createSlot());
      setSlots(newSlots);
      setSearchParams(
        (prev) => {
          prev.delete('cars');
          return prev;
        },
        { replace: true }
      );
    } else if (carId) {
      setSlots((prev) => {
        if (prev[0]?.carId === carId) return prev;
        const updated = [...prev];
        updated[0] = { ...updated[0], carId };
        return updated;
      });
      setSearchParams(
        (prev) => {
          prev.delete('carId');
          return prev;
        },
        { replace: true }
      );
    }
  }, [searchParams, setSearchParams]);

  const selectedCars = useMemo(() => {
    return slots
      .map((s) => (s.carId ? cars.find((c) => c.id === s.carId) : undefined))
      .filter((c): c is Car => !!c);
  }, [slots, cars]);

  const getOptionsForSlot = (slotIndex: number) => {
    const otherIds = slots
      .filter((_, i) => i !== slotIndex)
      .map((s) => s.carId)
      .filter(Boolean);
    return cars.filter((c) => !otherIds.includes(c.id));
  };

  const handleSelect = (slotIndex: number, carId: string | null) => {
    setSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = { ...next[slotIndex], carId };
      return next;
    });
  };

  const handleSetOpen = (uid: string, open: boolean) => {
    setOpenStates((prev) => ({ ...prev, [uid]: open }));
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = useCallback(async () => {
    const ids = selectedIds.filter((id): id is string => Boolean(id));
    if (ids.length !== 2) {
      toast.error('Selectează 2 mașini pentru a partaja');
      return;
    }
    if (!navigator.clipboard) {
      toast.error('Clipboard nu este disponibil');
      return;
    }
    try {
      const token = await createShare({ carIds: ids });
      const url = `${window.location.origin}/partajare/comparare/${token}`;
      await navigator.clipboard.writeText(url);
      toast.success('Link copiat — valabil 14 zile');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut crea link-ul');
    }
  }, [selectedIds, createShare]);

  const getCarLabel = (car: Car) => `${car.make} ${car.model} ${car.year}`;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-bold">Comparare Vehicule</h1>
          <p className="text-sm text-muted-foreground">
            Compară specificațiile a 2 mașini din inventar
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant={clientMode ? 'default' : 'outline'}
            className="h-8 px-3 text-sm"
            onClick={() => setClientMode(!clientMode)}
            aria-pressed={clientMode}
            title={
              clientMode
                ? 'Mod Client activ — datele sensibile sunt ascunse'
                : 'Comută pe Mod Client'
            }
          >
            {clientMode ? (
              <>
                <EyeOff className="mr-2 h-4 w-4" />
                Mod Client
              </>
            ) : (
              <>
                <Eye className="mr-2 h-4 w-4" />
                Mod Agent
              </>
            )}
          </Button>

          <Button
            variant={showOnlyDifferences ? 'default' : 'outline'}
            className="h-8 px-3 text-sm"
            onClick={() => setShowOnlyDifferences(!showOnlyDifferences)}
            aria-pressed={showOnlyDifferences}
            disabled={selectedCars.length < 2}
          >
            <Filter className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">
              {showOnlyDifferences ? 'Doar Diferențe' : 'Toate Spec.'}
            </span>
            <span className="sm:hidden">{showOnlyDifferences ? 'Diferențe' : 'Toate'}</span>
          </Button>

          <Button
            variant="outline"
            className="h-8 px-3 text-sm"
            onClick={handleCopyLink}
            disabled={selectedCars.length < 2 || isCreating}
            title="Copiază link comparație public (14 zile)"
          >
            {isCreating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LinkIcon className="mr-2 h-4 w-4" />
            )}
            <span className="hidden sm:inline">Copiază Link</span>
          </Button>

          <Button
            variant="outline"
            className="h-8 px-3 text-sm"
            onClick={handlePrint}
            disabled={selectedCars.length < 2}
          >
            <Printer className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">Printează</span>
          </Button>
        </div>
      </div>

      {/* Car selector cards */}
      <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-start print:hidden">
        {slots.map((slot, index) => (
          <CarSelectorCard
            key={slot.uid}
            selectedCar={slot.carId ? cars.find((c) => c.id === slot.carId) || null : null}
            options={getOptionsForSlot(index)}
            open={openStates[slot.uid] ?? false}
            setOpen={(open) => handleSetOpen(slot.uid, open)}
            onSelect={(carId) => handleSelect(index, carId)}
            isLoading={isLoading}
            getCarLabel={getCarLabel}
            placeholder={SIDE_LABELS[index] || 'Alege mașina'}
          />
        ))}
      </div>

      {/* CTA buttons when cars selected */}
      {selectedCars.length >= 2 && !clientMode && (
        <div className="flex flex-wrap gap-3 print:hidden">
          {selectedCars.map((car) => (
            <div
              key={car.id}
              className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
            >
              <span className="font-medium">
                {car.make} {car.model}
              </span>
              <span className="text-muted-foreground">—</span>
              <Button asChild variant="ghost" className="h-8 px-3 text-sm">
                <Link to={`/test-drive?carId=${car.id}`}>
                  <CarIcon className="h-3.5 w-3.5 mr-1" />
                  Test Drive
                </Link>
              </Button>
              <Button asChild variant="ghost" className="h-8 px-3 text-sm">
                <Link to={`/masini/${car.id}`}>
                  <FileText className="h-3.5 w-3.5 mr-1" />
                  Detalii
                </Link>
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Print header */}
      <div className="hidden print:block mb-4">
        <div className="text-center border-b pb-4 mb-4">
          <h1 className="text-2xl font-bold">Comparație Vehicule</h1>
          <p className="text-sm text-gray-500 mt-1">
            {selectedCars.map((c) => `${c.make} ${c.model} (${c.year})`).join(' vs. ')}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Generat la{' '}
            {new Date().toLocaleDateString('ro-RO', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>
      </div>

      {/* Comparison Table or Empty State */}
      {selectedCars.length >= 2 ? (
        <CompareTable
          cars={selectedCars}
          clientMode={clientMode}
          showOnlyDifferences={showOnlyDifferences}
        />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <GitCompareArrows className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold">Selectează mașini pentru comparație</h3>
            <p className="mt-2 text-center text-muted-foreground">
              Alege cel puțin două mașini pentru a vedea comparația detaliată.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

// Extracted as a proper component
interface CarSelectorCardProps {
  selectedCar: Car | null;
  options: Car[];
  open: boolean;
  setOpen: (v: boolean) => void;
  onSelect: (id: string | null) => void;
  isLoading: boolean;
  getCarLabel: (car: Car) => string;
  placeholder: string;
}

const CarSelectorCard = ({
  selectedCar,
  options,
  open,
  setOpen,
  onSelect,
  isLoading,
  getCarLabel,
  placeholder,
}: CarSelectorCardProps) => (
  <Card className="flex-1 min-w-0">
    <CardContent className="pt-6 space-y-4">
      <div className="flex items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full justify-between h-8 text-sm"
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  Se încarcă...
                </span>
              ) : selectedCar ? (
                <span className="flex items-center gap-2 truncate">
                  <CarIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="font-medium truncate">{getCarLabel(selectedCar)}</span>
                </span>
              ) : (
                <span className="text-muted-foreground">Selectează mașina...</span>
              )}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder="Caută după marcă, model, VIN..." className="h-8 text-sm" />
              <CommandList>
                <CommandEmpty>Nu s-au găsit mașini.</CommandEmpty>
                <CommandGroup>
                  {selectedCar && (
                    <CommandItem
                      value="goleste selectia"
                      onSelect={() => {
                        onSelect(null);
                        setOpen(false);
                      }}
                    >
                      <span className="text-muted-foreground">Golește selecția</span>
                    </CommandItem>
                  )}
                  {options.map((car) => (
                    <CommandItem
                      key={car.id}
                      value={`${car.make} ${car.model} ${car.year} ${car.vin || ''} ${car.stock_number || ''} ${car.id}`}
                      onSelect={() => {
                        onSelect(car.id);
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          selectedCar?.id === car.id ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-medium truncate">{getCarLabel(car)}</span>
                        <span className="text-xs text-muted-foreground">
                          {car.stock_number} •{' '}
                          {{
                            available: 'Disponibil',
                            reserved: 'Rezervat',
                            sold: 'Vândut',
                            in_transit: 'Pe drum',
                            in_compliance: 'Conformizare',
                            sold_pending: 'Vânzare în curs',
                            pending_documents: 'Documente lipsă',
                          }[car.status || ''] || car.status}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* Car preview */}
      {selectedCar ? (
        <div className="flex flex-col items-center gap-3 py-4">
          {selectedCar.primary_image_url ? (
            <div className="h-40 w-full max-w-[240px] rounded-md overflow-hidden">
              <img
                src={selectedCar.primary_image_url}
                alt={getCarLabel(selectedCar)}
                className="h-full w-full object-cover object-center"
              />
            </div>
          ) : (
            <div className="flex h-40 w-full max-w-[240px] items-center justify-center rounded-md bg-muted">
              <CarIcon className="h-10 w-10 text-muted-foreground/40" />
            </div>
          )}
          <div className="text-center space-y-1">
            <div className="font-semibold text-lg">
              {selectedCar.make} {selectedCar.model}
            </div>
            <div className="text-sm text-muted-foreground">
              {selectedCar.year} • {selectedCar.trim || 'Standard'}
            </div>
            <CarStatusBadge status={selectedCar.status || 'available'} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
          <CarIcon className="h-12 w-12 opacity-30" />
          <p className="mt-2 text-sm">{placeholder}</p>
        </div>
      )}
    </CardContent>
  </Card>
);

export default CompareIndex;
