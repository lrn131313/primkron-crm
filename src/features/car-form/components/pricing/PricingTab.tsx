import { Banknote, Plus, Sparkles, Trash2, TrendingUp, Truck } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { EchivalentLei } from '@/components/shared/EchivalentLei';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useCarFormInstance, useCarFormPricing } from '@/features/car-form/context/CarFormContext';
import type { CarFormValues } from '@/hooks/useCarForm';
import { TRADE_IN_ACTIV } from '@/lib/features/launchScope';
import { AvertismentMonedaPret } from './AvertismentMonedaPret';

export function PricingTab() {
  const { form } = useCarFormInstance();
  const { visibleOtherCosts, setVisibleOtherCosts } = useCarFormPricing();
  const listPriceEur = form.watch('list_price');
  const priceRon = form.watch('price_ron');

  return (
    <TabsContent value="pret" className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden">
      {/* Preț Achiziție */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Banknote className="h-4 w-4 text-primary" />
          Preț Achiziție
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="price_ron"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Preț Achiziție (RON) *</FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      step={0.01}
                      className="pr-14 h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                    RON
                  </span>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Costuri Suplimentare */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Truck className="h-4 w-4 text-primary" />
          Costuri Suplimentare
        </h3>

        {/* Subcategory A: Pregătire Auto */}
        <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
          Pregătire Auto
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CostField form={form} name="cost_reconditioning" label="Recondiționare" />
          <CostField form={form} name="cost_detailing" label="Detailing" />
          <CostField form={form} name="cost_tires" label="Anvelope" />
          <CostField form={form} name="cost_maintenance" label="Mentenanță" />
        </div>

        {/* Subcategory B: Logistică & Acte */}
        <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
          Logistică & Acte
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CostField form={form} name="cost_transport" label="Transport" />
          <CostField form={form} name="cost_rar" label="Activități RAR" />
          <CostField form={form} name="cost_temp_plates" label="Numere Provizorii" />
          <CostField form={form} name="cost_tv" label="Cost T/V" />
        </div>

        {/* Subcategory C: Vânzare & Comisioane */}
        <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
          Vânzare & Comisioane
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CostField form={form} name="cost_buyer_commission" label="Comision Achizitor" />
          <CostField form={form} name="cost_sale_commission" label="Comision Vânzare" />
          <CostField form={form} name="cost_ad_platform" label="Publicare Anunț" />
          <CostField form={form} name="cost_rca" label="Asigurare RCA" />
          <CostField form={form} name="cost_warranty" label="Garanție Autoturism" />
        </div>

        {/* Subcategory D: Alte Costuri (dynamic repeater) */}
        <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
          Alte Costuri
        </p>
        <div className="space-y-3">
          {/* Cost suplimentar 1 */}
          {visibleOtherCosts >= 1 && (
            <div className="flex items-end gap-2">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <FormField
                  control={form.control}
                  name="cost_other_label"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Denumire cost suplimentar 1</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder="ex: Polișare, Folie, etc."
                          className="h-8 text-sm"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_other"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sumă</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14 h-8 text-sm"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          RON
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => {
                  if (visibleOtherCosts === 3) {
                    form.setValue('cost_other', form.getValues('cost_other_2'));
                    form.setValue('cost_other_label', form.getValues('cost_other_2_label'));
                    form.setValue('cost_other_2', form.getValues('cost_other_3'));
                    form.setValue('cost_other_2_label', form.getValues('cost_other_3_label'));
                    form.setValue('cost_other_3', 0);
                    form.setValue('cost_other_3_label', null);
                    setVisibleOtherCosts(2);
                  } else if (visibleOtherCosts === 2) {
                    form.setValue('cost_other', form.getValues('cost_other_2'));
                    form.setValue('cost_other_label', form.getValues('cost_other_2_label'));
                    form.setValue('cost_other_2', 0);
                    form.setValue('cost_other_2_label', null);
                    setVisibleOtherCosts(1);
                  } else {
                    form.setValue('cost_other', 0);
                    form.setValue('cost_other_label', null);
                    setVisibleOtherCosts(0);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Cost suplimentar 2 */}
          {visibleOtherCosts >= 2 && (
            <div className="flex items-end gap-2">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <FormField
                  control={form.control}
                  name="cost_other_2_label"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Denumire cost suplimentar 2</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder="ex: Inscripționare, etc."
                          className="h-8 text-sm"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_other_2"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sumă</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14 h-8 text-sm"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          RON
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => {
                  if (visibleOtherCosts === 3) {
                    form.setValue('cost_other_2', form.getValues('cost_other_3'));
                    form.setValue('cost_other_2_label', form.getValues('cost_other_3_label'));
                    form.setValue('cost_other_3', 0);
                    form.setValue('cost_other_3_label', null);
                    setVisibleOtherCosts(2);
                  } else {
                    form.setValue('cost_other_2', 0);
                    form.setValue('cost_other_2_label', null);
                    setVisibleOtherCosts(1);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Cost suplimentar 3 */}
          {visibleOtherCosts >= 3 && (
            <div className="flex items-end gap-2">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <FormField
                  control={form.control}
                  name="cost_other_3_label"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Denumire cost suplimentar 3</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder="ex: Altele"
                          className="h-8 text-sm"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_other_3"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sumă</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14 h-8 text-sm"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          RON
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => {
                  form.setValue('cost_other_3', 0);
                  form.setValue('cost_other_3_label', null);
                  setVisibleOtherCosts(2);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}

          {visibleOtherCosts < 3 && (
            <Button
              type="button"
              size="sm"
              className="h-8 text-sm"
              onClick={() => setVisibleOtherCosts(visibleOtherCosts + 1)}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Adaugă cost
            </Button>
          )}
        </div>
      </div>

      {/* Total & Vânzare */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" />
          Total & Vânzare
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="total_cost"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Cost Total</FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      type="text"
                      readOnly
                      className="bg-muted font-semibold pr-14 h-8 text-sm"
                      value={
                        (field.value || 0) > 0
                          ? new Intl.NumberFormat('ro-RO', {
                              maximumFractionDigits: 2,
                            }).format(field.value || 0)
                          : ''
                      }
                    />
                  </FormControl>
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                    RON
                  </span>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="list_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs text-primary font-semibold">
                  Preț Vânzare (EUR) *
                </FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      step={0.01}
                      className="border-primary/30 ring-1 ring-primary/20 font-semibold pr-14 h-8 text-sm"
                      value={field.value || ''}
                      onChange={(e) =>
                        field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                      }
                    />
                  </FormControl>
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                    EUR
                  </span>
                </div>
                <EchivalentLei sumaEur={listPriceEur} />
                <AvertismentMonedaPret listPriceEur={listPriceEur} priceRon={priceRon} />
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="msrp"
          render={({ field }) => (
            <FormItem>
              <FormLabel>MSRP (EUR)</FormLabel>
              <div className="relative">
                <FormControl>
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    step={0.01}
                    className="pr-14 h-8 text-sm"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                  EUR
                </span>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="vat_deductible"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">TVA Deductibil</span>
                </label>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="negotiable"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Negociabil</span>
                </label>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="leasing_takeover"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Predare leasing</span>
                </label>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="tva_la_marja"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">TVA la marjă</span>
                </label>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="financing_available"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Finanțare disponibilă</span>
                </label>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="featured"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Mașină promovată</span>
                </label>
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Valoare & Piață */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          Valoare & Piață
        </h3>

        {/* Rubrica „Valoare la Schimb (RON)" e ASCUNSĂ, nu ștearsă: se aprinde
            înapoi din comutatorul `TRADE_IN_ACTIV` („trade-in activ") din
            `src/lib/features/launchScope.ts`, unde scrie și de ce e stins.
            Câmpul rămâne în schemă, în starea formularului și în mapper — scos
            de acolo, prima salvare a unei mașini care avea valoare pusă i-ar
            șterge-o tăcut din bază. Cât e stins, rândul stă pe o singură
            coloană, ca „Valoare Estimată Piață" să nu rămână lângă o jumătate
            de rând goală; la reaprindere se pune la loc pe două. */}
        <div
          className={`grid gap-4 ${TRADE_IN_ACTIV ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
        >
          {TRADE_IN_ACTIV && (
            <FormField
              control={form.control}
              name="trade_in_value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valoare la Schimb (RON)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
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
          <FormField
            control={form.control}
            name="market_value_estimated"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Valoare Estimată Piață (RON)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    placeholder="0"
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

        <FormField
          control={form.control}
          name="featured_until"
          render={({ field }) => (
            <FormItem className="min-w-0 overflow-hidden">
              <FormLabel>Promovat Până La</FormLabel>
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
    </TabsContent>
  );
}

/** Reusable cost field with RON suffix to reduce repetition */
function CostField({
  form,
  name,
  label,
}: {
  form: UseFormReturn<CarFormValues>;
  name: keyof CarFormValues;
  label: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                {...field}
                type="number"
                min={0}
                step={0.01}
                className="pr-14 h-8 text-sm"
                value={(field.value as number) || ''}
                onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))}
              />
            </FormControl>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
              RON
            </span>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
