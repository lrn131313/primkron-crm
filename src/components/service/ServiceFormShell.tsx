import { ArrowLeft, Save, X } from 'lucide-react';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SERVICE_FORM_TABS, type ServiceFormTabValue } from '@/hooks/useServiceForm';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

interface ServiceFormShellProps {
  children: ReactNode;
  order: ServiceOrderWithRelations | null;
  activeTab: ServiceFormTabValue;
  isSubmitting: boolean;
  canSubmit: boolean;
  mode?: 'page' | 'dialog';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}

export function ServiceFormShell({
  children,
  order,
  activeTab,
  isSubmitting,
  canSubmit,
  mode = 'page',
  open = true,
  onOpenChange,
  onClose,
  onContinue,
  onBack,
  onSubmit,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
}: ServiceFormShellProps) {
  const isEditMode = !!order;
  const isFirstTab = activeTab === SERVICE_FORM_TABS[0];
  const isLastTab = activeTab === SERVICE_FORM_TABS[SERVICE_FORM_TABS.length - 1];

  const content = (
    <>
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        {children}

        <div className="flex justify-between">
          <div>
            {!isFirstTab && (
              <Button type="button" variant="outline" size="sm" onClick={onBack}>
                Înapoi
              </Button>
            )}
          </div>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              aria-label="Anulează"
            >
              <X className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Anulează</span>
            </Button>
            {isEditMode && !isLastTab && (
              <Button
                type="submit"
                variant="default"
                size="sm"
                disabled={isSubmitting || !canSubmit}
              >
                <Save className="h-4 w-4 mr-2" />
                {isSubmitting ? 'Se salvează...' : 'Actualizează'}
              </Button>
            )}
            {isLastTab ? (
              <Button
                key="submit-btn"
                type="submit"
                size="sm"
                disabled={isSubmitting || !canSubmit}
              >
                {isSubmitting ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Comandă'}
              </Button>
            ) : (
              <Button key="continue-btn" type="button" size="sm" onClick={onContinue}>
                Continuă
              </Button>
            )}
          </div>
        </div>
      </form>
    </>
  );

  return (
    <>
      {mode === 'page' ? (
        <div className="space-y-3">
          <div className="flex min-h-9 flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
                title="Înapoi la Service"
              >
                <ArrowLeft className="h-4 w-4" />
                Service
              </button>
              <span className="text-muted-foreground/50">/</span>
              {order ? (
                <>
                  <span className="text-muted-foreground truncate max-w-[200px] sm:max-w-none">
                    #{order.order_number}
                  </span>
                  <span className="text-muted-foreground/50">/</span>
                  <span className="font-semibold text-foreground">Editează</span>
                </>
              ) : (
                <span className="font-semibold text-foreground">Adaugă Comandă Nouă</span>
              )}
            </div>
          </div>

          <div className="pt-6 pb-6">
            <div className="max-w-3xl mx-auto">{content}</div>
          </div>
        </div>
      ) : (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            if (!next) onClose();
            else onOpenChange?.(next);
          }}
        >
          <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-base">
                {order ? 'Editează Comanda' : 'Comandă Nouă de Service'}
              </DialogTitle>
              <DialogDescription>
                {order
                  ? `Editează detaliile comenzii ${order.order_number}.`
                  : 'Completează datele comenzii de service.'}
              </DialogDescription>
            </DialogHeader>
            {content}
          </DialogContent>
        </Dialog>
      )}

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
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                setShowCloseConfirm(false);
                onConfirmClose();
              }}
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
