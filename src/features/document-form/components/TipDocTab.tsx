import { DocumentTypeSelector } from '@/components/contracts/DocumentTypeSelector';
import { FormField, FormItem, FormMessage } from '@/components/ui/form';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';
import { getContractTypeInfo } from '@/hooks/useContracts';

export function TipDocTab() {
  const { form, contract } = useDocumentFormInstance();
  const isEdit = !!contract;
  // Cast acknowledges the pre-default undefined; the value itself is a
  // registry slug (string), possibly a per-dealer custom type.
  const documentType = form.watch('document_type') as string | undefined;

  // DOC Slice 3: in edit mode the document_type is immutable (TS, mutation
  // strip, DB trigger). Render a read-only summary card instead of the
  // clickable selector — leaving a clickable-looking control with a no-op
  // handler was misleading.
  if (isEdit && documentType) {
    const typeInfo = getContractTypeInfo(documentType);
    const Icon = typeInfo.icon;
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold">Tip Document</h3>
        </div>
        <div className="flex items-start gap-3 rounded-md border border-border bg-muted/30 p-4">
          <div className="rounded-md p-2 bg-primary text-primary-foreground">
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-medium text-sm leading-tight">{typeInfo.label}</h4>
            <p className="text-xs text-muted-foreground mt-1">{typeInfo.description}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          Tipul documentului nu poate fi modificat după creare. Pentru a schimba tipul, anulează
          acest document și creează unul nou.
        </p>
      </div>
    );
  }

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
              selectedType={field.value}
              onSelect={(type) => field.onChange(type)}
            />
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
