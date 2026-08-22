import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PropagateListPriceButton } from '@/features/document-form/components/PropagateListPriceButton';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';
import { isFinancialDocument, isTestDriveDocument } from '@/features/document-form/schema';
import { useBnrRate } from '@/hooks/useBnrRate';
import { useCarById } from '@/hooks/useCars';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';
import {
  ANNEX_SHORT_LABELS,
  PARENT_CONTRACT_TYPE,
  priceCurrencyStyleFor,
  requiresSalePrice,
} from '@/lib/documentTypeGroups';
import { effectiveLeiRate, type LeiRateMode, leiFromEur } from '@/lib/leiConversion';
import { PAYMENT_METHOD_OPTIONS } from '@/lib/paymentMethods';

/** Task 17 — package checkbox rows (Anexa 1 → 3 order). */
const PACKAGE_OPTIONS = [
  { name: 'generate_anexa_spec', label: ANNEX_SHORT_LABELS.anexa_spec },
  { name: 'generate_gdpr', label: ANNEX_SHORT_LABELS.gdpr },
  { name: 'generate_pvr', label: ANNEX_SHORT_LABELS.pvr },
] as const;

export function DateTab() {
  const { form, contract } = useDocumentFormInstance();
  const documentType = useWatch({ control: form.control, name: 'document_type' });
  const carId = useWatch({ control: form.control, name: 'car_id' });

  const showFinancial = isFinancialDocument(documentType);
  const showTestDrive = isTestDriveDocument(documentType);

  // ── Cifrele plimbării sunt ale AGENDEI, nu ale hârtiei ────────────────────
  //
  // De pe 22 aug 2026 acordul se tipărește dintr-o programare (`test_drive_id`).
  // Data, traseul, durata și kilometrii se copiază din ea la alegere — iar aici
  // rămân doar de citit, ca hârtia să nu poată spune altă oră decât agenda.
  // Se schimbă într-un singur loc: pe fișa test drive-ului.
  const testDriveId = form.watch('test_drive_id');
  const dinProgramare = showTestDrive && Boolean(testDriveId);
  // Marks the price label with `*` on the types where the schema demands > 0,
  // so the requirement is visible before the submit fails.
  const priceRequired = requiresSalePrice(documentType);
  // Package generation is a CREATE-time concern only — in edit mode the
  // contract already exists and annexes are managed from the detail page.
  const showPackage = !contract && documentType === PARENT_CONTRACT_TYPE;

  // INV-24: Km sync button on the test-drive Km Plecare field copies
  // mileage from the linked car. The hook is enabled only when a car
  // is selected — `useCarById` no-ops on an undefined id.
  const { car: selectedCar } = useCarById(carId || undefined);
  const carMileage = selectedCar?.mileage ?? null;

  const salePrice = useWatch({ control: form.control, name: 'sale_price' });
  const listPrice = useWatch({ control: form.control, name: 'list_price' });
  const discount = useWatch({ control: form.control, name: 'discount' });
  const leiRateMode = useWatch({ control: form.control, name: 'lei_rate_mode' });
  const leiManualRate = useWatch({ control: form.control, name: 'lei_manual_rate' });
  // Și contractul cadru: art. 4.1 numește sursa cursului de facturare printr-un
  // chip (`sale.lei_rate_source`), deci alegerea modului trebuie oferită și aici,
  // altfel fraza ar rămâne fixă pe BNR — exact ce am scos din șablon.
  const showConversion = documentType === 'cvc_national' || documentType === PARENT_CONTRACT_TYPE;
  const { data: bnr } = useBnrRate(showConversion);

  // ── Preț listă − discount = preț final ───────────────────────────────────
  const carListPrice = selectedCar?.list_price ?? null;
  const currencyStyle = priceCurrencyStyleFor(documentType);

  /**
   * Moștenirea de pe mașină. O singură dată, la prima mașină care aduce un preț:
   * `hydratedCarRef` reține pentru ce mașină am completat deja, ca o refetch-uire
   * în fundal să nu rescrie cifra pe care agentul tocmai a corectat-o (INV-22,
   * același motiv ca `hydratedRef` din formularul de mașină). Schimbarea mașinii
   * din pasul „Părți" moștenește din nou — e altă mașină, alt preț.
   */
  const hydratedCarRef = useRef<string | null>(null);
  useEffect(() => {
    if (!carId) {
      hydratedCarRef.current = null;
      return;
    }
    if (hydratedCarRef.current === carId) return;
    if (carListPrice == null) return;
    hydratedCarRef.current = carId;
    // Documentul existent își păstrează prețul: `contractToFormValues` l-a pus
    // deja din poza lui, iar poza e adevărul pentru ce s-a tipărit.
    if (form.getValues('list_price') != null) return;
    form.setValue('list_price', carListPrice, { shouldDirty: false });
  }, [carId, carListPrice, form]);

  /**
   * Finalul e derivat, dar se SCRIE în `sale_price` — restul schemei (avansul,
   * conversia în lei, cerința de preț pe tipurile de vânzare) și toți
   * consumatorii din aval lucrează în continuare cu un singur câmp, exact ca
   * înainte. Doar cine îl completează s-a schimbat.
   */
  /** Agentul a corectat prețul de listă pe document față de ce știe mașina. */
  const listaDiferaDeMasina =
    carListPrice != null && Number(listPrice) > 0 && Number(listPrice) !== carListPrice;

  const finalPrice = useMemo(() => {
    const lista = Number(listPrice);
    if (!(lista > 0)) return null;
    const reducere = Number(discount) || 0;
    return Math.max(0, lista - reducere);
  }, [listPrice, discount]);

  useEffect(() => {
    if (finalPrice == null) return;
    if (Number(salePrice) === finalPrice) return;
    form.setValue('sale_price', finalPrice, { shouldDirty: true, shouldValidate: true });
  }, [finalPrice, salePrice, form]);

  const conversionPreview = useMemo(() => {
    if (!showConversion || salePrice == null) return null;
    const rate = effectiveLeiRate({
      mode: (leiRateMode ?? 'bnr') as LeiRateMode,
      bnrRate: bnr?.rate ?? null,
      manualRate: leiManualRate ?? null,
    });
    if (rate == null) return null;
    return { rate, lei: leiFromEur(salePrice, rate) };
  }, [showConversion, salePrice, leiRateMode, leiManualRate, bnr]);

  return (
    <>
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
              {/* Preț listă − Discount = Preț final. Finalul nu se tastează:
                  cât timp erau două câmpuri independente, nimic nu împiedica
                  emiterea unui document în care cele trei cifre tipărite una
                  sub alta nu se adunau. Acum greșeala e imposibilă, nu doar
                  semnalată. */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="list_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {priceRequired ? 'Preț Listă (EUR) *' : 'Preț Listă (EUR)'}
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="0"
                          {...field}
                          value={field.value ?? ''}
                          className="h-8 text-sm"
                        />
                      </FormControl>
                      <p className="text-xs text-muted-foreground">
                        {carListPrice != null
                          ? `De pe mașină: ${formatContractPriceEUR(carListPrice, 'symbol')}. Modificarea rămâne pe document.`
                          : 'Mașina nu are preț de listă — completează-l aici.'}
                      </p>
                      {/* Propagarea către mașină e o acțiune SEPARATĂ, cerută
                          explicit. Automat ar fi greșit: prețul de listă al
                          mașinii alimentează stocul, filtrele, rapoartele de
                          stoc și anunțul public — un preț negociat pentru un
                          client n-are voie să devină prețul pentru toți. */}
                      {carId && carListPrice != null && listaDiferaDeMasina && (
                        <PropagateListPriceButton
                          carId={carId}
                          documentPrice={Number(listPrice)}
                          carPrice={carListPrice}
                          carUpdatedAt={selectedCar?.updated_at}
                        />
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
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
                <FormItem>
                  <FormLabel>Preț Final (EUR)</FormLabel>
                  <Input
                    readOnly
                    tabIndex={-1}
                    aria-readonly="true"
                    value={
                      finalPrice != null ? formatContractPriceEUR(finalPrice, currencyStyle) : ''
                    }
                    placeholder="—"
                    className="h-8 text-sm font-semibold bg-muted/50 cursor-default"
                  />
                  <p className="text-xs text-muted-foreground">
                    Cifra care apare pe document. Se calculează: listă − discount.
                  </p>
                </FormItem>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                          {/* Options come from the shared allowlist so they can no
                              longer drift from the DB CHECK (2026-07-25 fix). */}
                          {PAYMENT_METHOD_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {showConversion && (
                <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
                  <h4 className="text-sm font-semibold">Conversie în lei</h4>
                  <FormField
                    control={form.control}
                    name="lei_rate_mode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Curs de conversie</FormLabel>
                        <FormControl>
                          <RadioGroup
                            value={field.value ?? 'bnr'}
                            onValueChange={field.onChange}
                            className="flex flex-col gap-2"
                          >
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value="bnr" id="lei-mode-bnr" />
                              <Label htmlFor="lei-mode-bnr" className="font-normal">
                                Curs BNR{bnr?.rate != null ? ` (${bnr.rate.toFixed(4)} lei/€)` : ''}
                              </Label>
                            </div>
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value="bnr_plus1" id="lei-mode-plus1" />
                              <Label htmlFor="lei-mode-plus1" className="font-normal">
                                Curs BNR +1%
                                {bnr?.rate != null
                                  ? ` (${(bnr.rate * 1.01).toFixed(4)} lei/€)`
                                  : ''}
                              </Label>
                            </div>
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value="manual" id="lei-mode-manual" />
                              <Label htmlFor="lei-mode-manual" className="font-normal">
                                Curs manual
                              </Label>
                            </div>
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {leiRateMode === 'manual' && (
                    <FormField
                      control={form.control}
                      name="lei_manual_rate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Curs manual (lei/€)</FormLabel>
                          <div className="relative">
                            <FormControl>
                              <Input
                                {...field}
                                type="number"
                                min={0}
                                step={0.0001}
                                className="pr-16 h-8 text-sm"
                                value={field.value ?? ''}
                                onKeyDown={(e) => {
                                  if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
                                }}
                                onChange={(e) =>
                                  field.onChange(e.target.value ? Number(e.target.value) : null)
                                }
                              />
                            </FormControl>
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                              lei/€
                            </span>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                  {salePrice == null ? (
                    <p className="text-sm text-muted-foreground">
                      Introdu prețul de vânzare pentru a vedea conversia în lei.
                    </p>
                  ) : conversionPreview ? (
                    <p className="text-sm text-muted-foreground">
                      {new Intl.NumberFormat('ro-RO').format(salePrice)} € ={' '}
                      <span className="font-semibold text-foreground">
                        {new Intl.NumberFormat('ro-RO').format(conversionPreview.lei)} lei
                      </span>{' '}
                      (curs {conversionPreview.rate.toFixed(4)})
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Cursul BNR nu este disponibil — introdu un curs manual.
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {/* Test drive — for test_drive document type */}
          {showTestDrive && (
            <>
              {dinProgramare && (
                <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Datele vin din programarea de test drive și se schimbă acolo, pe fișa ei — așa
                  hârtia nu poate spune altă oră decât agenda.
                </p>
              )}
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
                        disabled={dinProgramare}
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
                        disabled={dinProgramare}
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
                          disabled={dinProgramare}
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
                            disabled={dinProgramare}
                            className="h-8 text-sm"
                          />
                        </FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 shrink-0"
                          disabled={carMileage == null || dinProgramare}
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
                          disabled={dinProgramare}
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

      {/* Task 17 — „Generează și:" annex package (cvc_cadru, create only).
        INV-43: boolean fields wrap in <label> with active/inactive styling. */}
      {showPackage && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold">Generează și:</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            Anexele selectate se creează automat odată cu contractul cadru și rămân legate de el.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {PACKAGE_OPTIONS.map((option) => (
              <FormField
                key={option.name}
                control={form.control}
                name={option.name}
                render={({ field }) => (
                  <FormItem>
                    <label
                      className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                    >
                      <Checkbox checked={field.value ?? false} onCheckedChange={field.onChange} />
                      <span className="text-sm leading-none">{option.label}</span>
                    </label>
                  </FormItem>
                )}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
