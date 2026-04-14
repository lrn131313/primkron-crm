import { Check, ChevronsUpDown, MapPin } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  useCustomerFormInstance,
  useCustomerFormUi,
} from '@/features/customer-form/context/CustomerFormContext';
import { ROMANIAN_COUNTIES } from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';

export const AddressSection = () => {
  const { form } = useCustomerFormInstance();
  const { countyOpen, setCountyOpen } = useCustomerFormUi();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <MapPin className="h-4 w-4 text-primary" />
        Adresă
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="city"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Oraș *</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="Cluj-Napoca" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="county"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Județ *</FormLabel>
              <Popover open={countyOpen} onOpenChange={setCountyOpen}>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      className={cn(
                        'w-full h-9 text-sm justify-between font-normal',
                        !field.value && 'text-muted-foreground'
                      )}
                    >
                      {field.value || 'Selectează județ'}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Caută județ..." className="h-9" />
                    <CommandList>
                      <CommandEmpty>Nu s-a găsit.</CommandEmpty>
                      <CommandGroup>
                        {ROMANIAN_COUNTIES.map((county) => (
                          <CommandItem
                            key={county}
                            value={county}
                            onSelect={() => {
                              field.onChange(county);
                              setCountyOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4',
                                field.value === county ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            {county}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <FormField
          control={form.control}
          name="street"
          render={({ field }) => (
            <FormItem className="sm:col-span-3">
              <FormLabel>Stradă</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="Str. Mihai Eminescu" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="street_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nr.</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="12" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <FormField
          control={form.control}
          name="building"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Bloc</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="A1" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="staircase"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Scară</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="1" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="floor"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Etaj</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="3" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="apartment"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Apartament</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="12" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="postal_code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Cod Poștal</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="400001" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="country"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Țară</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="Romania" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
