import { RefreshCw } from 'lucide-react';
import { useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';
import { isFinancialDocument, isTestDriveDocument } from '@/features/document-form/schema';
import { useCarById } from '@/hooks/useCars';

export function DateTab() {
  const { form } = useDocumentFormInstance();
  const documentType = useWatch({ control: form.control, name: 'document_type' });
  const carId = useWatch({ control: form.control, name: 'car_id' });

  const showFinancial = isFinancialDocument(documentType);
  const showTestDrive = isTestDriveDocument(documentType);

  // INV-24: Km sync button on the test-drive Km Plecare field copies
  // mileage from the linked car. The hook is enabled only when a car
  // is selected — `useCarById` no-ops on an undefined id.
  const { car: selectedCar } = useCarById(carId || undefined);
  const carMileage = selectedCar?.mileage ?? null;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold">
          {showTestDrive ? 'Detalii Test Drive' : showFinancial ? 'Detalii Financiare' : 'Date'}
        </h3>
      </div>

      <div className="space-y-4">
        {/* Signed date — for all doc types. Uses the design-system
            DatePicker so it matches "Data și Ora" below + the rest of
            the app (Customer, Service, Test Drive forms). */}
        <FormField
          control={form.control}
          name="signed_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data Semnării</FormLabel>
              <FormControl>
                <DatePicker
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  className="h-8 text-sm w-full"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Financial — for sales documents */}
        {showFinancial && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="sale_price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Preț Vânzare (EUR)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="0"
                        {...field}
                        value={field.value ?? ''}
                        className="h-8 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="down_payment"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Avans (EUR)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="0"
                        {...field}
                        value={field.value ?? ''}
                        className="h-8 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="discount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Discount (EUR)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="0"
                        {...field}
                        value={field.value ?? ''}
                        className="h-8 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="payment_method"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Metodă Plată</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="cash">Numerar</SelectItem>
                        <SelectItem value="bank_transfer">Transfer bancar</SelectItem>
                        <SelectItem value="leasing">Leasing</SelectItem>
                        <SelectItem value="credit_bancar">Credit bancar</SelectItem>
                        <SelectItem value="rate_dealer">Rate dealer</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </>
        )}

        {/* Test drive — for test_drive document type */}
        {showTestDrive && (
          <>
            <FormField
              control={form.control}
              name="test_drive_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Data și Ora *</FormLabel>
                  <FormControl>
                    <DateTimePicker
                      value={field.value ? new Date(field.value) : undefined}
                      onChange={(d) => field.onChange(d?.toISOString() ?? '')}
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
                <FormItem>
                  <FormLabel>Traseu</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="ex: București — Otopeni"
                      {...field}
                      className="h-8 text-sm"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="test_drive_duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Durată (min)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="30"
                        {...field}
                        value={field.value ?? ''}
                        className="h-8 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="test_drive_km_start"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Km Plecare</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="0"
                          {...field}
                          value={field.value ?? ''}
                          className="h-8 text-sm"
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2 shrink-0"
                        disabled={carMileage == null}
                        title={
                          carMileage != null
                            ? `Sincronizează cu KM mașinii (${carMileage})`
                            : 'Selectează o mașină cu KM înregistrat'
                        }
                        onClick={() => {
                          if (carMileage != null) {
                            form.setValue('test_drive_km_start', carMileage, {
                              shouldDirty: true,
                            });
                          }
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="test_drive_km_end"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Km Sosire</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="0"
                        {...field}
                        value={field.value ?? ''}
                        className="h-8 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </>
        )}

        {!showFinancial && !showTestDrive && (
          <p className="text-sm text-muted-foreground">
            Acest tip de document nu necesită date suplimentare. Continuă la pasul următor.
          </p>
        )}
      </div>
    </div>
  );
}
