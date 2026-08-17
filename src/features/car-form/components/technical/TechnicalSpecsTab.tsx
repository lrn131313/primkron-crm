import { ClipboardList, Cog, Wrench } from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TabsContent } from '@/components/ui/tabs';
import { useCarFormInstance } from '@/features/car-form/context/CarFormContext';
import { showBatteryField, showEngineCapacityField } from '@/features/car-form/fieldVisibility';
import {
  BODY_TYPES,
  COLOR_TYPES,
  DOORS,
  DRIVETRAINS,
  FUEL_TYPES,
  TRANSMISSIONS,
} from '@/hooks/useCarForm';

export function TechnicalSpecsTab() {
  const { form } = useCarFormInstance();

  // Don't ask a diesel for its traction battery or an EV for its cylinder
  // capacity. Watched (not read once) so the fields appear the moment the agent
  // picks the fuel type. See `fieldVisibility` for why an already-filled field
  // stays visible regardless.
  const fuelType = form.watch('fuel_type');
  const batteryVisible = showBatteryField(fuelType, form.watch('battery'));
  const engineCapacityVisible = showEngineCapacityField(fuelType, form.watch('engine_capacity_cc'));

  return (
    <TabsContent value="tehnic" className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Cog className="h-4 w-4 text-primary" />
          Date Tehnice
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="body_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tip Caroserie</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || ''}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {BODY_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="engine"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Motor</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="2.0 TDI, 1.5 TSI, etc." className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="horsepower"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Cai Putere (CP)</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="mileage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kilometraj</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="transmission"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Transmisie</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || ''}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {TRANSMISSIONS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="drivetrain"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tracțiune</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || ''}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {DRIVETRAINS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="fuel_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Combustibil</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || ''}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {FUEL_TYPES.map((fuel) => (
                      <SelectItem key={fuel} value={fuel}>
                        {fuel}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="fuel_economy"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Consum</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="5.5L/100km" className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {batteryVisible && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="battery"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Baterie</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="LFP – Litiu-fier-fosfat"
                      className="h-8 text-sm"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Wrench className="h-4 w-4 text-primary" />
          Date Identificare Motor
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="engine_serial"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Serie Motor</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="BA11011" className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {engineCapacityVisible && (
            <FormField
              control={form.control}
              name="engine_capacity_cc"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Capacitate (cmc)</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      placeholder="2487"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="emission_standard"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Norma Poluare</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Euro 6D" className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="co2_emissions"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Emisii CO2 (g/km)</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    placeholder="g/km"
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* ⚠️ Masa maximă AUTORIZATĂ, nu masa proprie. Cea proprie
              (`net_weight_kg`) stă la Intrastat, în fila Detalii — sunt două
              numere diferite despre aceeaşi maşină, iar cumpărătorul are
              talonul în mână şi le compară. */}
          <FormField
            control={form.control}
            name="masa_maxima_kg"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Masa Maximă Autorizată (kg)</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min={250}
                    max={60000}
                    placeholder="2400"
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-primary" />
          Alte Date Tehnice
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="doors"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nr. Portiere</FormLabel>
                <Select
                  onValueChange={(v) => field.onChange(v ? Number(v) : null)}
                  value={field.value?.toString() || ''}
                >
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {DOORS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="color_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tip Culoare</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || ''}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {COLOR_TYPES.map((ct) => (
                      <SelectItem key={ct.value} value={ct.value}>
                        {ct.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="generation"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Generație</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Mk7, F30, W205, etc." className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="first_registration_date"
            render={({ field }) => (
              <FormItem className="min-w-0 overflow-hidden">
                <FormLabel>Prima Înmatriculare</FormLabel>
                <FormControl>
                  <DatePicker
                    value={field.value ?? undefined}
                    onChange={(date) => field.onChange(date || null)}
                    placeholder="Selectează data"
                    className="h-8"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="right_hand_drive"
          render={({ field }) => (
            <FormItem>
              <label
                className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
              >
                <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                <span className="text-sm leading-none">Volan pe dreapta</span>
              </label>
            </FormItem>
          )}
        />
      </div>
    </TabsContent>
  );
}
