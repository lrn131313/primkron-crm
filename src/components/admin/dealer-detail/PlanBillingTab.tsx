import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CreditCard, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { type FieldDef, FieldGrid } from '@/components/customers/FieldGrid';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useAdminActivate,
  useAdminChangePlan,
  useAdminDeactivate,
  useAdminExtend,
  useAdminSchimbaCalea,
} from '@/hooks/useAdminData';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { planLabel } from '@/lib/planLabels';
import {
  CAILE_DIN_PANOU,
  type CaleDinPanou,
  MOTIV_ACORDAT,
  MOTIV_TRANSFER,
  numeleCaii,
} from '@/lib/subscription/probaDataDeNoi';
import { deriveSubscriptionDisplay } from './deriveSubscriptionDisplay';

const PLAN_OPTIONS: Array<{ code: 'basic' | 'premium' | 'enterprise'; label: string }> = [
  { code: 'basic', label: 'Silver' },
  { code: 'premium', label: 'Gold' },
  { code: 'enterprise', label: 'Platinum' },
];

const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'dd MMM yyyy', { locale: ro });
};

interface Props {
  dealership: AdminDealerDetail['dealership'];
  ownerProfile: AdminDealerDetail['owner_profile'];
  subscription: AdminDealerDetail['subscription'];
}

export function PlanBillingTab({ dealership, ownerProfile, subscription }: Props) {
  const adminChangePlan = useAdminChangePlan();
  const adminExtend = useAdminExtend();
  const adminActivate = useAdminActivate();
  const adminDeactivate = useAdminDeactivate();
  const adminSchimbaCalea = useAdminSchimbaCalea();

  const [changePlanOpen, setChangePlanOpen] = useState(false);
  const [nextPlan, setNextPlan] = useState<string>(subscription?.plan_code ?? 'basic');
  const [changeReason, setChangeReason] = useState('');

  const [extendOpen, setExtendOpen] = useState(false);
  const [extendDays, setExtendDays] = useState(30);
  const [extendReason, setExtendReason] = useState('');

  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState('');

  const [caleaOpen, setCaleaOpen] = useState(false);
  const [caleaNoua, setCaleaNoua] = useState<CaleDinPanou>(MOTIV_ACORDAT);

  const [activatePlan, setActivatePlan] = useState<string>('basic');
  /* La activare se pornește de la „probă gratuită": dacă nimeni nu spune că
     firma plătește, presupunerea cinstită e că n-a plătit. */
  const [activateCale, setActivateCale] = useState<CaleDinPanou>(MOTIV_ACORDAT);
  const [activateOpen, setActivateOpen] = useState(false);
  const [activateDuration, setActivateDuration] = useState(30);
  const [activateReason, setActivateReason] = useState('');

  const isActiveSub = !!subscription && subscription.status !== 'cancelled';
  const isCancelled = subscription?.status === 'cancelled';

  const planName = subscription?.plan_code ? planLabel(subscription.plan_code) : 'Fără abonament';

  // Grace-aware expiry display (mirrors useSubscriptionStatus 7-day grace).
  const display = deriveSubscriptionDisplay(subscription, Date.now());
  const expiryField: FieldDef = !subscription?.current_period_end
    ? { label: 'Expiră la', value: null }
    : display.isExpired
      ? {
          label: 'Expiră la',
          value: `${formatDate(subscription.current_period_end)} · Expirat`,
          valueClassName: 'text-red-600 dark:text-red-400',
        }
      : display.isInGrace
        ? {
            label: 'Expiră la',
            value: `${formatDate(subscription.current_period_end)} · Grație ${display.graceDaysRemaining} zile`,
            valueClassName: 'text-amber-600 dark:text-amber-400',
          }
        : {
            label: 'Expiră la',
            value: `${formatDate(subscription.current_period_end)} · ${display.daysRemaining} zile rămase`,
          };

  const subFields: FieldDef[] = [
    { label: 'Plan', value: subscription?.plan_code ? planName : null },
    { label: 'Status', value: subscription?.status ?? null },
    expiryField,
    {
      label: 'Trial expiră',
      value: subscription?.trial_ends_at ? formatDate(subscription.trial_ends_at) : null,
    },
    {
      /* 🟥 Rubrica asta hotărăște dacă firma primește sau nu factură. Goală
         înseamnă „nu știm", iar pe „nu știu" factura refuză să se compună —
         deci se scrie cu galben, ca să se vadă că mai e ceva de spus. */
      label: 'Cum plătește',
      value: subscription ? numeleCaii(subscription.motiv) : null,
      valueClassName: subscription?.motiv ? undefined : 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Activat la',
      value: subscription?.activated_at ? formatDate(subscription.activated_at) : null,
    },
    {
      label: 'Anulat la',
      value: subscription?.cancelled_at ? formatDate(subscription.cancelled_at) : null,
    },
    ...(subscription?.cancel_reason
      ? [{ label: 'Motiv anulare', value: subscription.cancel_reason }]
      : []),
  ];

  const idFields: FieldDef[] = [
    { label: 'ID Dealer', value: dealership.id, copyable: true },
    { label: 'Creat la', value: formatDate(dealership.created_at) },
    {
      /* 🟥 Aici scria „Ultima reînnoire", şi mintea. `current_period_start` se
         scria o singură dată, la naşterea rândului, şi nu se mai mişca — deci
         pentru un dealer la a treia lună arăta ziua în care s-a înscris, nu
         ziua în care a plătit ultima oară. Din 23 aug 2026 coloana chiar se
         împinge la fiecare plată, dar numai pentru perioadele PLĂTITE prin
         Stripe: la una acordată din panou, tot începutul acordării e. Numele
         cinstit spune ce e, nu ce ne-ar plăcea să fie. */
      label: 'Perioada curentă din',
      value: subscription?.current_period_start
        ? formatDate(subscription.current_period_start)
        : null,
    },
    { label: 'Stripe customer', value: subscription?.stripe_customer_id ?? null, copyable: true },
    {
      label: 'Stripe subscription',
      value: subscription?.stripe_subscription_id ?? null,
      copyable: true,
    },
  ];

  const handleChangePlan = async () => {
    if (!nextPlan) return;
    await adminChangePlan.mutateAsync({
      dealershipId: dealership.id,
      planCode: nextPlan,
      reason: changeReason || undefined,
      dealerName: dealership.company_name,
    });
    setChangePlanOpen(false);
    setChangeReason('');
  };

  const handleSchimbaCalea = async () => {
    await adminSchimbaCalea.mutateAsync({ dealershipId: dealership.id, calea: caleaNoua });
    setCaleaOpen(false);
  };

  const handleExtend = async () => {
    if (extendDays <= 0) return;
    await adminExtend.mutateAsync({
      dealershipId: dealership.id,
      days: extendDays,
      reason: extendReason || undefined,
      dealerName: dealership.company_name,
    });
    setExtendOpen(false);
    setExtendDays(30);
    setExtendReason('');
  };

  const handleDeactivate = async () => {
    await adminDeactivate.mutateAsync({
      dealershipId: dealership.id,
      reason: deactivateReason || undefined,
      dealerName: dealership.company_name,
    });
    setDeactivateOpen(false);
    setDeactivateReason('');
  };

  const handleActivate = async () => {
    if (!ownerProfile?.id || activateDuration <= 0) return;
    await adminActivate.mutateAsync({
      userId: ownerProfile.id,
      planCode: activatePlan,
      durationDays: activateDuration,
      calea: activateCale,
      reason: activateReason || undefined,
      dealerName: dealership.company_name,
    });
    setActivateOpen(false);
    setActivateReason('');
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
            {planName}
          </h3>
        </div>

        {subscription ? (
          <>
            <FieldGrid
              title="Abonament"
              bare
              collapsible
              defaultExpanded
              storageKey={`admin-billing-sub:${dealership.id}`}
              fields={subFields}
            />
            <FieldGrid
              title="Identificare & facturare"
              bare
              collapsible
              defaultExpanded
              storageKey={`admin-billing-id:${dealership.id}`}
              fields={idFields}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Niciun abonament activ.</p>
        )}

        {/* Actions — no icons, 3 per row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-t pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setNextPlan(subscription?.plan_code ?? 'basic');
              setChangePlanOpen(true);
            }}
            disabled={!isActiveSub}
          >
            Schimbă plan
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExtendOpen(true)}
            disabled={!isActiveSub}
          >
            Prelungește
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setCaleaNoua(subscription?.motiv === MOTIV_TRANSFER ? MOTIV_TRANSFER : MOTIV_ACORDAT);
              setCaleaOpen(true);
            }}
            /* Un abonament ținut de Stripe își știe singur calea; dacă un om
               ar putea-o muta, factura s-ar face de două ori. */
            disabled={!subscription || Boolean(subscription.stripe_subscription_id)}
          >
            Cum plătește
          </Button>
          {isActiveSub ? (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive"
              onClick={() => setDeactivateOpen(true)}
            >
              Anulează abonament
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActivatePlan(subscription?.plan_code ?? 'basic');
                setActivateOpen(true);
              }}
              disabled={!ownerProfile?.id}
            >
              {isCancelled ? 'Reactivează abonament' : 'Activează abonament'}
            </Button>
          )}
        </div>
      </div>

      {/* Change plan dialog */}
      <Dialog open={changePlanOpen} onOpenChange={setChangePlanOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schimbă planul</DialogTitle>
            <DialogDescription>
              Schimbarea se aplică imediat. Dealer-ul nu este notificat automat — îl anunți tu.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-sm">Plan nou</Label>
              <Select value={nextPlan} onValueChange={setNextPlan}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLAN_OPTIONS.map((p) => (
                    <SelectItem key={p.code} value={p.code}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Motiv (opțional)</Label>
              <Textarea
                rows={2}
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="ex: upgrade comercial, demo extins"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePlanOpen(false)}>
              Anulează
            </Button>
            <Button
              onClick={handleChangePlan}
              disabled={adminChangePlan.isPending || nextPlan === subscription?.plan_code}
            >
              {adminChangePlan.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Schimbă
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Extend dialog */}
      <Dialog open={extendOpen} onOpenChange={setExtendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Prelungește abonamentul</DialogTitle>
            <DialogDescription>
              Adaugă zile la finalul perioadei curente sau la trial (dacă e încă în trial).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-sm">Număr zile</Label>
              <Input
                type="number"
                min={1}
                max={365}
                value={extendDays}
                onChange={(e) => setExtendDays(Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Motiv (opțional)</Label>
              <Textarea
                rows={2}
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                placeholder="ex: dispute open, gestă comercială"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExtendOpen(false)}>
              Anulează
            </Button>
            <Button onClick={handleExtend} disabled={adminExtend.isPending || extendDays <= 0}>
              {adminExtend.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Prelungește {extendDays} zile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate dialog (AlertDialog for severity) */}
      <AlertDialog open={deactivateOpen} onOpenChange={setDeactivateOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anulează abonamentul?</AlertDialogTitle>
            <AlertDialogDescription>
              Dealer-ul va pierde accesul plătit. Acțiunea se înregistrează în audit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1 my-2">
            <Label className="text-sm">Motiv (recomandat)</Label>
            <Textarea
              rows={2}
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              placeholder="ex: non-payment, fraud, request from dealer"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Renunță</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={handleDeactivate}
              disabled={adminDeactivate.isPending}
            >
              {adminDeactivate.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Anulează abonament
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cum plătește — îndreptarea căii la un dealer care există deja */}
      <Dialog open={caleaOpen} onOpenChange={setCaleaOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cum plătește {dealership.company_name}</DialogTitle>
            <DialogDescription>
              Rubrica asta hotărăște dacă firma apare pe lista de facturat. O probă gratuită nu se
              facturează; o firmă care plătește prin bancă, da — factura o emiți tu, după ce banii
              au intrat.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-sm">Calea</Label>
              <Select value={caleaNoua} onValueChange={(v) => setCaleaNoua(v as CaleDinPanou)}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAILE_DIN_PANOU.map((c) => (
                    <SelectItem key={c.cod} value={c.cod}>
                      {c.nume}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {CAILE_DIN_PANOU.find((c) => c.cod === caleaNoua)?.lamurire}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Acum e scris: <b>{numeleCaii(subscription?.motiv)}</b>. Schimbarea se înregistrează în
              audit.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCaleaOpen(false)}>
              Renunță
            </Button>
            <Button onClick={handleSchimbaCalea} disabled={adminSchimbaCalea.isPending}>
              {adminSchimbaCalea.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Salvează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Activate / Reactivate dialog */}
      <Dialog open={activateOpen} onOpenChange={setActivateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isCancelled ? 'Reactivează abonamentul' : 'Activează abonamentul'}
            </DialogTitle>
            <DialogDescription>
              Creează un nou abonament pe planul selectat. Owner-ul folosit este{' '}
              {ownerProfile?.email ?? '—'}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-sm">Plan</Label>
              <Select value={activatePlan} onValueChange={setActivatePlan}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLAN_OPTIONS.map((p) => (
                    <SelectItem key={p.code} value={p.code}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Cum plătește</Label>
              <Select
                value={activateCale}
                onValueChange={(v) => setActivateCale(v as CaleDinPanou)}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAILE_DIN_PANOU.map((c) => (
                    <SelectItem key={c.cod} value={c.cod}>
                      {c.nume}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {CAILE_DIN_PANOU.find((c) => c.cod === activateCale)?.lamurire}
              </p>
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Durata (zile)</Label>
              <Input
                type="number"
                min={1}
                max={730}
                value={activateDuration}
                onChange={(e) => setActivateDuration(Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-sm">Motiv (opțional)</Label>
              <Textarea
                rows={2}
                value={activateReason}
                onChange={(e) => setActivateReason(e.target.value)}
                placeholder="ex: partener nou, demo licență anuală"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActivateOpen(false)}>
              Anulează
            </Button>
            <Button
              onClick={handleActivate}
              disabled={adminActivate.isPending || !ownerProfile?.id || activateDuration <= 0}
            >
              {adminActivate.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isCancelled ? 'Reactivează' : 'Activează'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
