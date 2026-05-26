import { Save } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { DuplicateCustomerDialog } from '@/components/customers/DuplicateCustomerDialog';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { CustomerFormErrorBoundary } from '@/features/customer-form/components/CustomerFormErrorBoundary';
import {
  type CustomerFormContextValue,
  CustomerFormProvider,
} from '@/features/customer-form/context/CustomerFormContext';
import { NavigateToCustomerProvider } from '@/features/customer-form/context/NavigateToCustomerContext';
import { useCustomerForm } from '@/hooks/useCustomerForm';
import type { Customer, CustomerInsert } from '@/hooks/useCustomers';
import { useDuplicateFieldCheck } from '@/hooks/useDuplicateFieldCheck';

export { getSavedCustomerType } from '@/features/customer-form/schema';

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  onSubmit: (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => Promise<void>;
  isSubmitting: boolean;
}

export const CustomerFormDialog = ({
  open,
  onOpenChange,
  customer,
  onSubmit,
  isSubmitting,
}: CustomerFormDialogProps) => {
  const onNavigateToDuplicate = useCallback(
    (id: string) => window.open(`/clienti/${id}`, '_blank', 'noopener,noreferrer'),
    []
  );

  const handleDialogClose = useCallback(() => onOpenChange(false), [onOpenChange]);

  const hook = useCustomerForm({
    customer,
    onSubmit,
    onClose: handleDialogClose,
    onNavigateToDuplicate,
  });

  const dupCheck = useDuplicateFieldCheck({
    customerType: useWatch({ control: hook.form.control, name: 'customer_type' }),
    excludeId: customer?.id,
  });

  // Dialog host — no type pre-step, no CUI lookup flow. Stub the
  // page-only fields so CustomerFormContent can read from context.
  const contextValue = useMemo<CustomerFormContextValue>(
    () => ({
      ...hook,
      isSubmitting,
      typeStep: 'form',
      preStepChoice: null,
      onTypeSelect: () => {},
      onRequestTypeChange: () => {},
      showTypeChangeConfirm: false,
      setShowTypeChangeConfirm: () => {},
      onConfirmTypeChange: () => {},
      onCuiLookup: () => {},
      onCuiManual: () => {},
      onDuplicateFieldBlur: dupCheck.checkField,
      duplicateFieldWarnings: dupCheck.warnings,
      duplicateFieldChecking: dupCheck.checking,
    }),
    [hook, isSubmitting, dupCheck.checkField, dupCheck.warnings, dupCheck.checking]
  );

  if (!open) return null;

  return (
    <NavigateToCustomerProvider value={onNavigateToDuplicate}>
      <CustomerFormProvider value={contextValue}>
        <CustomerFormErrorBoundary>
          <Dialog open={open} onOpenChange={(o) => hook.handleOpenChange(o)}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{customer ? 'Editează Client' : 'Adaugă Client Nou'}</DialogTitle>
              </DialogHeader>
              <Form {...hook.form}>
                <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
                  <CustomerFormContent />

                  {/* Action buttons */}
                  <div className="flex justify-between pt-4 border-t">
                    <div>
                      {hook.activeTab !== 'contact' && (
                        <Button type="button" variant="outline" size="sm" onClick={hook.handleBack}>
                          Înapoi
                        </Button>
                      )}
                    </div>
                    <div className="flex gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => hook.handleOpenChange(false)}
                      >
                        Anulează
                      </Button>
                      {customer && hook.activeTab !== 'marketing' && (
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          onClick={() => hook.form.handleSubmit(hook.handleFormSubmit)()}
                          disabled={isSubmitting}
                        >
                          <Save className="h-4 w-4 mr-2" />
                          {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                        </Button>
                      )}
                      {hook.activeTab === 'marketing' ? (
                        <Button
                          key="submit-btn"
                          type="button"
                          size="sm"
                          onClick={() => hook.form.handleSubmit(hook.handleFormSubmit)()}
                          disabled={isSubmitting}
                        >
                          {isSubmitting
                            ? 'Se salvează...'
                            : customer
                              ? 'Salvează'
                              : 'Adaugă Client'}
                        </Button>
                      ) : (
                        <Button
                          key="continue-btn"
                          type="button"
                          size="sm"
                          onClick={hook.handleContinue}
                        >
                          Continuă
                        </Button>
                      )}
                    </div>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>

          {/* Close confirmation */}
          <AlertDialog open={hook.showCloseConfirm} onOpenChange={hook.setShowCloseConfirm}>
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
                  onClick={hook.confirmClose}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Închide fără salvare
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Duplicate confirmation */}
          <DuplicateCustomerDialog
            open={hook.showDuplicateConfirm}
            onOpenChange={(o) => {
              if (!o && hook.duplicateResolveRef.current) {
                hook.duplicateResolveRef.current('cancel');
                hook.duplicateResolveRef.current = null;
              }
              hook.setShowDuplicateConfirm(o);
            }}
            matches={hook.duplicateMatches}
            onCancel={() => {
              hook.duplicateResolveRef.current?.('cancel');
              hook.duplicateResolveRef.current = null;
            }}
            onContinue={() => {
              hook.duplicateResolveRef.current?.('continue');
              hook.duplicateResolveRef.current = null;
            }}
            onSelectExisting={(customerId) => {
              hook.duplicateResolveRef.current?.(customerId);
              hook.duplicateResolveRef.current = null;
            }}
          />
        </CustomerFormErrorBoundary>
      </CustomerFormProvider>
    </NavigateToCustomerProvider>
  );
};
