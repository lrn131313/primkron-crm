import { Building2, Check, ChevronsUpDown, MapPin, Target, User2 } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TabsContent } from '@/components/ui/tabs';
import {
  CUSTOMER_STATUSES,
  type Customer,
  LEAD_SOURCES,
  ROMANIAN_COUNTIES,
} from '@/hooks/useCustomers';
import { cn, safeFormatDate } from '@/lib/utils';

import type { CustomerFormData } from './customer-form-types';

interface ContactTabProps {
  form: UseFormReturn<CustomerFormData>;
  customerType: 'individual' | 'business';
  countyOpen: boolean;
  setCountyOpen: (open: boolean) => void;
  customer: Customer | null;
}

export const ContactTab = ({
  form,
  customerType,
  countyOpen,
  setCountyOpen,
  customer,
}: ContactTabProps) => {
  return (
    <TabsContent value="contact" className="space-y-5 mt-4">
      {/* PF Section */}
      {customerType === 'individual' ? (
        <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <User2 className="h-4 w-4 text-primary" />
            Persoană Fizică
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="first_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Prenume *</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 text-sm" placeholder="Ion" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="last_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Nume *</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 text-sm" placeholder="Popescu" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Email *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      className="h-10 text-sm"
                      type="email"
                      placeholder="ion@email.com"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Telefon *</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 text-sm" placeholder="0740123456" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>
      ) : (
        /* PJ Section */
        <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Persoană Juridică
          </p>
          <FormField
            control={form.control}
            name="company_name"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs">Denumire Firmă *</FormLabel>
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Auto Service SRL" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="legal_form"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Formă Juridică</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-10 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {['SRL', 'SA', 'SNC', 'SCS', 'PFA', 'II', 'IF', 'SCA', 'RA', 'ONG'].map(
                        (lf) => (
                          <SelectItem key={lf} value={lf}>
                            {lf}
                          </SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="cui"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">CUI *</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 text-sm" placeholder="RO12345678" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Email *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      className="h-10 text-sm"
                      type="email"
                      placeholder="office@firma.ro"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Telefon *</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 text-sm" placeholder="0740123456" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="reg_commerce"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs">Nr. Reg. Comerțului</FormLabel>
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="J40/1234/2026" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="vat_payer"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border border-border/60 p-3 bg-background">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="font-medium leading-none cursor-pointer select-none text-sm">
                  Plătitor TVA
                </FormLabel>
              </FormItem>
            )}
          />
        </div>
      )}

      {/* Address Section */}
      <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm font-semibold text-foreground flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          Adresă
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Oraș *" />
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
                <Popover open={countyOpen} onOpenChange={setCountyOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        className={cn(
                          'w-full h-8 text-sm justify-between font-normal',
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
                      <CommandInput placeholder="Caută județ..." />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Stradă" />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Nr." />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Bloc" />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Sc." />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Etaj" />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Ap." />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Cod Poștal" />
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
                <FormControl>
                  <Input {...field} className="h-10 text-sm" placeholder="Țară" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Lead Section */}
      <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" />
          Lead
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="lead_source"
            render={({ field }) => (
              <FormItem>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-10 text-sm">
                      <SelectValue placeholder="Selectează sursa" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {LEAD_SOURCES.map((source) => (
                      <SelectItem key={source} value={source}>
                        {source}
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
            name="lead_status"
            render={({ field }) => (
              <FormItem>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-10 text-sm">
                      <SelectValue placeholder="Selectează status" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CUSTOMER_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>
    </TabsContent>
  );
};
