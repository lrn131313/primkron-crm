import { FormField, FormItem, FormMessage } from '@/components/ui/form';
import { DocumentTypeSelector } from '@/components/contracts/DocumentTypeSelector';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';
import type { ContractType } from '@/hooks/useContracts';

export function TipDocTab() {
  const { form, contract } = useDocumentFormInstance();
  const isEdit = !!contract;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold">Tip Document</h3>
      </div>
      <FormField
        control={form.control}
        name="document_type"
        render={({ field }) => (
          <FormItem>
            <DocumentTypeSelector
              selectedType={field.value as ContractType | undefined}
              onSelect={(type) => {
                if (isEdit) return;
                field.onChange(type);
              }}
            />
            <FormMessage />
            {isEdit && (
              <p className="text-xs text-muted-foreground mt-2">
                Tipul nu poate fi modificat după crearea documentului.
              </p>
            )}
          </FormItem>
        )}
      />
    </div>
  );
}
