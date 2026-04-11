import {
  Check,
  CreditCard,
  Fingerprint,
  Landmark,
  Phone,
  UserCheck,
  X,
} from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { TabsContent } from '@/components/ui/tabs';
import { DuplicateFieldWarning } from '@/components/customers/DuplicateFieldWarning';
import { useCustomerFormContext } from '@/features/customer-form/context/CustomerFormContext';
import { validateCnp } from '@/lib/validateCnp';

/**
 * "Documente" tab body. PF branch renders CNP/CI/Bank cards; PJ branch
 * renders Bank/Representative/Contact-person cards. Watches
 * `customer_type` locally so the PF/PJ toggle only re-renders this tab.
 */
export const DocumenteTab = () => {
  const {
    form,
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
  } = useCustomerFormContext();
  const customerType = form.watch('customer_type');

  return (
    <TabsContent
      value="documente"
      className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
    >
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
  );
};

export default DocumenteTab;
