import { Check, ChevronsUpDown } from 'lucide-react';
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
import { FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DuplicateDocumentWarning } from '@/features/document-form/components/DuplicateDocumentWarning';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';
import { useDuplicateDocumentGuard } from '@/features/document-form/hooks/useDuplicateDocumentGuard';
import { useDuplicatePickerNotes } from '@/features/document-form/hooks/useDuplicatePickerNotes';
import { useAuth } from '@/hooks/useAuth';
import { getContractTypeInfo } from '@/hooks/useContracts';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

export function PartiTab() {
  const { form, contract } = useDocumentFormInstance();
  const { members: teamMembers } = useTeamMembers();
  // Agentul se ocupă de dosarele LUI. Doar patronul repartizează.
  //
  // Același tipar ca la vânzări (`useSaleForm` → `disableAgentSelect`) și la
  // test drive. Aici lipsea: oricine putea pune pe document numele altcuiva.
  // Pe hârtie nu se vede — dar în pagina mașinii, a clientului și în raportul
  // de agent scrie cine se ocupă, iar cifra aia devenea a altcuiva.
  //
  // Regula stă și în bază (`_contracts_agentul_isi_pastreaza_dosarul`): un
  // câmp dezactivat în interfață e o sugestie pentru cine intră pe ușa din față.
  const { role } = useAuth();
  const esteAgent = role === 'agent';
  const [agentSearch, setAgentSearch] = useState('');
  const [agentOpen, setAgentOpen] = useState(false);

  // Duplicate check on the pair the dealer just picked. The wizard shell runs
  // the same hook to gate submit — TanStack dedupes the identical key.
  const documentType = form.watch('document_type');
  const customerId = form.watch('customer_id') || undefined;
  const carId = form.watch('car_id') || undefined;
  const duplicateGuard = useDuplicateDocumentGuard({
    documentType,
    customerId,
    carId,
    excludeId: contract?.id,
  });

  // Annotates the OTHER picker once one side is chosen, so a pick that would be
  // refused is visible before the dealer commits to it. Nothing can be marked
  // before the first pick — being a duplicate is a property of the pair.
  const { customerNotes, carNotes } = useDuplicatePickerNotes({
    documentType,
    customerId,
    carId,
    excludeId: contract?.id,
  });

  // `*` derived from the SAME source the validator uses (CONTRACT_TYPES via
  // getContractTypeInfo), so the label and the rule can't disagree. „Mașină" was
  // unmarked while 6 of the 7 types require it, so the requirement only showed
  // up as an error after submit (2026-07-25). A per-dealer custom slug resolves
  // to requires* = false and gets no star — matching what the client-side schema
  // actually enforces for it (the registry checks it server-side).
  const typeInfo = documentType ? getContractTypeInfo(documentType) : null;
  const customerLabel = typeInfo?.requiresCustomer ? 'Client *' : 'Client';
  const carLabel = typeInfo?.requiresCar ? 'Mașină *' : 'Mașină';

  const filteredAgents = teamMembers.filter((m) => {
    const term = agentSearch.toLowerCase();
    return (
      !term || m.full_name?.toLowerCase().includes(term) || m.email?.toLowerCase().includes(term)
    );
  });

  const selectedAgentId = form.watch('assigned_agent_id');
  const selectedAgent = teamMembers.find((m) => m.id === selectedAgentId);

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold">Părți</h3>
      </div>

      <div className="space-y-4">
        {documentType && (
          <DuplicateDocumentWarning result={duplicateGuard} documentType={documentType} />
        )}

        {/* Customer */}
        <FormField
          control={form.control}
          name="customer_id"
          render={({ field }) => (
            <CustomerCombobox field={field} label={customerLabel} rowNotes={customerNotes} />
          )}
        />

        {/* Car */}
        <FormField
          control={form.control}
          name="car_id"
          render={({ field }) => (
            <CarCombobox
              field={field}
              label={carLabel}
              statuses={['available', 'reserved', 'sold_pending', 'sold']}
              clearable
              rowNotes={carNotes}
            />
          )}
        />

        {/* Agent */}
        <FormField
          control={form.control}
          name="assigned_agent_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Agent</FormLabel>
              <Popover
                open={esteAgent ? false : agentOpen}
                onOpenChange={esteAgent ? undefined : setAgentOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    disabled={esteAgent}
                    title={esteAgent ? 'Documentele se întocmesc pe numele tău.' : undefined}
                    className={cn(
                      'w-full justify-between h-8 text-sm font-normal',
                      !field.value && 'text-muted-foreground'
                    )}
                  >
                    {selectedAgent
                      ? selectedAgent.full_name || selectedAgent.email
                      : 'Selectează agentul...'}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0" align="start">
                  <Command shouldFilter={false}>
                    <CommandInput
                      placeholder="Caută agent..."
                      value={agentSearch}
                      onValueChange={setAgentSearch}
                    />
                    <CommandList>
                      <CommandEmpty>Niciun agent găsit.</CommandEmpty>
                      <CommandGroup>
                        <CommandItem
                          onSelect={() => {
                            field.onChange('');
                            setAgentOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4',
                              !field.value ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          Niciun agent
                        </CommandItem>
                        {filteredAgents.map((m) => (
                          <CommandItem
                            key={m.id}
                            onSelect={() => {
                              field.onChange(m.id);
                              setAgentOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4',
                                field.value === m.id ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            {m.full_name || m.email}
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
    </div>
  );
}
