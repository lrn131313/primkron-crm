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

export function InviteDealershipDialog({ open, onOpenChange }: InviteDealershipDialogProps) {
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [planCode, setPlanCode] = useState<InvitePlanCode>('basic');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const sendInvite = useSendInvite();

  const isDirty = email.trim() !== '' || notes.trim() !== '' || planCode !== 'basic';
  const planHint = PLAN_OPTIONS.find((p) => p.code === planCode)?.hint;

  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    setEmail('');
    setNotes('');
    setPlanCode('basic');
    onOpenChange(false);
  };

  const handleSubmit = async () => {
    await sendInvite.mutateAsync({
      email: email.trim(),
      notes: notes.trim() || undefined,
      plan_code: planCode,
    });
    setEmail('');
    setNotes('');
    setPlanCode('basic');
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
              <Label className="text-sm">Plan inițial</Label>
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
