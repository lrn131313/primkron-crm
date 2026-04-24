import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, MessageCircle, Phone, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useAuth } from '@/hooks/useAuth';
import {
  useWhatsAppAccounts,
  useWhatsAppFeatureAccess,
  type WhatsAppAccountWithNumbers,
} from '@/hooks/whatsapp';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { formatForDisplay } from '@/lib/whatsapp/phone';

const STATUS_LABEL: Record<string, string> = {
  active: 'Activ',
  token_expired: 'Token expirat',
  suspended: 'Suspendat',
  disconnected: 'Deconectat',
};

const TIER_LABEL: Record<string, string> = {
  tier_1k: '1.000 conv/zi',
  tier_10k: '10.000 conv/zi',
  tier_100k: '100.000 conv/zi',
  tier_unlimited: 'Nelimitat',
};

interface ConnectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dealershipId: string;
}

const ConnectNumberDialog = ({ open, onOpenChange, dealershipId }: ConnectDialogProps) => {
  const queryClient = useQueryClient();
  const [businessName, setBusinessName] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [displayPhone, setDisplayPhone] = useState('');
  const [verifiedName, setVerifiedName] = useState('');
  const [assignmentMode, setAssignmentMode] = useState<'shared' | 'dedicated'>('shared');
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setBusinessName('');
    setWabaId('');
    setPhoneNumberId('');
    setDisplayPhone('');
    setVerifiedName('');
    setAssignmentMode('shared');
  };

  const handleSubmit = async () => {
    if (!businessName || !wabaId || !phoneNumberId || !displayPhone || !verifiedName) {
      toast.error('Completează toate câmpurile.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: account, error: accErr } = await supabase
        .from('whatsapp_accounts')
        .insert({
          dealership_id: dealershipId,
          waba_id: wabaId,
          business_account_name: businessName,
          access_token_encrypted: 'seed-token-placeholder',
          status: 'active',
          messaging_tier: 'tier_1k',
          messaging_limit: 1000,
          coexistence_enabled: true,
        })
        .select()
        .single();
      if (accErr) throw accErr;

      const { error: phoneErr } = await supabase.from('whatsapp_phone_numbers').insert({
        account_id: account.id,
        phone_number_id: phoneNumberId,
        display_phone_number: displayPhone,
        verified_name: verifiedName,
        assignment_mode: assignmentMode,
      });
      if (phoneErr) throw phoneErr;

      await supabase.from('whatsapp_audit_log').insert({
        dealership_id: dealershipId,
        action: 'onboard',
        target_table: 'whatsapp_accounts',
        target_id: account.id,
        meta: { source: 'manual_mock', business_name: businessName },
      });

      toast.success('Număr WhatsApp conectat.');
      queryClient.invalidateQueries({ queryKey: queryKeys.whatsappAccounts(dealershipId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.whatsappPhoneNumbers(dealershipId) });
      reset();
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Eroare neașteptată';
      toast.error(`Conectare eșuată: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Conectează număr WhatsApp</DialogTitle>
          <DialogDescription>
            Fază 1 (scaffold): introduci manual datele WABA. În Faza 2 acest dialog va fi înlocuit
            cu flow-ul oficial Meta Embedded Signup (un singur click).
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="wa-business">Nume business (din Meta)</Label>
            <Input
              id="wa-business"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Ex: Primkron Auto SRL"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="wa-waba">WABA ID</Label>
            <Input
              id="wa-waba"
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="Ex: 123456789012345"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="wa-pnid">Phone Number ID (Meta)</Label>
            <Input
              id="wa-pnid"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="Ex: 98765432109876"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="wa-phone">Număr afișat (E.164)</Label>
            <Input
              id="wa-phone"
              value={displayPhone}
              onChange={(e) => setDisplayPhone(e.target.value)}
              placeholder="+40311234567"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="wa-verified">Verified name (aprobat Meta)</Label>
            <Input
              id="wa-verified"
              value={verifiedName}
              onChange={(e) => setVerifiedName(e.target.value)}
              placeholder="Ex: Primkron Vânzări"
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Mod asignare</Label>
            <Select
              value={assignmentMode}
              onValueChange={(v) => setAssignmentMode(v as 'shared' | 'dedicated')}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="shared">Shared — toți agenții cu acces răspund</SelectItem>
                <SelectItem value="dedicated">Dedicated — un singur agent răspunde</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Anulează
          </Button>
          <Button onClick={handleSubmit} disabled={submitting} className="gap-1.5">
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Conectează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const AccountCard = ({ account }: { account: WhatsAppAccountWithNumbers }) => {
  const isActive = account.status === 'active';
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="h-4 w-4 text-emerald-500" />
              {account.business_account_name}
            </CardTitle>
            <CardDescription className="text-xs">WABA ID: {account.waba_id}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={isActive ? 'default' : 'destructive'}
              className={isActive ? 'bg-emerald-500 hover:bg-emerald-500' : undefined}
            >
              {isActive ? (
                <CheckCircle2 className="mr-1 h-3 w-3" />
              ) : (
                <AlertTriangle className="mr-1 h-3 w-3" />
              )}
              {STATUS_LABEL[account.status] ?? account.status}
            </Badge>
            {account.messaging_tier && (
              <Badge variant="outline" className="text-[10px]">
                {TIER_LABEL[account.messaging_tier] ?? account.messaging_tier}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {account.phone_numbers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Niciun număr sub acest cont.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {account.phone_numbers.map((pn) => (
              <div
                key={pn.id}
                className="flex items-center justify-between rounded-md border bg-muted/30 p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <Phone className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{pn.verified_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatForDisplay(pn.display_phone_number)}
                    </div>
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px] uppercase">
                  {pn.assignment_mode === 'shared' ? 'Shared' : 'Dedicated'}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const WhatsAppSection = () => {
  const { dealershipId } = useAuth();
  const { data: featureAccess, isLoading: gateLoading } = useWhatsAppFeatureAccess();
  const { data: accounts = [], isLoading } = useWhatsAppAccounts();
  const [connectOpen, setConnectOpen] = useState(false);

  if (gateLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Se încarcă...
      </div>
    );
  }

  if (!featureAccess?.enabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">WhatsApp Business — indisponibil</CardTitle>
          <CardDescription>
            Integrarea WhatsApp Business este inclusă în planurile Premium și Enterprise.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="default" asChild>
            <a href="/setari/plan">Vezi planuri</a>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="text-base">Numere WhatsApp conectate</CardTitle>
            <CardDescription>
              Conectează unul sau mai multe numere Business. Agenții le vor vedea în inbox-ul{' '}
              <span className="font-medium">/mesaje</span>.
            </CardDescription>
          </div>
          <Button onClick={() => setConnectOpen(true)} size="sm" className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Conectează număr
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Se încarcă...
            </div>
          ) : accounts.length === 0 ? (
            <div className="rounded-md border border-dashed bg-muted/30 p-6 text-center">
              <MessageCircle className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-medium">Niciun număr conectat</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Apasă „Conectează număr" pentru a începe.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {accounts.map((acc) => (
                <AccountCard key={acc.id} account={acc} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {dealershipId && (
        <ConnectNumberDialog
          open={connectOpen}
          onOpenChange={setConnectOpen}
          dealershipId={dealershipId}
        />
      )}
    </div>
  );
};

export default WhatsAppSection;
