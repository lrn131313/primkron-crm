import { Banknote, Check, ChevronsUpDown, UserRoundSearch } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { EchivalentLei } from '@/components/shared/EchivalentLei';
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
import { useMasiniLuateNotes } from '@/features/sale-form/hooks/useMasiniLuateNotes';
import { SALE_PAYMENT_METHODS, SALE_TYPES } from '@/features/sale-form/schema';
import { useCarById } from '@/hooks/useCars';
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
  const { form, sale, teamMembers, fixedCustomerId, fixedCarId, disableAgentSelect } =
    useSaleFormInstance();
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');

  const selectedStatus = form.watch('status');

  // Mașinile ținute deja de o vânzare activă — inclusiv de vânzările altui
  // agent, pe care RLS-ul le ascunde. Fără asta, lista spune „liberă" despre o
  // mașină pe care salvarea o refuză cu 23505.
  const masiniLuate = useMasiniLuateNotes({
    excludeCarId: sale?.car_id,
    enabled: !fixedCarId,
  });

  // ── Preț listă − reducere = preț vânzare ──────────────────────────────────
  //
  // Până acum „Discount" era o căsuță decorativă: se scria, se afișa pe pagina
  // vânzării, dar nu intra în niciun calcul. Puteai avea preț 49.500 și discount
  // 5.000, iar clientul tot 49.500 plătea. Iar prețul de LISTĂ lipsea complet,
  // deci nu exista nicio cifră față de care reducerea să însemne ceva.
  //
  // Acum cele trei se țin una pe alta: schimbi oricare, celelalte se așază.
  // Aceeași socoteală o face deja asistentul de documente (`DateTab`), doar că
  // acolo finalul e READ-ONLY. Aici e tastabil în ambele sensuri, fiindcă unitatea
  // naturală a agentului e cifra pe care o plătește omul, nu reducerea.
  const carId = useWatch({ control: form.control, name: 'car_id' });
  const listPrice = useWatch({ control: form.control, name: 'list_price' });
  const discount = useWatch({ control: form.control, name: 'discount_amount' });
  const { car: masinaAleasa } = useCarById(carId || undefined);
  const pretulMasinii = masinaAleasa?.list_price ?? null;

  // Poza se ia o singură dată per mașină. O vânzare salvată își păstrează poza:
  // ea e adevărul pentru ce s-a negociat atunci, chiar dacă mașina s-a ieftinit
  // de-atunci.
  const masinaHidratata = useRef<string | null>(null);
  useEffect(() => {
    if (!carId) {
      masinaHidratata.current = null;
      return;
    }
    if (masinaHidratata.current === carId) return;
    if (pretulMasinii == null) return;
    masinaHidratata.current = carId;
    if (form.getValues('list_price') != null) return;
    form.setValue('list_price', pretulMasinii, { shouldDirty: false });
    form.setValue('sale_price', pretulMasinii - (Number(form.getValues('discount_amount')) || 0), {
      shouldDirty: false,
    });
  }, [carId, pretulMasinii, form]);

  /** Agentul a schimbat prețul de listă față de ce scrie pe mașină. */
  const listaDiferaDeMasina =
    pretulMasinii != null && listPrice != null && Number(listPrice) !== pretulMasinii;

  const areListaValida = listPrice != null && Number(listPrice) > 0;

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
                rowNotes={masiniLuate}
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
            name="list_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Preț listă (EUR)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={carId ? '0' : '— alege mai întâi mașina'}
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => {
                      const lista = e.target.value ? Number(e.target.value) : null;
                      field.onChange(lista);
                      // Reducerea negociată rămâne; finalul o urmează.
                      if (lista != null) {
                        form.setValue('sale_price', Math.max(0, lista - (Number(discount) || 0)), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    }}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                  />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  {listaDiferaDeMasina
                    ? `Pe mașină scrie ${pretulMasinii} €. Aici rămâne cifra ta.`
                    : 'Poza prețului mașinii. Se schimbă doar aici, nu în vitrină.'}
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="discount_amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Reducere</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    className="h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => {
                      const reducere = e.target.value ? Number(e.target.value) : null;
                      field.onChange(reducere);
                      if (areListaValida) {
                        form.setValue(
                          'sale_price',
                          Math.max(0, Number(listPrice) - (reducere ?? 0)),
                          { shouldDirty: true, shouldValidate: true }
                        );
                      }
                    }}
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
                    className="h-8 text-sm font-semibold"
                    value={field.value ?? ''}
                    onChange={(e) => {
                      const final = e.target.value ? Number(e.target.value) : null;
                      field.onChange(final);
                      // Scrii cifra pe care o plătește omul; reducerea iese singură.
                      if (areListaValida && final != null) {
                        form.setValue('discount_amount', Math.max(0, Number(listPrice) - final), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    }}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                  />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  {areListaValida
                    ? 'Listă − reducere. Scrii oricare două, a treia se așază.'
                    : 'Cifra pe care o plătește clientul.'}
                </p>
                {/*
                  Leii de sub preț. NU se adaugă mod de curs (BNR / BNR+1% /
                  manual) ca la documente: vânzarea nu e un eveniment fiscal.
                  Cursul se îngheață doar unde se mișcă bani sau hârtie —
                  `contracts.lei_rate_mode`, `sale_payments.rate_mode`,
                  `invoices.exchange_rate_used`. Un al patrulea curs, pus aici,
                  ar arăta oficial și n-ar însemna nimic: factura tot pe al ei
                  l-ar folosi. De aceea rândul își spune singur „orientativ".
                */}
                <EchivalentLei sumaEur={field.value} />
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
