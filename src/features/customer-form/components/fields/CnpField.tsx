import { Check, X } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { type Path, useWatch } from 'react-hook-form';

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';
import type { CustomerFormData } from '@/features/customer-form/schema';
import { validateCnp } from '@/lib/validateCnp';

interface CnpFieldProps {
  /** RHF path for the CNP field — e.g. `"cnp"` or `"representative_cnp"`. */
  name: Path<CustomerFormData>;
  /** RHF path for the birth-date field stamped when CNP validates. */
  birthDateName: Path<CustomerFormData>;
  label: string;
  /**
   * Called on blur with the current input value — always, regardless
   * of validity. PF wires this to the blur-time duplicate-field check,
   * which internally clears any existing warning when the value drops
   * below its min length. PJ leaves it undefined.
   */
  onCnpBlur?: (value: string) => void;
  /** Optional sibling rendered under the input (e.g. duplicate-field warning). */
  children?: ReactNode;
}

/**
 * Self-contained CNP input. Owns its own validation status (derived
 * from the watched value via useMemo) so CNP state no longer needs to
 * live in the form context. Writes the derived birth date back into the
 * companion field when the CNP validates successfully.
 */
export const CnpField = ({ name, birthDateName, label, onCnpBlur, children }: CnpFieldProps) => {
  const { form } = useCustomerFormInstance();
  const value = useWatch({ control: form.control, name }) as string | undefined;

  const { status, error } = useMemo(() => {
    if (!value || value.length !== 13) {
      return { status: 'idle' as const, error: '' };
    }
    const result = validateCnp(value);
    return result.valid
      ? { status: 'valid' as const, error: '' }
      : { status: 'invalid' as const, error: result.error || 'CNP invalid' };
  }, [value]);

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <div className="flex justify-between">
            <div className="flex items-center gap-1.5">
              <FormLabel>{label}</FormLabel>
              {status === 'valid' && <Check className="h-3.5 w-3.5 text-green-600" />}
              {status === 'invalid' && <X className="h-3.5 w-3.5 text-red-500" />}
            </div>
            <span
              className={`text-xs ${String(field.value ?? '').length === 13 ? 'text-green-600' : 'text-muted-foreground'}`}
            >
              {String(field.value ?? '').length}/13
            </span>
          </div>
          <FormControl>
            <Input
              {...field}
              value={String(field.value ?? '')}
              className="h-8 text-sm"
              placeholder="1850612123456"
              maxLength={13}
              onChange={(e) => {
                field.onChange(e);
                const val = e.target.value;
                // Clear derived birth date upfront on any non-valid CNP,
                // including a 13-char value that fails the checksum or
                // a same-length edit that invalidates a previously valid
                // CNP. The valid branch below re-stamps it.
                const result =
                  val && val.length === 13 ? validateCnp(val) : { valid: false as const };
                if (!result.valid) {
                  form.setValue(birthDateName, '', { shouldDirty: true });
                  return;
                }
                if (result.birthDate) {
                  const bd = result.birthDate;
                  const yyyy = bd.getFullYear();
                  const mm = String(bd.getMonth() + 1).padStart(2, '0');
                  const dd = String(bd.getDate()).padStart(2, '0');
                  form.setValue(birthDateName, `${yyyy}-${mm}-${dd}`, {
                    shouldDirty: true,
                  });
                }
              }}
              onBlur={(e) => {
                field.onBlur();
                // Fire unconditionally — the duplicate-check hook
                // clears its own warning when the value is below its
                // min length, so passing an empty string is how we
                // reset a stale warning after the user clears the CNP.
                onCnpBlur?.(e.target.value ?? '');
              }}
            />
          </FormControl>
          {status === 'invalid' && error && <p className="text-xs text-red-500">{error}</p>}
          {children}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
