import { ArrowLeft, X } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  useDocumentFormInstance,
  useDocumentFormUi,
} from '@/features/document-form/context/DocumentFormContext';
import { useDuplicateDocumentGuard } from '@/features/document-form/hooks/useDuplicateDocumentGuard';
import { getContractTypeInfo } from '@/hooks/useContracts';

interface DocumentFormShellProps {
  children: ReactNode;
}

export function DocumentFormShell({ children }: DocumentFormShellProps) {
  const { form, contract, isSubmitting, submitForm } = useDocumentFormInstance();
  const {
    activeTab,
    handleClose,
    handleContinue,
    handleBack,
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose,
  } = useDocumentFormUi();

  const onClose = handleClose;
  // `submitForm` (not form.handleSubmit) so a validation error on another step
  // jumps there instead of leaving the button looking inert.
  const onSubmit = submitForm;
  const isLastTab = activeTab === 'date';
  const documentType = form.watch('document_type');
  const typeInfo = documentType ? getContractTypeInfo(documentType) : null;

  // Same hook as PartiTab (TanStack dedupes the key): a SIGNED document of this
  // type for the same client + car stops creation. The Părți step renders the
  // full banner; here we only gate the buttons and — on the other tabs, where
  // that banner is off-screen — say why they are disabled.
  const { blocking } = useDuplicateDocumentGuard({
    documentType,
    customerId: form.watch('customer_id') || undefined,
    carId: form.watch('car_id') || undefined,
    excludeId: contract?.id,
  });
  // CREATION only. In edit mode the guard already excludes the document itself,
  // so a hit means a *different* signed document exists — and disabling Salvează
  // there would trap the dealer in a form they can no longer save (they could
  // not even fix the date). Editing an existing document was never the thing the
  // rule is about; emitting a second one is.
  const submitBlocked = Boolean(blocking) && !contract;

  return (
    <div className="flex flex-col gap-5">
      {/* Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm min-h-8">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Documente"
          >
            <ArrowLeft className="h-4 w-4" />
            Documente
          </button>
          <span className="text-muted-foreground/50">/</span>
          {contract ? (
            <>
              <span className="text-muted-foreground">{contract.contract_number}</span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Document Nou</span>
          )}
        </div>
        {typeInfo && (
          <div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-8 text-sm">
            <span className="text-muted-foreground font-medium">{typeInfo.label}</span>
          </div>
        )}
      </div>

      {/* Form */}
      <div className="pb-6">
        <div className="max-w-3xl mx-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            className="flex flex-col gap-5"
          >
            {children}

            {/* Action row */}
            {submitBlocked && activeTab !== 'parti' && (
              <p className="text-sm text-destructive">
                Există deja un document semnat de acest tip pentru acest client și această mașină —
                vezi pasul „Părți".
              </p>
            )}
            <div className="flex justify-between">
              <div>
                {activeTab !== 'tip' && (
                  <Button type="button" variant="outline" size="sm" onClick={handleBack}>
                    Înapoi
                  </Button>
                )}
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="outline" size="sm" onClick={onClose}>
                  <X className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Anulează</span>
                </Button>
                {contract && !isLastTab && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={onSubmit}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Se salvează...' : 'Salvează'}
                  </Button>
                )}
                {isLastTab ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onSubmit}
                    disabled={isSubmitting || submitBlocked}
                  >
                    {isSubmitting ? 'Se salvează...' : contract ? 'Salvează' : 'Creează Document'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={handleContinue}>
                    Continuă
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Close confirm */}
      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmClose}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
