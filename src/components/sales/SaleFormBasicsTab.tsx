import { Banknote, Check, ChevronsUpDown, UserRoundSearch } from 'lucide-react';
import { useState } from 'react';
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
import { useSaleFormInstance } from '@/features/sale-form/context/SaleFormContext';
import { SALE_PAYMENT_METHODS, SALE_TYPES } from '@/features/sale-form/schema';
import { getStatusLabel, LOST_REASONS, SALE_STATUSES } from '@/hooks/useSales';
import type { TeamMember } from '@/hooks/useTeamMembers';
import { TRADE_IN_ACTIV } from '@/lib/features/launchScope';
import { cn } from '@/lib/utils';

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function getAgentLabel(member: TeamMember) {
  return member.full_name || `${member.first_name || ''} ${member.last_name || ''}`.trim();
}

export function SaleFormBasicsTab() {
  const { form, teamMembers, fixedCustomerId, fixedCarId, disableAgentSelect } =
    useSaleFormInstance();
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');

  const selectedStatus = form.watch('status');

  const filteredAgents = agentSearch
    ? teamMembers.filter((member) =>
        normalize(getAgentLabel(member)).includes(normalize(agentSearch))
      )
    : teamMembers;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <UserRoundSearch className="h-4 w-4 text-primary" />
          Bază
        </h3>

        <div className="grid gap-4">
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
                            'h-8 w-full justify-between overflow-hidden text-sm font-normal',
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
                          className="h-8 py-0 text-sm"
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

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Banknote className="h-4 w-4 text-primary" />
          Comercial
        </h3>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="sale_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Preț vânzare *</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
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
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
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
                    <SelectTrigger className="h-8 text-sm">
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
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează tipul" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {/* „Trade-in" se FILTREAZĂ la randare, nu se scoate din
                        `SALE_TYPES`. Scos de acolo, `getSaleTypeLabel` n-ar mai
                        avea ce traduce și ar tipări slug-ul brut pe vânzările
                        vechi, iar lista ar arăta placeholderul „Selectează
                        tipul" pe ele — și le-ar rescrie tipul tăcut la prima
                        salvare. Comutatorul e `TRADE_IN_ACTIV` din
                        `src/lib/features/launchScope.ts`.
                        Ăsta e singurul ecran prin care se pot CREA vânzări de
                        trade-in; celelalte patru doar le afișează. */}
                    {SALE_TYPES.filter((type) => TRADE_IN_ACTIV || type.value !== 'trade_in').map(
                      (type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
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
            name="payment_method"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Metodă plată</FormLabel>
                <Select value={field.value || ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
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
                      <SelectTrigger className="h-8 text-sm">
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
                    <Input {...field} placeholder="Detalii suplimentare" className="h-8 text-sm" />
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
