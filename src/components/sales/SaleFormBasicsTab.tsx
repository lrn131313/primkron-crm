import { Banknote, Check, ChevronsUpDown, UserRoundSearch } from 'lucide-react';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { TeamMember } from '@/hooks/useTeamMembers';
import { LOST_REASONS, SALE_STATUSES, getStatusLabel } from '@/hooks/useSales';
import { SALE_PAYMENT_METHODS, SALE_TYPES, type SaleFormValues } from '@/hooks/useSaleForm';
import { cn } from '@/lib/utils';

interface SaleFormBasicsTabProps {
  form: UseFormReturn<SaleFormValues>;
  teamMembers: TeamMember[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  disableAgentSelect?: boolean;
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function getAgentLabel(member: TeamMember) {
  return member.full_name || `${member.first_name || ''} ${member.last_name || ''}`.trim();
}

export function SaleFormBasicsTab({
  form,
  teamMembers,
  fixedCustomerId,
  fixedCarId,
  disableAgentSelect = false,
}: SaleFormBasicsTabProps) {
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');

  const selectedStatus = form.watch('status');

  const filteredAgents = agentSearch
    ? teamMembers.filter((member) =>
        normalize(getAgentLabel(member)).includes(normalize(agentSearch))
      )
    : teamMembers;

  return (
    <div className="grid gap-6">
      <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <UserRoundSearch className="h-4 w-4 text-primary" />
          Bază
        </p>

        <div className="grid gap-4">
          <FormField
            control={form.control}
            name="customer_id"
            render={({ field }) => (
              <CustomerCombobox field={field} disabled={!!fixedCustomerId} />
            )}
          />

          <FormField
            control={form.control}
            name="car_id"
            render={({ field }) => (
              <CarCombobox
                field={field}
                label="Mașină"
                statuses={['available', 'reserved', 'sold_pending']}
                clearable
                disabled={!!fixedCarId}
              />
            )}
          />

          <FormField
            control={form.control}
            name="agent_id"
            render={({ field }) => {
              const selectedAgent = teamMembers.find((member) => member.id === field.value);

              return (
                <FormItem className="flex flex-col">
                  <FormLabel className="text-sm">Agent *</FormLabel>
                  <Popover
                    open={disableAgentSelect ? false : agentOpen}
                    onOpenChange={setAgentOpen}
                  >
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          disabled={disableAgentSelect}
                          className={cn(
                            'h-9 w-full justify-between overflow-hidden text-sm font-normal',
                            !field.value && 'text-muted-foreground'
                          )}
                        >
                          <span className="truncate">
                            {selectedAgent ? getAgentLabel(selectedAgent) : 'Selectează agentul'}
                          </span>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-[--radix-popover-trigger-width] min-w-[280px] p-0"
                      align="start"
                    >
                      <Command shouldFilter={false}>
                        <CommandInput
                          placeholder="Caută agent..."
                          value={agentSearch}
                          onValueChange={setAgentSearch}
                        />
                        <CommandList className="max-h-[240px]">
                          <CommandEmpty>Nu s-a găsit niciun agent.</CommandEmpty>
                          <CommandGroup>
                            {filteredAgents.map((member) => (
                              <CommandItem
                                key={member.id}
                                value={member.id}
                                onSelect={() => {
                                  field.onChange(member.id);
                                  setAgentOpen(false);
                                  setAgentSearch('');
                                }}
                              >
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4 shrink-0',
                                    field.value === member.id ? 'opacity-100' : 'opacity-0'
                                  )}
                                />
                                <span className="truncate">{getAgentLabel(member)}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              );
            }}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Banknote className="h-4 w-4 text-primary" />
          Comercial
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="sale_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Preț vânzare *</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    className="h-9 text-sm"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="discount_amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Discount</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    className="h-9 text-sm"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Status *</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Selectează statusul" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {SALE_STATUSES.map((status) => (
                      <SelectItem key={status.value} value={status.value}>
                        {status.label}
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
            name="sale_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Tip vânzare</FormLabel>
                <Select value={field.value || ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Selectează tipul" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {SALE_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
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
            name="payment_method"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Metodă plată</FormLabel>
                <Select value={field.value || ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Selectează metoda" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {SALE_PAYMENT_METHODS.map((method) => (
                      <SelectItem key={method.value} value={method.value}>
                        {method.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {selectedStatus === 'pierdut' && (
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="lost_reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm">Motiv pierdere *</FormLabel>
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue
                          placeholder={
                            selectedStatus ? getStatusLabel(selectedStatus) : 'Selectează motivul'
                          }
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {LOST_REASONS.map((reason) => (
                        <SelectItem key={reason.value} value={reason.value}>
                          {reason.label}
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
              name="lost_reason_detail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm">Detalii motiv</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Detalii suplimentare" className="h-9 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
}
