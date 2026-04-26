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
import { DEAL_FORM_TABS, type TabValue } from '@/hooks/useDealForm';
import type { PipelineDeal } from '@/hooks/usePipeline';

interface DealFormShellProps {
  children: ReactNode;
  deal: PipelineDeal | null;
  activeTab: TabValue;
  isSubmitting: boolean;
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}

export const DealFormShell = ({
  children,
  deal,
  activeTab,
  isSubmitting,
  onClose,
  onContinue,
  onBack,
  onSubmit,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
}: DealFormShellProps) => {
  const isLastTab = activeTab === DEAL_FORM_TABS[DEAL_FORM_TABS.length - 1];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-8 flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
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
            <span className="font-semibold text-foreground">Adaugă Lead Nou</span>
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
                {deal && !isLastTab && (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Salvează'}
                  </Button>
                )}
                {isLastTab ? (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : deal ? (
                      <Save className="mr-2 h-4 w-4" />
                    ) : null}
                    {isSubmitting ? 'Se salvează...' : deal ? 'Salvează' : 'Adaugă Lead'}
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
};
