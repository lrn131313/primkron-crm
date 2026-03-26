import { Check, X } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { TabsContent } from '@/components/ui/tabs';
import { useCnpValidation } from '@/hooks/useCnpValidation';

import type { CustomerFormData } from './customer-form-types';

interface DocumentsTabProps {
  form: UseFormReturn<CustomerFormData>;
  customerType: 'individual' | 'business';
}

export const DocumentsTab = ({ form, customerType }: DocumentsTabProps) => {
  const { cnpStatus, cnpError, handleCnpBlur, resetCnpStatus } = useCnpValidation();

  const {
    cnpStatus: repCnpStatus,
    cnpError: repCnpError,
    handleCnpBlur: handleRepCnpBlur,
    resetCnpStatus: resetRepCnpStatus,
  } = useCnpValidation();

  return (
    <TabsContent value="documents" className="space-y-4 mt-4">
      {customerType === 'individual' ? (
        <>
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
                    onBlur={(e) => {
                      field.onBlur();
                      const val = e.target.value;
                      if (!val || val.length !== 13) {
                        resetCnpStatus();
                        return;
                      }
                      handleCnpBlur(val, (birthDate) => {
                        if (!form.getValues('birth_date')) {
                          form.setValue('birth_date', birthDate, { shouldDirty: true });
                        }
                      });
                    }}
                  />
                </FormControl>
                {cnpStatus === 'invalid' && cnpError && (
                  <p className="text-xs text-red-500">{cnpError}</p>
                )}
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
          <div className="grid grid-cols-2 gap-4">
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
          <div className="grid grid-cols-3 gap-4">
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
          <div className="grid grid-cols-2 gap-4">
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
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4">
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
          <p className="text-xs font-medium text-muted-foreground pt-2 border-t">
            Reprezentant Legal
          </p>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="representative_first_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Prenume</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" placeholder="Ion" />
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
                    <Input {...field} className="h-9 text-sm" placeholder="Popescu" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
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
          </div>
          <FormField
            control={form.control}
            name="representative_cnp"
            render={({ field }) => (
              <FormItem>
                <div className="flex justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel>CNP Reprezentant</FormLabel>
                    {repCnpStatus === 'valid' && <Check className="h-3.5 w-3.5 text-green-600" />}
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
                    onBlur={(e) => {
                      field.onBlur();
                      const val = e.target.value;
                      if (!val || val.length !== 13) {
                        resetRepCnpStatus();
                        return;
                      }
                      handleRepCnpBlur(val, (birthDate) => {
                        if (!form.getValues('representative_birth_date')) {
                          form.setValue('representative_birth_date', birthDate, {
                            shouldDirty: true,
                          });
                        }
                      });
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
          <div className="grid grid-cols-2 gap-4">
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
          <div className="grid grid-cols-3 gap-4">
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
          <p className="text-xs font-medium text-muted-foreground pt-2 border-t">
            Persoană de Contact
          </p>
          <FormField
            control={form.control}
            name="contact_same_as_representative"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (checked) {
                        form.setValue('first_name', form.getValues('representative_first_name'), {
                          shouldDirty: true,
                        });
                        form.setValue('last_name', form.getValues('representative_last_name'), {
                          shouldDirty: true,
                        });
                      }
                    }}
                  />
                </FormControl>
                <FormLabel className="font-medium leading-none cursor-pointer select-none">
                  Aceeași cu reprezentantul legal
                </FormLabel>
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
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
          <div className="grid grid-cols-2 gap-4">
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
        </>
      )}
    </TabsContent>
  );
};
