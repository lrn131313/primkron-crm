import { ArrowLeft, Loader2, Save, X } from 'lucide-react';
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
import { useDealFormInstance, useDealFormUi } from '@/features/deal-form/context/DealFormContext';
import { DEAL_FORM_TABS } from '@/features/deal-form/schema';

interface DealFormShellProps {
  children: ReactNode;
}

export const DealFormShell = ({ children }: DealFormShellProps) => {
  const { deal, isSubmitting, submitForm } = useDealFormInstance();
  const {
    activeTab,
    goToNextTab,
    goToPrevTab,
    handleCloseAttempt,
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose,
  } = useDealFormUi();
  const isLastTab = activeTab === DEAL_FORM_TABS[DEAL_FORM_TABS.length - 1];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-8 flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCloseAttempt}
            className="flex items-center gap-2 rounded-md p-1 pr-2 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
            title="Înapoi la lead-uri"
          >
            <ArrowLeft className="h-4 w-4" />
            Lead-uri
          </button>
          <span className="text-muted-foreground/50">/</span>
          {deal ? (
            <>
              <span className="max-w-[240px] truncate text-muted-foreground sm:max-w-none">
                {deal.deal_name}
              </span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Adaugă lead nou</span>
          )}
        </div>
      </div>

      <div className="pb-6">
        <div className="mx-auto max-w-3xl">
          <form
            onSubmit={(event) => {
              event.preventDefault();
            }}
            className="flex flex-col gap-5"
          >
            {children}

            <div className="flex justify-between">
              <div>
                {activeTab !== DEAL_FORM_TABS[0] && (
                  <Button type="button" variant="outline" size="sm" onClick={goToPrevTab}>
                    Înapoi
                  </Button>
                )}
              </div>
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCloseAttempt}
                  aria-label="Anulează"
                >
                  <X className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Anulează</span>
                </Button>
                {deal && !isLastTab && (
                  <Button type="button" size="sm" onClick={submitForm} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Salvează'}
                  </Button>
                )}
                {isLastTab ? (
                  <Button type="button" size="sm" onClick={submitForm} disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : deal ? (
                      <Save className="mr-2 h-4 w-4" />
                    ) : null}
                    {isSubmitting ? 'Se salvează...' : deal ? 'Salvează' : 'Adaugă lead'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={goToNextTab}>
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
};
