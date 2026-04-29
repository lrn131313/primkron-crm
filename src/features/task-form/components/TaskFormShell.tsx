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

import { TASK_FORM_TABS, type TaskFormTabValue } from '@/hooks/useTaskForm';

interface TaskFormShellProps {
  children: ReactNode;
  task: { title: string } | null;
  activeTab: TaskFormTabValue;
  isEditMode: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}

export function TaskFormShell({
  children,
  task,
  activeTab,
  isEditMode,
  isSubmitting,
  onClose,
  onContinue,
  onBack,
  onSubmit,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
}: TaskFormShellProps) {
  const isLastTab = activeTab === TASK_FORM_TABS[TASK_FORM_TABS.length - 1];

  return (
    <div className="flex flex-col gap-5">
      {/* ── PAGE HEADER (breadcrumbs) — min-h-8 to match Customer's natural 32px height even without a right-side pill ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm min-h-8">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Task-uri"
          >
            <ArrowLeft className="h-4 w-4" />
            Task-uri
          </button>
          <span className="text-muted-foreground/50">/</span>
          {task ? (
            <>
              <span className="text-muted-foreground truncate max-w-[240px] sm:max-w-none">
                {task.title}
              </span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Adaugă Task Nou</span>
          )}
        </div>
      </div>

      <div className="pb-6">
        <div className="max-w-3xl mx-auto">
          {/*
            INV-58: form's onSubmit ONLY preventDefaults — every action button
            is type="button" with an explicit onClick. Calling onSubmit() from
            the form's onSubmit handler would auto-submit on Enter inside any
            input (incl. the agent-search popover), saving the task while the
            user thought they were just navigating tabs.
          */}
          <form onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-5">
            {children}

            <div className="flex justify-between">
              <div>
                {activeTab !== TASK_FORM_TABS[0] && (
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
                {/* Intermediate Save in edit mode on non-last tabs (matches
                    CustomerFormShell). Lets the user save without forcing a
                    walk through every tab on a small edit. */}
                {isEditMode && !isLastTab && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={onSubmit}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {isSubmitting ? 'Se salvează...' : 'Salvează'}
                  </Button>
                )}
                {isLastTab ? (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {isSubmitting ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Task'}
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
