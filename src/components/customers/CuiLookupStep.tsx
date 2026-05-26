import { Building2, Check, Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { ROMANIAN_COUNTIES } from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { validateCuiFormat } from '@/lib/efactura/validateCui';

import type { CustomerFormData } from './customer-form-types';

interface CuiLookupStepProps {
  form: UseFormReturn<CustomerFormData>;
  onComplete: () => void;
}

export const CuiLookupStep = ({ form, onComplete }: CuiLookupStepProps) => {
  const [cuiInput, setCuiInput] = useState('');
  const [cuiCheckStatus, setCuiCheckStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid'>(
    'idle'
  );
  const cuiAbortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleCheckCui = useCallback(async (): Promise<boolean> => {
    const cuiValue = form.getValues('cui') || '';
    if (!validateCuiFormat(cuiValue)) {
      setCuiCheckStatus('invalid');
      return false;
    }

    cuiAbortRef.current?.abort();
    const controller = new AbortController();
    cuiAbortRef.current = controller;

    setCuiCheckStatus('loading');
    try {
      const { data, error } = await supabase.functions.invoke('lookup-cui', {
        body: { cui: cuiValue },
      });

      if (controller.signal.aborted) return false;

      if (error || !data?.found) {
        setCuiCheckStatus('invalid');
        return false;
      }

      setCuiCheckStatus('valid');
      if (data.company_name) {
        form.setValue('company_name', data.company_name, { shouldDirty: true });
      }
      if (data.cui) {
        form.setValue('cui', data.cui, { shouldDirty: true });
      }
      if (data.reg_commerce) {
        form.setValue('reg_commerce', data.reg_commerce, { shouldDirty: true });
      }
      if (data.vat_payer !== undefined) {
        form.setValue('vat_payer', data.vat_payer, { shouldDirty: true });
      }
      if (data.address) {
        form.setValue('street', data.address, { shouldDirty: true });
      }
      if (data.city) {
        form.setValue('city', data.city, { shouldDirty: true });
      }
      if (data.county) {
        const matched = ROMANIAN_COUNTIES.find(
          (c) => c.toLowerCase() === data.county.toLowerCase()
        );
        if (matched) {
          form.setValue('county', matched, { shouldDirty: true });
        }
      }
      if (data.postal_code) {
        form.setValue('postal_code', data.postal_code, { shouldDirty: true });
      }
      if (data.phone && data.phone.length >= 10) {
        form.setValue('phone', data.phone, { shouldDirty: true });
      }
      if (data.email) {
        form.setValue('email', data.email, { shouldDirty: true });
      }
      return true;
    } catch {
      setCuiCheckStatus('invalid');
      return false;
    }
  }, [form]);

  const handleLookup = () => {
    form.setValue('cui', cuiInput.trim());
    handleCheckCui().then((found) => {
      if (found) onComplete();
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && cuiCheckStatus !== 'loading') {
      e.preventDefault();
      if (cuiInput.trim()) {
        handleLookup();
      }
    }
  };

  return (
    <div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm space-y-5">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="mt-0.5 w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold leading-tight">Introduceți CUI-ul firmei</h3>
            <p className="text-xs text-muted-foreground mt-0.5">pentru autocompletare câmpuri</p>
          </div>
        </div>

        {/* Auto-fill preview chips */}
        <div className="flex flex-wrap gap-1.5">
          {['Denumire', 'Reg. Comerț', 'Adresă', 'Localitate', 'Județ', 'TVA'].map((field) => (
            <span
              key={field}
              className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
            >
              {field}
            </span>
          ))}
        </div>

        {/* Search input dock */}
        <div className="space-y-2">
          <div className="relative flex items-center rounded-md border border-border bg-background transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0">
            <div className="pl-3 shrink-0">
              {cuiCheckStatus === 'loading' ? (
                <Loader2 className="h-4 w-4 text-muted-foreground animate-spin" />
              ) : (
                <Search className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
            <input
              id="cui_lookup"
              type="text"
              placeholder="RO12345678 sau 12345678"
              value={cuiInput}
              onChange={(e) => setCuiInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={cuiCheckStatus === 'loading'}
              className="h-9 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
              ref={inputRef}
            />
            {cuiInput && (
              <button
                type="button"
                onClick={() => setCuiInput('')}
                className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                tabIndex={-1}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {cuiCheckStatus === 'invalid' && (
            <p className="text-xs text-destructive animate-in fade-in duration-200">
              CUI invalid sau firma negăsită în ANAF
            </p>
          )}
          {cuiCheckStatus === 'valid' && (
            <p className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-500 animate-in fade-in duration-200">
              <Check className="h-3.5 w-3.5" />
              Câmpuri completate automat
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2">
          <Button
            type="button"
            className="w-full h-9 text-sm"
            disabled={cuiCheckStatus === 'loading' || !cuiInput.trim()}
            onClick={handleLookup}
          >
            {cuiCheckStatus === 'loading' ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Se verifică...
              </>
            ) : (
              <>
                <Search className="mr-2 h-4 w-4" />
                Caută și completează
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="link"
            onClick={onComplete}
            className="w-full text-xs text-muted-foreground hover:text-foreground h-auto py-1"
          >
            Completează manual →
          </Button>
        </div>
      </div>
    </div>
  );
};
