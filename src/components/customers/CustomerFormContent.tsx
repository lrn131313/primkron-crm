import { Fragment } from 'react';
import { type UseFormReturn } from 'react-hook-form';
import {
  Building2,
  Car,
  Check,
  ChevronsUpDown,
  CreditCard,
  Fingerprint,
  Landmark,
  Loader2,
  MapPin,
  Megaphone,
  NotebookPen,
  Phone,
  Search,
  ShieldCheck,
  Target,
  User2,
  UserCheck,
  X,
} from 'lucide-react';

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
import { DatePicker } from '@/components/ui/date-picker';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  CUSTOMER_STATUSES,
  type Customer,
  LEAD_SOURCES,
  ROMANIAN_COUNTIES,
} from '@/hooks/useCustomers';
import { type CustomerFormData, STEPS, TABS, type TabValue } from '@/hooks/useCustomerForm';
import { DuplicateFieldWarning } from '@/components/customers/DuplicateFieldWarning';
import { cn, safeFormatDate } from '@/lib/utils';
import { validateCnp } from '@/lib/validateCnp';

interface CustomerFormContentProps {
  form: UseFormReturn<CustomerFormData>;
  customer: Customer | null;
  activeTab: TabValue;
  onTabChange: (tab: string) => void;
  // Watched values (passed from hook to avoid re-watch)
  // County popover
  countyOpen: boolean;
  setCountyOpen: (open: boolean) => void;
  // CNP validation
  cnpStatus: 'idle' | 'valid' | 'invalid';
  setCnpStatus: (s: 'idle' | 'valid' | 'invalid') => void;
  cnpError: string;
  setCnpError: (e: string) => void;
  repCnpStatus: 'idle' | 'valid' | 'invalid';
  setRepCnpStatus: (s: 'idle' | 'valid' | 'invalid') => void;
  repCnpError: string;
  setRepCnpError: (e: string) => void;
  syncContactFromRepresentative: (force?: boolean) => void;
  // Duplicate field check (blur-time)
  onDuplicateFieldBlur?: (field: 'phone' | 'email' | 'cnp' | 'cui', value: string) => void;
  duplicateFieldWarnings?: Record<
    string,
    import('@/hooks/useDuplicateFieldCheck').FieldDuplicateWarning | null
  >;
  duplicateFieldChecking?: Record<string, boolean>;
  onNavigateToDuplicate?: (customerId: string) => void;
}

export const CustomerFormContent = ({
  form,
  customer,
  activeTab,
  onTabChange,
  countyOpen,
  setCountyOpen,
  cnpStatus,
  setCnpStatus,
  cnpError,
  setCnpError,
  repCnpStatus,
  setRepCnpStatus,
  repCnpError,
  setRepCnpError,
  syncContactFromRepresentative,
  onDuplicateFieldBlur,
  duplicateFieldWarnings,
  duplicateFieldChecking,
  onNavigateToDuplicate,
}: CustomerFormContentProps) => {
  // Subscribe locally to the few fields whose value drives conditional rendering
  // here. Hoisting these to the orchestrator hook used to re-render the entire
  // page tree on every keystroke; reading them at this level confines the
  // re-render to CustomerFormContent only.
  const customerType = form.watch('customer_type');
  const gdprConsent = form.watch('gdpr_consent');
  const marketingConsent = form.watch('marketing_consent');

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      {/* Step Indicator */}
      <div className="flex items-start justify-between">
        {STEPS.map((step, idx) => {
          const stepIdx = TABS.indexOf(step.value);
          const currentIdx = TABS.indexOf(activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;
          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onTabChange(step.value)}
                className="flex flex-col items-center gap-1.5 min-w-[64px]"
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
                    isCompleted && 'bg-primary text-primary-foreground',
                    isActive &&
                      'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
                    !isCompleted && !isActive && 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                <p
                  className={cn(
                    'text-xs transition-colors text-center',
                    isActive ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'
                  )}
                >
                  {step.label}
                </p>
              </button>
              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-px mt-4 mx-3 transition-colors duration-300',
                    stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      {/* ═══ Tab 1: Contact & Locație ═══ */}
      <TabsContent value="contact" className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5">
        {/* PF Section */}
        {customerType === 'individual' ? (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <User2 className="h-4 w-4 text-primary" />
              Persoană Fizică
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="first_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prenume *</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="Ion" />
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
                    <FormLabel>Nume *</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="Popescu" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        type="email"
                        placeholder="ion@email.com"
                        onBlur={(e) => {
                          field.onBlur();
                          onDuplicateFieldBlur?.('email', e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    <DuplicateFieldWarning
                      warning={duplicateFieldWarnings?.email}
                      isChecking={duplicateFieldChecking?.email}
                      onNavigate={onNavigateToDuplicate}
                    />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefon *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        placeholder="0740123456"
                        onBlur={(e) => {
                          field.onBlur();
                          onDuplicateFieldBlur?.('phone', e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    <DuplicateFieldWarning
                      warning={duplicateFieldWarnings?.phone}
                      isChecking={duplicateFieldChecking?.phone}
                      onNavigate={onNavigateToDuplicate}
                    />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="secondary_phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefon Secundar</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="0740..." />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </div>
        ) : (
          /* PJ Section */
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              Persoană Juridică
            </h3>
            <FormField
              control={form.control}
              name="company_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Denumire Firmă *</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" placeholder="Auto Service SRL" />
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
                    <FormLabel>Formă Juridică</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-9 text-sm">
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
                    <FormLabel>CUI *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        placeholder="RO12345678"
                        autoComplete="off"
                        onBlur={(e) => {
                          field.onBlur();
                          onDuplicateFieldBlur?.('cui', e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    <DuplicateFieldWarning
                      warning={duplicateFieldWarnings?.cui}
                      isChecking={duplicateFieldChecking?.cui}
                      onNavigate={onNavigateToDuplicate}
                    />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        type="email"
                        placeholder="office@firma.ro"
                        onChange={(e) => {
                          field.onChange(e);
                          syncContactFromRepresentative();
                        }}
                        onBlur={(e) => {
                          field.onBlur();
                          onDuplicateFieldBlur?.('email', e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    <DuplicateFieldWarning
                      warning={duplicateFieldWarnings?.email}
                      isChecking={duplicateFieldChecking?.email}
                      onNavigate={onNavigateToDuplicate}
                    />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefon *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        placeholder="0740123456"
                        onChange={(e) => {
                          field.onChange(e);
                          syncContactFromRepresentative();
                        }}
                        onBlur={(e) => {
                          field.onBlur();
                          onDuplicateFieldBlur?.('phone', e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    <DuplicateFieldWarning
                      warning={duplicateFieldWarnings?.phone}
                      isChecking={duplicateFieldChecking?.phone}
                      onNavigate={onNavigateToDuplicate}
                    />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="secondary_phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefon Secundar</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="0740..." />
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
                  <FormLabel>Nr. Reg. Comerțului</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" placeholder="J40/1234/2026" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="vat_payer"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border border-border/60 h-9 px-3 bg-background">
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

        {/* Lead Section */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" />
            Lead
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="lead_source"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Sursă Lead</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-9 text-sm">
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
                  <FormLabel>Status Lead</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-9 text-sm">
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

        {/* Interes Vehicul */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Car className="h-4 w-4 text-primary" />
            Interes Vehicul
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="model_interes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Model interes</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" placeholder="ex: Dacia Duster 2024" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="buget"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Buget (RON)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      className="h-9 text-sm"
                      placeholder="ex: 15000"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : undefined)
                      }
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
              name="tip_finantare"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tip finanțare</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Selectează..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="leasing">Leasing</SelectItem>
                      <SelectItem value="credit_auto">Credit Auto</SelectItem>
                      <SelectItem value="rate_dealer">Rate Dealer</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="data_estimata_cumparare"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Data estimată cumpărare</FormLabel>
                  <FormControl>
                    <Input {...field} type="date" className="h-9 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="competitor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Competitor</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" placeholder="alt dealer/ofertă" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="trade_in"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-transparent select-none">Trade-in</FormLabel>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-9 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">
                      Clientul are vehicul de dat la schimb
                    </span>
                  </label>
                </FormItem>
              )}
            />
          </div>
          {form.watch('trade_in') && (
            <FormField
              control={form.control}
              name="trade_in_descriere"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descriere trade-in</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      className="text-sm min-h-[56px] resize-none"
                      placeholder="ex: Dacia Logan 2018, 80.000 km, stare bună"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        {/* GDPR Consent */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Protecția Datelor (GDPR)
          </h3>
          <FormField
            control={form.control}
            name="gdpr_consent"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`block rounded-md border cursor-pointer transition-all p-4 ${gdprConsent ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <div className="flex items-start space-x-3">
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      className="mt-0.5"
                    />
                    <div className="space-y-1">
                      <span className="text-sm font-medium leading-tight">
                        Consimțământ prelucrare date
                      </span>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Clientul acceptă prelucrarea datelor personale (inclusiv CNP, conform Legii
                        190/2018) în scopul gestionării relației comerciale, ofertării de vehicule
                        și servicii post-vânzare. Consimțământul poate fi retras oricând.
                      </p>
                      {gdprConsent && (
                        <p className="text-xs text-green-600 dark:text-green-400 font-medium flex items-center gap-1 mt-1">
                          <Check className="h-3 w-3" />
                          {customer?.gdpr_consent_date
                            ? `Acord valabil din ${safeFormatDate(customer.gdpr_consent_date, 'dd MMMM yyyy')}`
                            : 'Consimțământ acordat — se salvează la creare'}
                        </p>
                      )}
                    </div>
                  </div>
                </label>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </TabsContent>

      {/* ═══ Tab 2: Documente ═══ */}
      <TabsContent value="documente" className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5">
        {customerType === 'individual' ? (
          <>
            {/* Card: Date de Identificare */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Fingerprint className="h-4 w-4 text-primary" />
                Date de Identificare
              </h3>
              <FormField
                control={form.control}
                name="cnp"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex justify-between">
                      <div className="flex items-center gap-1.5">
                        <FormLabel>CNP</FormLabel>
                        {cnpStatus === 'valid' && <Check className="h-3.5 w-3.5 text-green-600" />}
                        {cnpStatus === 'invalid' && <X className="h-3.5 w-3.5 text-red-500" />}
                      </div>
                      <span
                        className={`text-xs ${field.value?.length === 13 ? 'text-green-600' : 'text-muted-foreground'}`}
                      >
                        {field.value?.length || 0}/13
                      </span>
                    </div>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        placeholder="1850612123456"
                        maxLength={13}
                        onChange={(e) => {
                          field.onChange(e);
                          const val = e.target.value;
                          if (!val || val.length !== 13) {
                            setCnpStatus('idle');
                            setCnpError('');
                            if (val.length < 13) {
                              form.setValue('birth_date', '', { shouldDirty: true });
                            }
                            return;
                          }
                          // Validate immediately when 13 chars (handles paste)
                          const result = validateCnp(val);
                          if (result.valid) {
                            setCnpStatus('valid');
                            setCnpError('');
                            if (result.birthDate) {
                              const bd = result.birthDate;
                              const yyyy = bd.getFullYear();
                              const mm = String(bd.getMonth() + 1).padStart(2, '0');
                              const dd = String(bd.getDate()).padStart(2, '0');
                              form.setValue('birth_date', `${yyyy}-${mm}-${dd}`, {
                                shouldDirty: true,
                              });
                            }
                            // Also check for duplicates when CNP is valid
                            onDuplicateFieldBlur?.('cnp', val);
                          } else {
                            setCnpStatus('invalid');
                            setCnpError(result.error || 'CNP invalid');
                          }
                        }}
                        onBlur={(e) => {
                          field.onBlur();
                          if (e.target.value?.length === 13) {
                            onDuplicateFieldBlur?.('cnp', e.target.value);
                          }
                        }}
                      />
                    </FormControl>
                    {cnpStatus === 'invalid' && cnpError && (
                      <p className="text-xs text-red-500">{cnpError}</p>
                    )}
                    <DuplicateFieldWarning
                      warning={duplicateFieldWarnings?.cnp}
                      isChecking={duplicateFieldChecking?.cnp}
                      onNavigate={onNavigateToDuplicate}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="birth_date"
                render={({ field }) => (
                  <FormItem className="min-w-0 overflow-hidden">
                    <FormLabel>Data Naștere</FormLabel>
                    <FormControl>
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Selectează data"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Card: Carte de Identitate */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                Carte de Identitate
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="id_series"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Serie CI</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="CJ" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="id_number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Număr CI</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="123456" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="id_issued_by"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Emis de</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="ex: SPCLEP Brașov" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="id_issue_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data emiterii</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="id_expiry_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data expirării</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Card: Permis și Date Bancare */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Landmark className="h-4 w-4 text-primary" />
                Permis și Date Bancare
              </h3>
              <FormField
                control={form.control}
                name="driving_license_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Permis Auto</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="B-123456" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="bank"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bancă</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="BCR" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="iban"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>IBAN</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          placeholder="RO49AAAA1B31007593840000"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Card: Date Bancare Firmă */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Landmark className="h-4 w-4 text-primary" />
                Date Bancare
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="bank"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bancă</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="BCR" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="iban"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>IBAN firmă</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          placeholder="RO49AAAA1B31007593840000"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Card: Reprezentant Legal */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                Reprezentant Legal
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="representative_first_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Prenume</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          placeholder="Ion"
                          onChange={(e) => {
                            field.onChange(e);
                            syncContactFromRepresentative();
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="representative_last_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nume</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          placeholder="Popescu"
                          onChange={(e) => {
                            field.onChange(e);
                            syncContactFromRepresentative();
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="representative_position"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Funcție</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="Administrator" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="representative_cnp"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex justify-between">
                      <div className="flex items-center gap-1.5">
                        <FormLabel>CNP Reprezentant</FormLabel>
                        {repCnpStatus === 'valid' && (
                          <Check className="h-3.5 w-3.5 text-green-600" />
                        )}
                        {repCnpStatus === 'invalid' && <X className="h-3.5 w-3.5 text-red-500" />}
                      </div>
                      <span
                        className={`text-xs ${field.value?.length === 13 ? 'text-green-600' : 'text-muted-foreground'}`}
                      >
                        {field.value?.length || 0}/13
                      </span>
                    </div>
                    <FormControl>
                      <Input
                        {...field}
                        className="h-9 text-sm"
                        placeholder="1850612123456"
                        maxLength={13}
                        onChange={(e) => {
                          field.onChange(e);
                          const val = e.target.value;
                          if (!val || val.length !== 13) {
                            setRepCnpStatus('idle');
                            setRepCnpError('');
                            if (val.length < 13) {
                              form.setValue('representative_birth_date', '', { shouldDirty: true });
                            }
                            return;
                          }
                          const result = validateCnp(val);
                          if (result.valid) {
                            setRepCnpStatus('valid');
                            setRepCnpError('');
                            if (result.birthDate) {
                              const bd = result.birthDate;
                              const yyyy = bd.getFullYear();
                              const mm = String(bd.getMonth() + 1).padStart(2, '0');
                              const dd = String(bd.getDate()).padStart(2, '0');
                              form.setValue('representative_birth_date', `${yyyy}-${mm}-${dd}`, {
                                shouldDirty: true,
                              });
                            }
                          } else {
                            setRepCnpStatus('invalid');
                            setRepCnpError(result.error || 'CNP invalid');
                          }
                        }}
                      />
                    </FormControl>
                    {repCnpStatus === 'invalid' && repCnpError && (
                      <p className="text-xs text-red-500">{repCnpError}</p>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="representative_birth_date"
                render={({ field }) => (
                  <FormItem className="min-w-0 overflow-hidden">
                    <FormLabel>Data Naștere Reprezentant</FormLabel>
                    <FormControl>
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Selectează data"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="representative_id_series"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Serie CI</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          placeholder="BV"
                          maxLength={2}
                          onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="representative_id_number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nr. CI</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          placeholder="123456"
                          maxLength={6}
                          onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ''))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="representative_id_issued_by"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Emis de</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="ex: SPCLEP Brașov" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="representative_id_issue_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data emiterii</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="representative_id_expiry_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data expirării</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="representative_driving_license"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Permis Auto Reprezentant</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="B-123456" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Card: Persoană de Contact */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary" />
                Persoană de Contact
              </h3>
              <FormField
                control={form.control}
                name="contact_same_as_representative"
                render={({ field }) => (
                  <FormItem>
                    <label
                      className={`flex items-center gap-3 rounded-md border h-9 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                    >
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          if (checked) {
                            syncContactFromRepresentative(true);
                          }
                        }}
                      />
                      <span className="text-sm leading-none">Aceeași cu reprezentantul legal</span>
                    </label>
                    {field.value && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5 flex items-center gap-1">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                          <path d="M12 9v4" />
                          <path d="M12 17h.01" />
                        </svg>
                        Câmpurile de contact se sincronizează automat cu reprezentantul legal și
                        datele firmei.
                      </p>
                    )}
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="first_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Prenume</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="Alexandru" />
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
                      <FormLabel>Nume</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="Marin" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="contact_phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefon Contact</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="0740123456" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="contact_email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Contact</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="h-9 text-sm"
                          type="email"
                          placeholder="contact@firma.ro"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </>
        )}
      </TabsContent>

      {/* ═══ Tab 3: Marketing & Note ═══ */}
      <TabsContent value="marketing" className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5">
        {/* Card: Preferințe Marketing */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" />
            Preferințe Marketing
          </h3>
          <FormField
            control={form.control}
            name="marketing_consent"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`block rounded-md border p-4 cursor-pointer transition-all ${marketingConsent ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <div className="flex items-start space-x-3">
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        field.onChange(checked);
                        if (!checked) {
                          form.setValue('marketing_consent_channels', [], {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        }
                      }}
                      className="mt-0.5"
                    />
                    <div className="space-y-1">
                      <span className="text-sm font-medium leading-tight">
                        Accept comunicări de marketing
                      </span>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Clientul acceptă să primească comunicări promoționale și oferte comerciale.
                      </p>
                    </div>
                  </div>
                </label>
                <FormMessage />
              </FormItem>
            )}
          />
          {marketingConsent && (
            <FormField
              control={form.control}
              name="marketing_consent_channels"
              render={({ field }) => (
                <FormItem className="ml-7 space-y-2">
                  <p className="text-xs text-muted-foreground font-medium">Canale acceptate:</p>
                  {[
                    { value: 'email', label: 'Email' },
                    { value: 'sms', label: 'SMS' },
                    { value: 'phone', label: 'Telefon' },
                  ].map((channel) => (
                    <label
                      key={channel.value}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <Checkbox
                        checked={field.value?.includes(channel.value) || false}
                        onCheckedChange={(checked) => {
                          const current = field.value || [];
                          if (checked) {
                            field.onChange([...current, channel.value]);
                          } else {
                            field.onChange(current.filter((c) => c !== channel.value));
                          }
                        }}
                      />
                      <span className="text-sm">{channel.label}</span>
                    </label>
                  ))}
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        {/* Notes — managed via detail page NotesTab (customer_notes table) */}
      </TabsContent>
    </Tabs>
  );
};
