import { type ReactNode } from 'react';
import { ArrowLeft, Save, X } from 'lucide-react';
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
import type { SaleWithRelations } from '@/hooks/useSales';
import type { SaleFormTab } from '@/hooks/useSaleForm';

interface SaleFormShellProps {
  children: ReactNode;
  sale: SaleWithRelations | null;
  activeTab: SaleFormTab;
  isSubmitting: boolean;
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}

function getSaleLabel(sale: SaleWithRelations | null) {
  if (!sale) return 'Adaugă Vânzare Nouă';
  if (sale.customer?.customer_type === 'business') {
    return sale.customer.company_name || 'Editează vânzare';
  }
  const fullName = `${sale.customer?.first_name || ''} ${sale.customer?.last_name || ''}`.trim();
  return fullName || 'Editează vânzare';
}

export function SaleFormShell({
  children,
  sale,
  activeTab,
  isSubmitting,
  onClose,
  onContinue,
  onBack,
  onSubmit,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
}: SaleFormShellProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm min-h-9">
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

      <div className="pt-6 pb-6">
        <div className="max-w-3xl mx-auto">
          <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
            {children}

            <div className="flex justify-between pt-4 border-t">
              <div>
                {activeTab !== 'basic' && (
                  <Button type="button" variant="outline" size="sm" onClick={onBack}>
                    Înapoi
                  </Button>
                )}
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="outline" size="sm" onClick={onClose}>
                  <X className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Anulează</span>
                </Button>
                {sale && activeTab !== 'notes' && (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                  </Button>
                )}
                {activeTab === 'notes' ? (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : sale ? 'Actualizează' : 'Creează vânzarea'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={onContinue}>
                    Continuă
                  </Button>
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
              onClick={onConfirmClose}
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
