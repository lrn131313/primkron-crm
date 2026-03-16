import {
  CarFront,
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
  Plus,
  Printer,
  X,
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
import { cn } from '@/lib/utils';

const MAX_CARS = 3;

const SIDE_LABELS = ['Alege prima mașină', 'Alege a doua mașină', 'Alege a treia mașină'];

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

  const handleAddSlot = () => {
    if (slots.length < MAX_CARS) {
      setSlots((prev) => [...prev, createSlot()]);
    }
  };

  const handleRemoveSlot = (slotIndex: number) => {
    if (slots.length <= 2) return;
    setSlots((prev) => prev.filter((_, i) => i !== slotIndex));
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = useCallback(() => {
    const ids = selectedIds.filter(Boolean).join(',');
    const url = `${window.location.origin}${window.location.pathname}?cars=${ids}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        toast.success('Link copiat în clipboard!');
      });
    } else {
      toast.error('Clipboard nu este disponibil');
    }
  }, [selectedIds]);

  const getCarLabel = (car: Car) => `${car.make} ${car.model} ${car.year}`;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Comparare Vehicule</h1>
          <p className="text-sm text-muted-foreground">
            Compară specificațiile a {MAX_CARS} mașini din inventar
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant={clientMode ? 'default' : 'outline'}
            size="sm"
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
            size="sm"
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
            size="sm"
            onClick={handleCopyLink}
            disabled={selectedCars.length < 2}
            title="Copiază link comparație"
          >
            <LinkIcon className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">Copiază Link</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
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
            onRemove={slots.length > 2 ? () => handleRemoveSlot(index) : undefined}
            isLoading={isLoading}
            getCarLabel={getCarLabel}
            placeholder={SIDE_LABELS[index] || 'Alege mașina'}
          />
        ))}

        {/* Add 3rd car button */}
        {slots.length < MAX_CARS && (
          <Card
            className="flex-1 min-w-0 border-dashed cursor-pointer hover:bg-muted/50 transition-colors"
            role="button"
            tabIndex={0}
            onClick={handleAddSlot}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleAddSlot();
              }
            }}
          >
            <CardContent className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Plus className="h-8 w-8 opacity-40" />
              <p className="mt-2 text-sm">Adaugă mașină</p>
            </CardContent>
          </Card>
        )}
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
              <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
                <Link to={`/test-drives?carId=${car.id}`}>
                  <CarFront className="h-3 w-3 mr-1" />
                  Test Drive
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
                <Link to={`/cars/${car.id}`}>
                  <FileText className="h-3 w-3 mr-1" />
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
  onRemove?: () => void;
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
  onRemove,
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
              className="w-full justify-between h-11"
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
              <CommandInput placeholder="Caută după marcă, model, VIN..." />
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
        {onRemove && (
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={onRemove}
            title="Elimină din comparație"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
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
