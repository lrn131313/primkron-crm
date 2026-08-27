import {
  AlertCircle,
  Ban,
  Car,
  CheckCircle2,
  Loader2,
  ShoppingBag,
  Target,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  type CancelSignedContractInput,
  useCancelSignedContract,
  useSignedContractRevertImpact,
} from '@/hooks/useContractMutations';
import { cn } from '@/lib/utils';

/**
 * D-U6 Slice 4e — Cancel a signed contract with full impact preview +
 * granular opt-in cascade.
 *
 * Replaces the silent auto-cascade in `useUpdateContract` for the
 * `signed → cancelled` / `signed → reziliat` transitions. Mirrors the
 * project-wide "delete impact preview" convention (`feedback_delete_-
 * impact_preview_convention.md`) — same UX shape, applied to a state
 * transition.
 *
 * Each side-effect is opt-in. The agent picks what to revert:
 *   * Mașina (sold → available)
 *   * Lead (castigat → negociere) — gated by sale_action below
 *   * Vânzarea auto-creată — `pierdut` (with reason) / `delete` (only
 *     if no payments + no etransport) / `keep` (pipeline stays castigat)
 *   * Clientul (client → activ) — server enforces "only if no other
 *     signed contracts"
 *
 * The motivation textarea is mandatory and feeds both the contract's
 * notes column and (when applicable) the sale's `lost_reason`.
 */

interface CancelContractDialogProps {
  contractId: string | null;
  defaultKind: 'cancelled' | 'reziliat';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function CancelContractDialog({
  contractId,
  defaultKind,
  open,
  onOpenChange,
  onSuccess,
}: CancelContractDialogProps) {
  const {
    data: impact,
    isLoading,
    error,
  } = useSignedContractRevertImpact(open ? contractId : null);
  const cancelMutation = useCancelSignedContract();

  // ── Form state ───────────────────────────────────────────────────────
  const [kind, setKind] = useState<'cancelled' | 'reziliat'>(defaultKind);
  const [reason, setReason] = useState('');
  const [revertCar, setRevertCar] = useState(true);
  const [revertPipeline, setRevertPipeline] = useState(true);
  const [saleAction, setSaleAction] = useState<'pierdut' | 'delete' | 'keep'>('pierdut');
  const [revertCustomer, setRevertCustomer] = useState(true);

  // Reset form whenever the dialog opens (incl. reusing across cancellations)
  /* Doar `open` și `defaultKind`: funcțiile de scriere a stării nu se schimbă
     niciodată, iar React nu cere să fie trecute. */
  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setReason('');
    setRevertCar(true);
    setRevertPipeline(true);
    setSaleAction('pierdut');
    setRevertCustomer(true);
  }, [open, defaultKind]);

  // Default sale action when impact loads — first available option
  useEffect(() => {
    if (!impact?.auto_sale) return;
    const opts = impact.auto_sale.options;
    if (!opts.includes(saleAction)) {
      setSaleAction(opts[0] ?? 'pierdut');
    }
    /* Se ascultă id-ul vânzării, nu tot obiectul: `impact` vine din rețea și e
       alt obiect la fiecare răspuns, deși conținutul e același. */
  }, [impact?.auto_sale?.id, impact?.auto_sale, saleAction]);

  const busy = cancelMutation.isPending || isLoading;
  const reasonOk = reason.trim().length > 0;

  const titleLabel = kind === 'cancelled' ? 'Anulează contractul' : 'Reziliază contractul';
  const verbLabel = kind === 'cancelled' ? 'Anulează' : 'Reziliază';

  const handleSubmit = async () => {
    if (!contractId || !reasonOk) return;
    const choices: CancelSignedContractInput['choices'] = {
      revert_car: revertCar && !!impact?.car,
      revert_pipeline: revertPipeline && !!impact?.pipeline_deal,
      sale_action: impact?.auto_sale ? saleAction : null,
      revert_customer: revertCustomer && !!impact?.customer,
    };
    try {
      await cancelMutation.mutateAsync({
        id: contractId,
        target_status: kind,
        reason: reason.trim(),
        choices,
      });
      onOpenChange(false);
      onSuccess?.();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{titleLabel}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm">
              <p>
                Această acțiune marchează contractul ca{' '}
                <strong>{kind === 'cancelled' ? 'anulat' : 'reziliat'}</strong> și permite
                revertirea efectelor asociate. Alege individual ce se întâmplă cu fiecare element de
                mai jos.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        {/* `px-1` (was `pr-1`) so the focus ring on the textarea has breathing
            room on the LEFT too — without it `overflow-y-auto` clips the ring
            against the scroll container edge. */}
        <div className="flex flex-col gap-4 max-h-[60vh] overflow-y-auto px-1">
          {/* Kind picker */}
          <div className="flex flex-col gap-1">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">Tip</Label>
            <RadioGroup
              value={kind}
              onValueChange={(v) => setKind(v as 'cancelled' | 'reziliat')}
              className="flex gap-4"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="cancelled" id="cancel-kind-cancelled" />
                <Label htmlFor="cancel-kind-cancelled" className="cursor-pointer font-normal">
                  Anulare
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="reziliat" id="cancel-kind-reziliat" />
                <Label htmlFor="cancel-kind-reziliat" className="cursor-pointer font-normal">
                  Reziliere
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Reason */}
          <div className="flex flex-col gap-1">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Motiv <span className="text-destructive">*</span>
            </Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                kind === 'cancelled'
                  ? 'Ex: Clientul a renunțat la achiziție'
                  : 'Ex: Nerespectarea clauzelor contractuale'
              }
              rows={2}
              className="text-sm"
            />
          </div>

          {/* Impact preview */}
          <div className="flex flex-col gap-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Ce se va întâmpla
            </Label>

            {isLoading && <ImpactSkeleton />}

            {error && (
              <p className="text-sm text-destructive">
                Nu s-a putut încărca impactul: {error.message}
              </p>
            )}

            {impact && (
              <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3">
                {/* Car */}
                {impact.car && (
                  <ImpactItem
                    icon={Car}
                    title={impact.car.label}
                    fromTo={`${translateCarStatus(impact.car.current_status)} → ${translateCarStatus(impact.car.proposed_status)}`}
                    checked={revertCar}
                    onCheckedChange={setRevertCar}
                    label="Returnează mașina la disponibil"
                  />
                )}

                {/* Pipeline */}
                {impact.pipeline_deal && (
                  <ImpactItem
                    icon={Target}
                    title="Lead din pipeline"
                    fromTo={`${translatePipelineStage(impact.pipeline_deal.current_stage)} → ${translatePipelineStage(impact.pipeline_deal.proposed_stage)}`}
                    checked={revertPipeline}
                    onCheckedChange={setRevertPipeline}
                    label="Mută lead-ul înapoi în negociere"
                  />
                )}

                {/* Auto-sale */}
                {impact.auto_sale && (
                  <div className="rounded-sm border border-border/60 bg-card p-2.5 flex flex-col gap-2">
                    <div className="flex items-start gap-2">
                      <ShoppingBag className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium">Vânzarea asociată</div>
                        <div className="text-xs text-muted-foreground">
                          status curent:{' '}
                          <code className="font-mono">{impact.auto_sale.current_status}</code>
                          {(impact.auto_sale.has_payments || impact.auto_sale.has_etransport) && (
                            <span className="ml-1">
                              · are{' '}
                              {[
                                impact.auto_sale.has_payments && 'plăți',
                                impact.auto_sale.has_etransport && 'e-transport',
                              ]
                                .filter(Boolean)
                                .join(' + ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <RadioGroup
                      value={saleAction}
                      onValueChange={(v) => setSaleAction(v as 'pierdut' | 'delete' | 'keep')}
                      className="flex flex-col gap-1.5 pl-6"
                    >
                      {impact.auto_sale.options.includes('pierdut') && (
                        <SaleActionOption
                          value="pierdut"
                          icon={XCircle}
                          tone="destructive"
                          title="Marchează ca pierdut"
                          description="Statusul vânzării devine pierdut; motivul de mai sus se folosește ca lost_reason"
                          checked={saleAction === 'pierdut'}
                        />
                      )}
                      {impact.auto_sale.options.includes('delete') && (
                        <SaleActionOption
                          value="delete"
                          icon={Trash2}
                          tone="destructive"
                          title="Șterge vânzarea"
                          description="Soft-delete; doar dacă nu are plăți sau e-transport"
                          checked={saleAction === 'delete'}
                        />
                      )}
                      {impact.auto_sale.options.includes('keep') && (
                        <SaleActionOption
                          value="keep"
                          icon={CheckCircle2}
                          tone="amber"
                          title="Păstrează vânzarea"
                          description="Lead-ul rămâne pe câștigat — tratează vânzarea manual"
                          checked={saleAction === 'keep'}
                        />
                      )}
                    </RadioGroup>
                    {saleAction === 'keep' && impact.pipeline_deal && (
                      <div className="flex items-start gap-2 px-2.5 py-2 rounded-sm border border-amber-200 bg-amber-50 text-amber-900 text-xs">
                        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>
                          Pentru că păstrezi vânzarea, lead-ul NU se va muta din câștigat.
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Customer */}
                {impact.customer && (
                  <ImpactItem
                    icon={User}
                    title={impact.customer.label}
                    fromTo={
                      impact.customer.blocked_by_other_signed
                        ? `${impact.customer.current_lead_status} (rămâne — are alte contracte semnate)`
                        : `${impact.customer.current_lead_status} → ${impact.customer.proposed_lead_status}`
                    }
                    checked={revertCustomer && !impact.customer.blocked_by_other_signed}
                    onCheckedChange={setRevertCustomer}
                    label="Returnează clientul la activ"
                    disabled={impact.customer.blocked_by_other_signed}
                  />
                )}

                {!impact.car && !impact.pipeline_deal && !impact.auto_sale && !impact.customer && (
                  <p className="text-xs text-muted-foreground py-2">
                    Niciun efect colateral — contractul va fi doar marcat ca{' '}
                    {kind === 'cancelled' ? 'anulat' : 'reziliat'}.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Înapoi</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={handleSubmit}
            disabled={busy || !reasonOk || !!error || !impact}
          >
            {cancelMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Ban className="h-4 w-4 mr-2" />
            )}
            {verbLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ─── Internal primitives ──────────────────────────────────────────────────

// Translate raw DB status strings to user-facing Romanian labels.
// The impact preview returns these as bare DB tokens (`available`,
// `sold_pending`, etc.) — we don't surface those to the user.
const CAR_STATUS_RO: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold_pending: 'Vânzare în curs',
  sold: 'Vândut',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
};
function translateCarStatus(v: string): string {
  return CAR_STATUS_RO[v] ?? v;
}

const PIPELINE_STAGE_RO: Record<string, string> = {
  prospect: 'Prospect',
  contactat: 'Contactat',
  interesat: 'Interesat',
  oferta_trimisa: 'Ofertă trimisă',
  negociere: 'Negociere',
  castigat: 'Câștigat',
  pierdut: 'Pierdut',
};
function translatePipelineStage(v: string): string {
  return PIPELINE_STAGE_RO[v] ?? v;
}

function ImpactSkeleton() {
  return (
    <div className="rounded-md border border-border bg-muted/30 p-3 flex flex-col gap-3">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

interface ImpactItemProps {
  icon: typeof Car;
  title: string;
  fromTo: string;
  label: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
}

function ImpactItem({
  icon: Icon,
  title,
  fromTo,
  label,
  checked,
  onCheckedChange,
  disabled,
}: ImpactItemProps) {
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-sm border border-border/60 bg-card p-2.5 cursor-pointer hover:bg-muted/30 transition-colors',
        disabled && 'opacity-60 cursor-not-allowed hover:bg-card'
      )}
    >
      <Checkbox
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        disabled={disabled}
        className="mt-0.5"
      />
      <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium leading-tight">{title}</div>
        <div className="text-xs text-muted-foreground">{fromTo}</div>
        <div className="text-xs text-muted-foreground/80 mt-0.5">{label}</div>
      </div>
    </label>
  );
}

interface SaleActionOptionProps {
  value: string;
  icon: typeof XCircle;
  tone: 'destructive' | 'amber';
  title: string;
  description: string;
  checked: boolean;
}

function SaleActionOption({
  value,
  icon: Icon,
  tone,
  title,
  description,
  checked,
}: SaleActionOptionProps) {
  const toneClass = tone === 'destructive' ? 'text-destructive' : 'text-amber-700';
  return (
    <label
      className={cn(
        'flex items-start gap-2 cursor-pointer rounded-sm px-1.5 py-1 hover:bg-muted/40 transition-colors',
        checked && 'bg-muted/40'
      )}
    >
      <RadioGroupItem value={value} className="mt-0.5" />
      <Icon className={cn('h-3.5 w-3.5 mt-0.5 shrink-0', toneClass)} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium leading-tight">{title}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
    </label>
  );
}
