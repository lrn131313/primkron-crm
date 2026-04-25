import { RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useTestDriveFormInstance } from '@/features/test-drives/form/context/TestDriveFormContext';
import { useCarById } from '@/hooks/useCars';

/**
 * KM la plecare + KM la sosire (2-col). Offers a quick-sync button that
 * copies the selected car's `mileage` into `test_drive_km_start`
 * (INV-24 — button acts on `mileage`, not a `km` alias). Shows live
 * distance + range validation hint under the end-KM input.
 */
export function MileageSection() {
  const { form } = useTestDriveFormInstance();
  const watchedCarId = form.watch('car_id');
  const { car: selectedCar } = useCarById(watchedCarId || undefined);
  const carMileage = selectedCar?.mileage;
  const hasMileage = carMileage != null && carMileage > 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <FormField
        control={form.control}
        name="test_drive_km_start"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="text-sm">Km la plecare</FormLabel>
            <div className="flex gap-2">
              <FormControl>
                <Input
                  type="number"
                  inputMode="numeric"
                  onKeyDown={(e) => {
                    if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
                  }}
                  placeholder="ex: 45230"
                  className="h-8 text-sm"
                  {...field}
                  value={field.value ?? ''}
                  onChange={(e) =>
                    field.onChange(e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </FormControl>
              {hasMileage && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0 h-8 w-9"
                  title={`Sincronizează cu KM mașină (${carMileage.toLocaleString('ro-RO')} km)`}
                  onClick={() => field.onChange(carMileage)}
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              )}
            </div>
            {hasMileage && (
              <p className="text-xs text-muted-foreground">
                KM mașină: {carMileage.toLocaleString('ro-RO')} km
              </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="test_drive_km_end"
        render={({ field }) => {
          const kmStart = form.watch('test_drive_km_start');
          const kmEnd = field.value;
          const showDistance = (kmEnd ?? 0) > 0 && (kmStart ?? 0) > 0;
          return (
            <FormItem className="flex flex-col">
              <FormLabel className="text-sm">KM la sosire (final)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  inputMode="numeric"
                  onKeyDown={(e) => {
                    if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
                  }}
                  placeholder="ex: 45280"
                  className="h-8 text-sm"
                  {...field}
                  value={field.value ?? ''}
                  onChange={(e) =>
                    field.onChange(e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </FormControl>
              {showDistance &&
                (kmEnd! < kmStart! ? (
                  <p className="text-xs text-destructive">
                    KM final trebuie să fie mai mare sau egal cu KM start (
                    {kmStart?.toLocaleString('ro-RO')})
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Distanță parcursă: {(kmEnd! - kmStart!).toLocaleString('ro-RO')} km
                  </p>
                ))}
              <FormMessage />
            </FormItem>
          );
        }}
      />
    </div>
  );
}
