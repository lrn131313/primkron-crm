import { Loader2, Mail } from 'lucide-react';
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
import { useSystemSettings } from '@/hooks/useAdminData';
import { type InvitePlanCode, useSendInvite } from '@/hooks/useAdminInvites';

const PLAN_OPTIONS: Array<{ code: InvitePlanCode; label: string; hint: string }> = [
  { code: 'basic', label: 'Silver', hint: 'Pachet de start, ideal pentru testare.' },
  { code: 'premium', label: 'Gold', hint: 'Acces la modulele de management avansat.' },
  {
    code: 'enterprise',
    label: 'Platinum',
    hint: 'Tot ce e disponibil pe platformă, fără limite.',
  },
];

interface InviteDealershipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NO_TARGET = 'none';

export function InviteDealershipDialog({ open, onOpenChange }: InviteDealershipDialogProps) {
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [planCode, setPlanCode] = useState<InvitePlanCode>('basic');
  const [trialDays, setTrialDays] = useState('');
  const [targetPlan, setTargetPlan] = useState<InvitePlanCode | typeof NO_TARGET>(NO_TARGET);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const sendInvite = useSendInvite();
  const { data: settings } = useSystemSettings();

  // Global default trial length (Setări sistem → default_trial_days). When the admin
  // leaves the trial-days field empty, the invite captures this value at send time.
  // Falls back to 14 while settings load or if the row is missing.
  const defaultTrialDays = (() => {
    const v = settings?.find((s) => s.key === 'default_trial_days')?.value;
    return typeof v === 'number' && Number.isInteger(v) && v >= 1 ? v : 14;
  })();

  const isDirty =
    email.trim() !== '' ||
    notes.trim() !== '' ||
    planCode !== 'basic' ||
    trialDays !== '' ||
    targetPlan !== NO_TARGET;
  const planHint = PLAN_OPTIONS.find((p) => p.code === planCode)?.hint;

  const resetForm = () => {
    setEmail('');
    setNotes('');
    setPlanCode('basic');
    setTrialDays('');
    setTargetPlan(NO_TARGET);
  };

  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    resetForm();
    onOpenChange(false);
  };

  const handleSubmit = async () => {
    const days = Number.parseInt(trialDays, 10);
    await sendInvite.mutateAsync({
      email: email.trim(),
      notes: notes.trim() || undefined,
      plan_code: planCode,
      trial_days: Number.isInteger(days) && days >= 1 ? days : defaultTrialDays,
      target_plan_code: targetPlan === NO_TARGET ? undefined : targetPlan,
    });
    resetForm();
    onOpenChange(false);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) handleClose();
          else onOpenChange(v);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Invită Dealership
            </DialogTitle>
            <DialogDescription>
              Trimite o invitație pe email. Destinatarul își va crea contul și va parcurge
              onboarding-ul.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm">Email *</Label>
              <Input
                type="email"
                className="h-8 text-sm"
                placeholder="owner@dealership.ro"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Plan inițial (în trial)</Label>
              <Select
                value={planCode}
                onValueChange={(value) => setPlanCode(value as InvitePlanCode)}
              >
                <SelectTrigger className="h-8 text-sm">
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
              {planHint && <p className="text-xs text-muted-foreground">{planHint}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-sm">Durată trial (zile)</Label>
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  className="h-8 text-sm"
                  placeholder={`${defaultTrialDays} (implicit)`}
                  value={trialDays}
                  onChange={(e) => setTrialDays(e.target.value)}
                  onKeyDown={(e) => {
                    if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm">Plan după trial</Label>
                <Select
                  value={targetPlan}
                  onValueChange={(value) =>
                    setTargetPlan(value as InvitePlanCode | typeof NO_TARGET)
                  }
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_TARGET}>Rămâne pe plan</SelectItem>
                    {PLAN_OPTIONS.map((p) => (
                      <SelectItem key={p.code} value={p.code}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {targetPlan === NO_TARGET
                ? 'Dealerul rămâne pe planul inițial după trial.'
                : `După trial, dealerul trece automat pe ${PLAN_OPTIONS.find((p) => p.code === targetPlan)?.label} (comped, fără plată).`}
            </p>

            <div className="space-y-2">
              <Label className="text-sm">Notă internă</Label>
              <Textarea
                className="text-sm"
                rows={2}
                placeholder="ex: Partener strategic, Demo platform vânzări"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" size="sm" className="h-8" onClick={handleClose}>
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8"
              disabled={!email.trim() || !email.includes('@') || sendInvite.isPending}
              onClick={handleSubmit}
            >
              {sendInvite.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Trimite Invitație
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                confirmClose();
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
