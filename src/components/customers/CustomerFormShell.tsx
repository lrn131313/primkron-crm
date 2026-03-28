import { type ReactNode } from 'react';
import { ArrowLeft, Building2, Check, Loader2, Save, Search, User2, X } from 'lucide-react';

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
import { type Customer } from '@/hooks/useCustomers';
import { type TabValue } from '@/hooks/useCustomerForm';
import { cn } from '@/lib/utils';

interface CustomerFormShellProps {
  children: ReactNode;
  customer: Customer | null;
  customerType: 'individual' | 'business';
  activeTab: TabValue;
  isSubmitting: boolean;
  // Navigation
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
  // Pre-step (ADD only)
  typeStep: 'select' | 'form';
  preStepChoice: 'individual' | 'business' | null;
  onTypeSelect: (type: 'individual' | 'business') => void;
  // Type change badge (ADD only)
  onRequestTypeChange?: () => void;
  showTypeChangeConfirm: boolean;
  setShowTypeChangeConfirm: (open: boolean) => void;
  onConfirmTypeChange: () => void;
  // CUI lookup (ADD PJ only)
  cuiPhase: 'cui' | 'form';
  cuiInput: string;
  setCuiInput: (val: string) => void;
  cuiCheckStatus: 'idle' | 'loading' | 'valid' | 'invalid';
  onCuiLookup: () => void;
  onCuiManual: () => void;
  // Close confirmation
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
  // Duplicate confirmation
  showDuplicateConfirm: boolean;
  setShowDuplicateConfirm: (open: boolean) => void;
  duplicateMessage: string;
  duplicateResolveRef: React.MutableRefObject<((confirmed: boolean) => void) | null>;
}

export const CustomerFormShell = ({
  children,
  customer,
  customerType,
  activeTab,
  isSubmitting,
  onClose,
  onContinue,
  onBack,
  onSubmit,
  typeStep,
  preStepChoice,
  onTypeSelect,
  onRequestTypeChange,
  showTypeChangeConfirm,
  setShowTypeChangeConfirm,
  onConfirmTypeChange,
  cuiPhase,
  cuiInput,
  setCuiInput,
  cuiCheckStatus,
  onCuiLookup,
  onCuiManual,
  showCloseConfirm,
  setShowCloseConfirm,
  onConfirmClose,
  showDuplicateConfirm,
  setShowDuplicateConfirm,
  duplicateMessage,
  duplicateResolveRef,
}: CustomerFormShellProps) => {
  const isAddMode = !customer;

  return (
    <div className="space-y-3">
      {/* ── PAGE HEADER (breadcrumbs) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Clienți"
          >
            <ArrowLeft className="h-4 w-4" />
            Clienți
          </button>
          <span className="text-muted-foreground/50">/</span>
          {customer ? (
            <>
              <span className="text-muted-foreground">
                {customer.customer_type === 'business'
                  ? customer.company_name || '—'
                  : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—'}
              </span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-semibold text-foreground">Editează</span>
            </>
          ) : (
            <span className="font-semibold text-foreground">Adaugă Client Nou</span>
          )}
        </div>
        {/* Type pill — ADD mode */}
        {typeStep === 'form' && isAddMode && (
          <div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
            {customerType === 'individual' ? (
              <User2 className="h-3 w-3 text-muted-foreground shrink-0" />
            ) : (
              <Building2 className="h-3 w-3 text-muted-foreground shrink-0" />
            )}
            <span className="text-muted-foreground font-medium">
              {customerType === 'individual' ? 'Persoană Fizică' : 'Persoană Juridică'}
            </span>
            {onRequestTypeChange && (
              <>
                <span className="w-px h-4 bg-border mx-0.5" />
                <button
                  type="button"
                  onClick={onRequestTypeChange}
                  className="text-primary hover:text-primary/80 transition-colors font-medium"
                >
                  Schimbă tipul
                </button>
              </>
            )}
          </div>
        )}
        {/* Type pill — EDIT mode (read-only) */}
        {customer && (
          <div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
            {customerType === 'individual' ? (
              <User2 className="h-3 w-3 text-muted-foreground shrink-0" />
            ) : (
              <Building2 className="h-3 w-3 text-muted-foreground shrink-0" />
            )}
            <span className="text-muted-foreground font-medium">
              {customerType === 'individual' ? 'Persoană Fizică' : 'Persoană Juridică'}
            </span>
          </div>
        )}
      </div>

      {/* ── TYPE SELECTION PRE-STEP ── */}
      {typeStep === 'select' && (
        <div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
          <div className="w-full max-w-lg space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-xl font-semibold text-foreground">Ce tip de client adaugi?</h2>
              <p className="text-sm text-muted-foreground">
                Tipul determină câmpurile și documentele necesare.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onTypeSelect('individual')}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-md border p-6 cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  preStepChoice === 'individual'
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card'
                )}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                  <User2 className="h-7 w-7 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-semibold text-foreground">Persoană Fizică</p>
                  <p className="text-sm text-muted-foreground">CNP, CI, date personale</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onTypeSelect('business')}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-md border p-6 cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  preStepChoice === 'business'
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card'
                )}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                  <Building2 className="h-7 w-7 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-semibold text-foreground">Persoană Juridică</p>
                  <p className="text-sm text-muted-foreground">CUI, J, reprezentant legal</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CUI LOOKUP PHASE ── */}
      {typeStep === 'form' && cuiPhase === 'cui' && customerType === 'business' && isAddMode && (
        <div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
          <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm space-y-5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                <Building2 className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-semibold leading-tight">Introduceți CUI-ul firmei</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  pentru autocompletare câmpuri
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Denumire', 'Reg. Comerț', 'Adresă', 'Localitate', 'Județ', 'TVA'].map((f) => (
                <span
                  key={f}
                  className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
                >
                  {f}
                </span>
              ))}
            </div>
            <div className="space-y-2">
              <div className="relative flex items-center rounded-md border border-border bg-background transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0">
                <div className="pl-3 shrink-0">
                  {cuiCheckStatus === 'loading' ? (
                    <Loader2 className="h-4 w-4 text-muted-foreground animate-spin" />
                  ) : (
                    <Search className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <input
                  id="cui_lookup"
                  type="text"
                  placeholder="RO12345678 sau 12345678"
                  value={cuiInput}
                  onChange={(e) => setCuiInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && cuiCheckStatus !== 'loading') {
                      e.preventDefault();
                      if (cuiInput.trim()) onCuiLookup();
                    }
                  }}
                  disabled={cuiCheckStatus === 'loading'}
                  className="h-9 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
                  autoFocus
                />
                {cuiInput && (
                  <button
                    type="button"
                    onClick={() => setCuiInput('')}
                    className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    tabIndex={-1}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {cuiCheckStatus === 'invalid' && (
                <p className="text-xs text-destructive animate-in fade-in duration-200">
                  CUI invalid sau firma negăsită în ANAF
                </p>
              )}
              {cuiCheckStatus === 'valid' && (
                <p className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-500 animate-in fade-in duration-200">
                  <Check className="h-3.5 w-3.5" />
                  Câmpuri completate automat
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Button
                type="button"
                className="w-full h-9 text-sm"
                disabled={cuiCheckStatus === 'loading' || !cuiInput.trim()}
                onClick={onCuiLookup}
              >
                {cuiCheckStatus === 'loading' ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Se verifică...
                  </>
                ) : (
                  <>
                    <Search className="mr-2 h-4 w-4" />
                    Caută și completează
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="link"
                onClick={onCuiManual}
                className="w-full text-xs text-muted-foreground hover:text-foreground h-auto py-1"
              >
                Completează manual →
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── FORM STEP ── */}
      {typeStep === 'form' &&
        (cuiPhase === 'form' || customerType !== 'business' || !!customer) && (
          <div className="pt-6 pb-6">
            <div className="max-w-3xl mx-auto">
              <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
                {children}

                {/* Action buttons */}
                <div className="flex justify-between pt-4 border-t">
                  <div>
                    {activeTab !== 'contact' && (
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
                    {customer && activeTab !== 'marketing' && (
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={onSubmit}
                        disabled={isSubmitting}
                      >
                        <Save className="h-4 w-4 mr-2" />
                        {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                      </Button>
                    )}
                    {activeTab === 'marketing' ? (
                      <Button
                        key="submit-btn"
                        type="button"
                        size="sm"
                        onClick={onSubmit}
                        disabled={isSubmitting}
                      >
                        {isSubmitting ? 'Se salvează...' : customer ? 'Salvează' : 'Adaugă Client'}
                      </Button>
                    ) : (
                      <Button key="continue-btn" type="button" size="sm" onClick={onContinue}>
                        Continuă
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

      {/* ── CONFIRMATION DIALOGS ── */}
      {/* Type Change */}
      <AlertDialog open={showTypeChangeConfirm} onOpenChange={setShowTypeChangeConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Schimbă tipul clientului?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse vor fi șterse. Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={onConfirmTypeChange}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Schimbă tipul
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Close */}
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

      {/* Duplicate */}
      <AlertDialog
        open={showDuplicateConfirm}
        onOpenChange={(open) => {
          setShowDuplicateConfirm(open);
          if (!open && duplicateResolveRef.current) {
            duplicateResolveRef.current(false);
            duplicateResolveRef.current = null;
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Client duplicat</AlertDialogTitle>
            <AlertDialogDescription>{duplicateMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                duplicateResolveRef.current?.(false);
                duplicateResolveRef.current = null;
              }}
            >
              Anulează
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowDuplicateConfirm(false);
                duplicateResolveRef.current?.(true);
                duplicateResolveRef.current = null;
              }}
            >
              Continuă oricum
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
