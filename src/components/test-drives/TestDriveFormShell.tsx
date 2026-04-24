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
import type { TestDriveDetail } from '@/hooks/useTestDriveById';

interface TestDriveFormShellProps {
  children: ReactNode;
  testDrive: TestDriveDetail | null;
  isEditMode: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}

function getCustomerLabel(testDrive: TestDriveDetail | null) {
  if (!testDrive?.customer) return '';
  return testDrive.customer.customer_type === 'business'
    ? testDrive.customer.company_name || '—'
    : `${testDrive.customer.first_name || ''} ${testDrive.customer.last_name || ''}`.trim() || '—';
}

function getCarLabel(testDrive: TestDriveDetail | null) {
  if (!testDrive?.car) return '';
  return `${testDrive.car.make} ${testDrive.car.model}`;
}

export function TestDriveFormShell({
  children,
  testDrive,
  isEditMode,
  isSubmitting,
  onClose,
  onSubmit,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
}: TestDriveFormShellProps) {
  const entityLabel = [getCustomerLabel(testDrive), getCarLabel(testDrive)]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm min-h-8">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Test Drive-uri"
          >
            <ArrowLeft className="h-4 w-4" />
            Test Drive-uri
          </button>
          <span className="text-muted-foreground/50">/</span>
          {isEditMode ? (
            <>
              <span className="text-muted-foreground truncate max-w-[220px] sm:max-w-none">
                {entityLabel || 'Test Drive'}
              </span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Programează Test Drive</span>
          )}
        </div>
      </div>

      <div className="pb-6">
        <div className="max-w-3xl mx-auto">
          <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
            {children}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-sm"
                onClick={onClose}
                aria-label="Anulează"
              >
                <X className="h-3.5 w-3.5 sm:mr-2" />
                <span className="hidden sm:inline">Anulează</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-sm"
                onClick={onSubmit}
                disabled={isSubmitting}
              >
                <Save className="h-3.5 w-3.5 mr-2" />
                {isSubmitting ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Test Drive'}
              </Button>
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
