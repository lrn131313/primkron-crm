import { ArrowLeft, Car, Check, ChevronsUpDown, Save, X } from 'lucide-react';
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
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  useServiceFormInstance,
  useServiceFormUi,
} from '@/features/service-form/context/ServiceFormContext';
import { SERVICE_FORM_TABS } from '@/hooks/useServiceForm';
import { cn } from '@/lib/utils';

interface ServiceFormShellProps {
  children: ReactNode;
  mode?: 'page' | 'dialog';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Outer layout for the service form page: breadcrumbs, car pill,
 * car-select pre-step, and the form/action container. All state is
 * read from <ServiceFormProvider>.
 */
export function ServiceFormShell({
  children,
  mode = 'page',
  open = true,
  onOpenChange,
}: ServiceFormShellProps) {
  const { form, order, cars, isSubmitting, canSubmit, onFormSubmit, isCarLocked } =
    useServiceFormInstance();
  const {
    preStep,
    onCarSelectContinue,
    onRequestCarChange,
    activeTab,
    handleContinue: onContinue,
    handleBack: onBack,
    handleCloseAttempt: onClose,
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose: onConfirmClose,
    carSearchOpen,
    setCarSearchOpen,
  } = useServiceFormUi();

  const isEditMode = !!order;
  const isFirstTab = activeTab === SERVICE_FORM_TABS[0];
  const isLastTab = activeTab === SERVICE_FORM_TABS[SERVICE_FORM_TABS.length - 1];

  const carId = form.watch('car_id');
  const selectedCar = cars.find((c) => c.id === carId);
  const carLabel = selectedCar
    ? `${selectedCar.make} ${selectedCar.model}${selectedCar.year ? ` (${selectedCar.year})` : ''}`
    : null;

  const formBody = (
    <form onSubmit={onFormSubmit} className="flex flex-col gap-5">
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
          <Button type="button" variant="outline" size="sm" onClick={onClose} aria-label="Anulează">
            <X className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Anulează</span>
          </Button>
          {isEditMode && !isLastTab && (
            <Button type="submit" variant="default" size="sm" disabled={isSubmitting || !canSubmit}>
              <Save className="h-4 w-4 mr-2" />
              {isSubmitting ? 'Se salvează...' : 'Actualizează'}
            </Button>
          )}
          {isLastTab ? (
            <Button key="submit-btn" type="submit" size="sm" disabled={isSubmitting || !canSubmit}>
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
  );

  // Car-select pre-step (ADD mode, no fixedCarId)
  const carSelectStep = (
    <div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
      <div className="w-full max-w-lg space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-xl font-semibold text-foreground">Pentru ce mașină?</h2>
          <p className="text-sm text-muted-foreground">
            Selectează mașina pentru care creezi comanda de service.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <Popover open={carSearchOpen} onOpenChange={setCarSearchOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                aria-expanded={carSearchOpen}
                className="w-full justify-between font-normal h-8 text-sm"
              >
                {carLabel || 'Selectează mașina'}
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
              <Command>
                <CommandInput placeholder="Caută mașina..." />
                <CommandList>
                  <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                  <CommandGroup>
                    {cars.map((car) => {
                      const label = `${car.make} ${car.model}${car.year ? ` (${car.year})` : ''}`;
                      return (
                        <CommandItem
                          key={car.id}
                          value={`${label} ${car.id}`}
                          onSelect={() => {
                            form.setValue('car_id', car.id, { shouldDirty: true });
                            setCarSearchOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4',
                              carId === car.id ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          {label}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          <Button
            type="button"
            className="w-full h-9 text-sm"
            disabled={!carId}
            onClick={onCarSelectContinue}
          >
            Continuă
          </Button>
        </div>
      </div>
    </div>
  );

  const pageContent = (
    <div className="flex flex-col gap-5">
      {/* ── PAGE HEADER (breadcrumbs + car pill) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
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
        {/* Car pill — visible in form step once a car is picked */}
        {preStep === 'form' && carLabel && (
          <div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-8 text-sm">
            <Car className="h-3 w-3 text-muted-foreground shrink-0" />
            <span className="text-muted-foreground font-medium truncate max-w-[260px]">
              {carLabel}
            </span>
            {!isEditMode && !isCarLocked && (
              <>
                <span className="w-px h-4 bg-border mx-0.5" />
                <button
                  type="button"
                  onClick={onRequestCarChange}
                  className="text-primary hover:text-primary/80 transition-colors font-medium"
                >
                  Schimbă mașina
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {preStep === 'select' ? (
        carSelectStep
      ) : (
        <div className="pb-6">
          <div className="max-w-3xl mx-auto">{formBody}</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {mode === 'page' ? (
        pageContent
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
            {preStep === 'select' ? carSelectStep : formBody}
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
