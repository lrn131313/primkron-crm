import { Check, ChevronsUpDown } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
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
import { TestDriveSursaPicker } from '@/features/document-form/components/TestDriveSursaPicker';
import { VanzareSursaPicker } from '@/features/document-form/components/VanzareSursaPicker';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';
import { useDuplicateDocumentGuard } from '@/features/document-form/hooks/useDuplicateDocumentGuard';
import { useDuplicatePickerNotes } from '@/features/document-form/hooks/useDuplicatePickerNotes';
import {
  type TestDrivePentruDocument,
  useTestDriveuriPentruDocument,
} from '@/features/document-form/hooks/useTestDriveuriPentruDocument';
import {
  useVanzariPentruDocument,
  type VanzarePentruDocument,
} from '@/features/document-form/hooks/useVanzariPentruDocument';
import {
  type CampulSchimbat,
  documentulMaiEAlVanzarii,
} from '@/features/document-form/lib/legaturaCuVanzarea';
import { useAuth } from '@/hooks/useAuth';
import { getContractTypeInfo } from '@/hooks/useContracts';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { TIP_ACORD_TEST_DRIVE } from '@/lib/contracts/acordTestDrive';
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
  // La editare nu se mai schimbă nici vânzarea, nici programarea: cifrele
  // documentului sunt înghețate, iar mutarea lui pe altă afacere (sau pe altă
  // plimbare) ar rescrie tăcut ce s-a tipărit deja.
  const esteEditare = Boolean(contract);

  const typeInfo = documentType ? getContractTypeInfo(documentType) : null;
  const customerLabel = typeInfo?.requiresCustomer ? 'Client *' : 'Client';
  const carLabel = typeInfo?.requiresCar ? 'Mașină *' : 'Mașină';

  // ── Acordul de test drive: programarea, nu client + mașină ────────────────
  //
  // Ownerul, 22 aug 2026: „dacă vrei să generezi document test drive de pe
  // modulul de documente, trebuie să selectezi intrarea de test drive, nu
  // client și mașină individual."
  //
  // Deci pe tipul ăsta clientul și mașina se CITESC din programare și rămân
  // blocate. Nu ca să fie greu, ci ca hârtia să nu poată spune altceva decât
  // agenda: până acum se putea tipări un acord pentru Popescu pe o mașină pe
  // care Popescu n-a condus-o niciodată, iar programarea din agendă nu știa
  // nimic despre hârtie (33 de programări, 49 de acorduri, ZERO legături).
  const esteAcordTestDrive = documentType === TIP_ACORD_TEST_DRIVE;
  const testDriveId = form.watch('test_drive_id');
  const { data: testDriveuri = [], isLoading: testDriveuriSeIncarca } =
    useTestDriveuriPentruDocument(esteAcordTestDrive && !esteEditare);

  const alegeTestDriveul = useCallback(
    (t: TestDrivePentruDocument) => {
      form.setValue('test_drive_id', t.id, { shouldDirty: true, shouldValidate: true });
      form.setValue('customer_id', t.customer_id, { shouldDirty: true, shouldValidate: true });
      form.setValue('car_id', t.car_id ?? '', { shouldDirty: true, shouldValidate: true });
      // Data, traseul, durata și kilometrii sunt ai PLIMBĂRII, nu ai hârtiei —
      // se copiază din programare ca cele două să nu se poată contrazice.
      form.setValue('test_drive_date', t.test_drive_date ?? '', {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue('test_drive_route', t.test_drive_route ?? '', { shouldDirty: true });
      form.setValue('test_drive_duration', t.test_drive_duration ?? undefined, {
        shouldDirty: true,
      });
      form.setValue('test_drive_km_start', t.test_drive_km_start ?? undefined, {
        shouldDirty: true,
      });
      form.setValue('test_drive_km_end', t.test_drive_km_end ?? undefined, { shouldDirty: true });
    },
    [form]
  );

  /**
   * 🟥 „Emite acordul" trimitea DOAR legătura, nu şi ce ţine de ea.
   *
   * Măsurat pe ecran, 22 aug 2026: butonul de pe fișa test drive-ului deschidea
   * `/documente/nou?type=test_drive&testDriveId=…`, selectorul rămânea pe „Alege
   * programarea", iar Client şi Mașină erau goale — şi BLOCATE, fiindcă pe acest
   * tip se citesc din programare. Adică un formular pe care nu-l puteai completa
   * nici cu mâna, nici din listă.
   *
   * Cauza: `alegeTestDriveul` se cheamă doar când omul alege din listă. Adresa
   * scrie `test_drive_id` în formular, dar restul rubricilor nu vin după el.
   *
   * Se rulează O SINGURĂ dată, când lista chiar a sosit şi conţine programarea
   * cerută — un `useRef` ţine minte că s-a făcut, ca o corectură de mai târziu
   * (omul schimbă programarea) să nu fie rescrisă de efect.
   */
  const programareaDinAdresaAplicata = useRef(false);
  useEffect(() => {
    if (programareaDinAdresaAplicata.current) return;
    if (!esteAcordTestDrive || esteEditare || !testDriveId) return;
    const dinAdresa = testDriveuri.find((t) => t.id === testDriveId);
    if (!dinAdresa) return;
    programareaDinAdresaAplicata.current = true;
    alegeTestDriveul(dinAdresa);
  }, [esteAcordTestDrive, esteEditare, testDriveId, testDriveuri, alegeTestDriveul]);

  const filteredAgents = teamMembers.filter((m) => {
    const term = agentSearch.toLowerCase();
    return (
      !term || m.full_name?.toLowerCase().includes(term) || m.email?.toLowerCase().includes(term)
    );
  });

  const selectedAgentId = form.watch('assigned_agent_id');
  const selectedAgent = teamMembers.find((m) => m.id === selectedAgentId);

  // ── Scurtătura: pornește de la o vânzare ──────────────────────────────────
  //
  // Documentul se putea face doar din client + mașină, chiar dacă vânzarea
  // exista și le știa pe amândouă. Mai rău: prețul venea de pe MAȘINĂ, deci
  // hârtia putea tipări prețul de listă unui client care negociase o reducere.
  //
  // Rămâne OPȚIONAL: contractul cadru trebuie să se poată face și fără vânzare,
  // fiindcă semnarea lui e ceea ce naște vânzarea. Cerută, ar fi o buclă.
  //
  // La editare nu se mai schimbă: cifrele documentului sunt înghețate, iar
  // mutarea lui pe altă afacere ar rescrie tăcut ce s-a tipărit deja.
  const saleId = form.watch('sale_id');
  const { data: vanzari = [], isLoading: vanzariSeIncarca } = useVanzariPentruDocument(
    !esteEditare && !esteAcordTestDrive
  );

  const alegeVanzarea = (v: VanzarePentruDocument) => {
    form.setValue('sale_id', v.id, { shouldDirty: true });
    form.setValue('customer_id', v.customer_id, { shouldDirty: true, shouldValidate: true });
    if (v.car_id) {
      form.setValue('car_id', v.car_id, { shouldDirty: true, shouldValidate: true });
    } else if (v.masinaStearsa) {
      /* 🟥 Vânzarea arată spre o mașină ȘTEARSĂ (1 din 10 vânzări deschise,
         măsurat 15 aug 2026). Până acum câmpul rămânea gol fără o vorbă, iar
         omul se uita la o casetă care scria „Selectează mașina" chiar după ce
         alesese o vânzare cu Toyota în nume. Nu ghicim o mașină în locul lui —
         îi spunem de ce e gol şi îl lăsăm să aleagă. */
      toast.warning('Mașina din vânzare a fost ștearsă', {
        description: 'Alege mașina de mai jos — restul datelor au venit din vânzare.',
      });
    }
    // Cele trei prețuri vin din vânzare, nu de pe mașină. Poza lipsește pe
    // vânzările de dinainte de 7 aug — atunci se lasă în pace și le completează
    // `DateTab` din mașină, ca înainte.
    if (v.list_price != null) {
      form.setValue('list_price', v.list_price, { shouldDirty: true, shouldValidate: true });
      form.setValue('discount', v.discount_amount, { shouldDirty: true, shouldValidate: true });
      form.setValue('sale_price', v.sale_price, { shouldDirty: true, shouldValidate: true });
    }
  };

  const renuntaLaVanzare = () => {
    // Se șterge doar legătura. Clientul și mașina rămân — omul tocmai le-a ales
    // prin ea, iar golirea lor l-ar pune să caute din nou ce avea deja.
    form.setValue('sale_id', '', { shouldDirty: true });
  };

  /**
   * Ai schimbat cu mâna clientul sau mașina? Atunci documentul nu mai e al
   * vânzării ăleia — și eticheta de sus n-are voie să pretindă că e.
   *
   * 🟥 Raportat de owner pe 15 aug 2026: alegeai vânzarea, apoi schimbai
   * clientul, iar sus continua să scrie aceeași vânzare — dar dedesubt era alt
   * client și altă mașină. `sale_id` pleca aşa în bază: un document care spune
   * „din vânzarea X" cu altcineva pe el. Pe hârtia dată clientului nu se vede
   * nimic; se vede abia când cineva caută documentele unei afaceri şi găseşte
   * unul străin înăuntru.
   *
   * De ce aici și nu într-un `useEffect`: `alegeVanzarea` scrie trei câmpuri
   * una după alta. Un efect care compară după fiecare scriere ar prinde starea
   * pe jumătate (vânzarea pusă, clientul încă cel vechi) și ar rupe legătura
   * exact în clipa în care tocmai a fost făcută. Aici se apelează DOAR când
   * omul alege el ceva din listă — deci nu există „pe jumătate".
   */
  const rupeLegaturaDacaNuMaiPotriveste = (camp: CampulSchimbat, valoareNoua: string | null) => {
    if (!saleId) return;
    const vanzarea = vanzari.find((v) => v.id === saleId);
    // Nu ştim vânzarea (listă veche, s-a închis între timp) — nu ghicim.
    if (!vanzarea) return;
    if (documentulMaiEAlVanzarii(vanzarea, camp, valoareNoua)) return;

    form.setValue('sale_id', '', { shouldDirty: true });
    toast.info('Am scos legătura cu vânzarea', {
      description:
        camp === 'customer_id'
          ? 'Ai ales alt client decât cel din vânzare, deci documentul nu mai pornește de la ea.'
          : 'Ai ales altă mașină decât cea din vânzare, deci documentul nu mai pornește de la ea.',
    });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold">Părți</h3>
      </div>

      <div className="space-y-4">
        {documentType && (
          <DuplicateDocumentWarning result={duplicateGuard} documentType={documentType} />
        )}

        {/* Programarea de test drive — POARTĂ: fără ea nu există acord */}
        {esteAcordTestDrive && !esteEditare && (
          <FormField
            control={form.control}
            name="test_drive_id"
            render={() => (
              <TestDriveSursaPicker
                testDriveuri={testDriveuri}
                seIncarca={testDriveuriSeIncarca}
                alesId={testDriveId || undefined}
                onAlege={alegeTestDriveul}
              />
            )}
          />
        )}

        {/* Vânzarea-sursă — scurtătură, nu poartă. Nu are ce căuta pe acordul
            de test drive: hârtia aia vine din agendă, nu dintr-o afacere. */}
        {!esteEditare && !esteAcordTestDrive && (
          <VanzareSursaPicker
            vanzari={vanzari}
            seIncarca={vanzariSeIncarca}
            vanzareAleasaId={saleId || undefined}
            onAlege={alegeVanzarea}
            onGoleste={renuntaLaVanzare}
          />
        )}

        {/* Customer */}
        <FormField
          control={form.control}
          name="customer_id"
          render={({ field }) => (
            <CustomerCombobox
              field={{
                ...field,
                onChange: (valoare: string | null) => {
                  field.onChange(valoare);
                  rupeLegaturaDacaNuMaiPotriveste('customer_id', valoare);
                },
              }}
              label={customerLabel}
              rowNotes={customerNotes}
              disabled={esteAcordTestDrive}
            />
          )}
        />

        {/* Car */}
        <FormField
          control={form.control}
          name="car_id"
          render={({ field }) => (
            <CarCombobox
              field={{
                ...field,
                onChange: (valoare: string | null) => {
                  field.onChange(valoare);
                  rupeLegaturaDacaNuMaiPotriveste('car_id', valoare);
                },
              }}
              label={carLabel}
              statuses={['available', 'reserved', 'sold_pending', 'sold']}
              clearable={!esteAcordTestDrive}
              rowNotes={carNotes}
              disabled={esteAcordTestDrive}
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
