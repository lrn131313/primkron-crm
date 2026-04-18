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
import type { TabValue } from '@/hooks/useCarForm';
import type { Car } from '@/hooks/useCars';

interface CarFormShellProps {
  children: ReactNode;
  car: Car | null;
  activeTab: TabValue;
  isSubmitting: boolean;
  isUploading: boolean;
  // Navigation
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
  // Close confirmation
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}

export const CarFormShell = ({
  children,
  car,
  activeTab,
  isSubmitting,
  isUploading,
  onClose,
  onContinue,
  onBack,
  onSubmit,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
}: CarFormShellProps) => {
  return (
    <div className="flex flex-col gap-5">
      {/* ── PAGE HEADER (breadcrumbs) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm min-h-8">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Mașini"
          >
            <ArrowLeft className="h-4 w-4" />
            Mașini
          </button>
          <span className="text-muted-foreground/50">/</span>
          {car ? (
            <>
              <span className="text-muted-foreground truncate max-w-[200px] sm:max-w-none">
                {car.make} {car.model} ({car.year})
              </span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Adaugă Mașină Nouă</span>
          )}
        </div>
      </div>

      {/* ── FORM STEP ── */}
      <div className="pb-6">
        <div className="max-w-3xl mx-auto">
          <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
            {children}

            {/* Action buttons */}
            <div className="flex justify-between">
              <div>
                {activeTab !== 'general' && (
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
                {car && activeTab !== 'imagini' && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={onSubmit}
                    disabled={isSubmitting || isUploading}
                  >
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                  </Button>
                )}
                {activeTab === 'imagini' ? (
                  <Button
                    key="submit-btn"
                    type="button"
                    size="sm"
                    onClick={onSubmit}
                    disabled={isSubmitting || isUploading}
                  >
                    {isUploading
                      ? 'Se încarcă imaginile...'
                      : isSubmitting
                        ? 'Se salvează...'
                        : car
                          ? 'Salvează'
                          : 'Adaugă Mașină'}
                  </Button>
                ) : (
                  <Button
                    key="continue-btn"
                    type="button"
                    size="sm"
                    variant={car ? 'outline' : 'default'}
                    onClick={onContinue}
                  >
                    Continuă
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* ── CLOSE CONFIRMATION DIALOG ── */}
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
};
