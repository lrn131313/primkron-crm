import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useTestDriveFormInstance } from '@/features/test-drives/form/context/TestDriveFormContext';

/**
 * Basics — customer + car (side-by-side on ≥sm), then date/time and route.
 * Customer/car fields honor the `fixedCustomerId` / `fixedCarId` query-param
 * locks set when the form is opened from a customer or car detail page.
 */
export function BasicsSection() {
  const { form, fixedCustomerId, fixedCarId } = useTestDriveFormInstance();

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="customer_id"
          render={({ field }) => <CustomerCombobox field={field} disabled={!!fixedCustomerId} />}
        />
        <FormField
          control={form.control}
          name="car_id"
          render={({ field }) => (
            <CarCombobox
              field={field}
              label="Mașină *"
              placeholder="Selectează mașina"
              statuses={['available', 'reserved']}
              clearable
              disabled={!!fixedCarId}
            />
          )}
        />
      </div>

      <FormField
        control={form.control}
        name="test_drive_date"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="text-sm">Data și Ora</FormLabel>
            <FormControl>
              <DateTimePicker
                value={field.value ? new Date(field.value) : undefined}
                onChange={(date) => field.onChange(date?.toISOString() || '')}
                placeholder="Selectează data și ora"
                minHour={6}
                maxHour={21}
                maxMinute={30}
                className="h-8 text-sm"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="test_drive_route"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="text-sm">Traseu</FormLabel>
            <FormControl>
              <Input placeholder="ex: București - Otopeni" className="h-8 text-sm" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
