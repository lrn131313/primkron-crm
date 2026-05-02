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
import { useSaleFormInstance, useSaleFormUi } from '@/features/sale-form/context/SaleFormContext';
import type { SaleWithRelations } from '@/hooks/useSales';

interface SaleFormShellProps {
  children: ReactNode;
}

function getSaleLabel(sale: SaleWithRelations | null) {
  if (!sale) return 'Adaugă Vânzare Nouă';
  if (sale.customer?.customer_type === 'business') {
    return sale.customer.company_name || 'Editează vânzare';
  }
  const fullName = `${sale.customer?.first_name || ''} ${sale.customer?.last_name || ''}`.trim();
  return fullName || 'Editează vânzare';
}

export function SaleFormShell({ children }: SaleFormShellProps) {
  const { sale, isSubmitting, handleSubmit } = useSaleFormInstance();
  const {
    activeTab,
    handleBack,
    handleContinue,
    handleOpenChange,
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose,
  } = useSaleFormUi();

  const onClose = () => handleOpenChange(false);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Vânzări"
          >
            <ArrowLeft className="h-4 w-4" />
            Vânzări
          </button>
          <span className="text-muted-foreground/50">/</span>
          {sale ? (
            <>
              <span className="text-muted-foreground truncate max-w-[220px] sm:max-w-none">
                {getSaleLabel(sale)}
              </span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Adaugă Vânzare Nouă</span>
          )}
        </div>
      </div>

      <div className="pb-6">
        <div className="max-w-3xl mx-auto">
          <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
            {children}

            <div className="flex justify-between">
              <div>
                {activeTab !== 'general' && (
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
                {activeTab === 'livrare' ? (
                  // Last tab: only Salvează (primary, no icon, no Continuă).
                  <Button type="button" size="sm" onClick={handleSubmit} disabled={isSubmitting}>
                    {isSubmitting ? 'Se salvează...' : 'Salvează'}
                  </Button>
                ) : (
                  // Non-last tab: Salvează intermediar (primary + Save icon, edit mode only)
                  // + Continuă. Match Customer canonical (CustomerFormShell.tsx:318-329).
                  <>
                    {sale && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSubmit}
                        disabled={isSubmitting}
                      >
                        <Save className="h-4 w-4 mr-2" />
                        {isSubmitting ? 'Se salvează...' : 'Salvează'}
                      </Button>
                    )}
                    <Button type="button" size="sm" onClick={handleContinue}>
                      Continuă
                    </Button>
                  </>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>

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
