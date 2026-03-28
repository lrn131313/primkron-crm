import { Save } from 'lucide-react';

import { Button } from '@/components/ui/button';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { type Customer, type CustomerInsert } from '@/hooks/useCustomers';
import { useCustomerForm } from '@/hooks/useCustomerForm';

export { getSavedCustomerType } from '@/hooks/useCustomerForm';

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
  const hook = useCustomerForm({
    customer,
    onSubmit,
    onClose: () => onOpenChange(false),
  });

  if (!open) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => hook.handleOpenChange(o)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{customer ? 'Editează Client' : 'Adaugă Client Nou'}</DialogTitle>
          </DialogHeader>
          <Form {...hook.form}>
            <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
              <CustomerFormContent
                form={hook.form}
                customer={customer}
                activeTab={hook.activeTab}
                onTabChange={hook.handleTabChange}
                customerType={hook.customerType}
                gdprConsent={hook.gdprConsent}
                marketingConsent={hook.marketingConsent}
                marketingChannels={hook.marketingChannels}
                countyOpen={hook.countyOpen}
                setCountyOpen={hook.setCountyOpen}
                cnpStatus={hook.cnpStatus}
                setCnpStatus={hook.setCnpStatus}
                cnpError={hook.cnpError}
                setCnpError={hook.setCnpError}
                repCnpStatus={hook.repCnpStatus}
                setRepCnpStatus={hook.setRepCnpStatus}
                repCnpError={hook.repCnpError}
                setRepCnpError={hook.setRepCnpError}
              />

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
                      {isSubmitting ? 'Se salvează...' : customer ? 'Salvează' : 'Adaugă Client'}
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
      <AlertDialog
        open={hook.showDuplicateConfirm}
        onOpenChange={(o) => {
          hook.setShowDuplicateConfirm(o);
          if (!o && hook.duplicateResolveRef.current) {
            hook.duplicateResolveRef.current(false);
            hook.duplicateResolveRef.current = null;
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Client duplicat</AlertDialogTitle>
            <AlertDialogDescription>{hook.duplicateMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                hook.duplicateResolveRef.current?.(false);
                hook.duplicateResolveRef.current = null;
              }}
            >
              Anulează
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                hook.setShowDuplicateConfirm(false);
                hook.duplicateResolveRef.current?.(true);
                hook.duplicateResolveRef.current = null;
              }}
            >
              Continuă oricum
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
