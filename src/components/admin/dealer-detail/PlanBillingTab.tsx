import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowRightLeft,
  CalendarClock,
  Loader2,
  PauseCircle,
  PlayCircle,
  Settings2,
} from 'lucide-react';
import { useState } from 'react';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
} from '@/hooks/useAdminData';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

const PLAN_OPTIONS: Array<{ code: 'basic' | 'premium' | 'enterprise'; label: string }> = [
  { code: 'basic', label: 'Silver' },
  { code: 'premium', label: 'Gold' },
  { code: 'enterprise', label: 'Platinum' },
];

const PLAN_LABEL: Record<string, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};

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

  const [changePlanOpen, setChangePlanOpen] = useState(false);
  const [nextPlan, setNextPlan] = useState<string>(subscription?.plan_code ?? 'basic');
  const [changeReason, setChangeReason] = useState('');

  const [extendOpen, setExtendOpen] = useState(false);
  const [extendDays, setExtendDays] = useState(30);
  const [extendReason, setExtendReason] = useState('');

  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState('');

  const [activatePlan, setActivatePlan] = useState<string>('basic');
  const [activateOpen, setActivateOpen] = useState(false);
  const [activateDuration, setActivateDuration] = useState(30);
  const [activateReason, setActivateReason] = useState('');

  const isActiveSub = !!subscription && subscription.status !== 'cancelled';
  const isCancelled = subscription?.status === 'cancelled';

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
      reason: activateReason || undefined,
      dealerName: dealership.company_name,
    });
    setActivateOpen(false);
    setActivateReason('');
  };

  return (
    <>
      <Card>
        <CardContent className="pt-5 space-y-4">
          {/* Status summary */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Abonament curent</h3>
              {subscription ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="outline">
                    {subscription.plan_code
                      ? (PLAN_LABEL[subscription.plan_code] ?? subscription.plan_code)
                      : '—'}
                  </Badge>
                  <Badge
                    variant={isActiveSub ? 'default' : 'outline'}
                    className={
                      isCancelled
                        ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200'
                        : undefined
                    }
                  >
                    {subscription.status ?? '—'}
                  </Badge>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-1">Niciun abonament activ.</p>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-sm border-t pt-3">
            <Row label="Trial expiră" value={formatDate(subscription?.trial_ends_at)} />
            <Row
              label="Următoarea reînnoire"
              value={formatDate(subscription?.current_period_end)}
            />
            <Row label="Activat la" value={formatDate(subscription?.activated_at)} />
            <Row label="Anulat la" value={formatDate(subscription?.cancelled_at)} />
            <Row label="Stripe customer" value={subscription?.stripe_customer_id ?? '—'} mono />
            <Row
              label="Stripe subscription"
              value={subscription?.stripe_subscription_id ?? '—'}
              mono
            />
          </dl>

          {/* Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t pt-3">
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              onClick={() => {
                setNextPlan(subscription?.plan_code ?? 'basic');
                setChangePlanOpen(true);
              }}
              disabled={!isActiveSub}
            >
              <ArrowRightLeft className="h-4 w-4 mr-2" aria-hidden="true" />
              Schimbă plan
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              onClick={() => setExtendOpen(true)}
              disabled={!isActiveSub}
            >
              <CalendarClock className="h-4 w-4 mr-2" aria-hidden="true" />
              Prelungește
            </Button>
            {isActiveSub ? (
              <Button
                variant="outline"
                size="sm"
                className="justify-start text-destructive sm:col-span-2"
                onClick={() => setDeactivateOpen(true)}
              >
                <PauseCircle className="h-4 w-4 mr-2" aria-hidden="true" />
                Anulează abonament
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="justify-start sm:col-span-2"
                onClick={() => {
                  setActivatePlan(subscription?.plan_code ?? 'basic');
                  setActivateOpen(true);
                }}
                disabled={!ownerProfile?.id}
              >
                <PlayCircle className="h-4 w-4 mr-2" aria-hidden="true" />
                {isCancelled ? 'Reactivează abonament' : 'Activează abonament'}
              </Button>
            )}
          </div>

          <p className="text-xs text-muted-foreground italic flex items-center gap-1 pt-2 border-t">
            <Settings2 className="h-3 w-3" aria-hidden="true" />
            Toate acțiunile se înregistrează în jurnalul de audit.
          </p>
        </CardContent>
      </Card>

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

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 min-w-0">
      <dt className="text-xs text-muted-foreground shrink-0">{label}</dt>
      <dd className={`truncate text-right text-xs ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}
