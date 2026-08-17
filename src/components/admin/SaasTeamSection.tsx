import { Crown, Loader2, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  type SaasAdmin,
  useGrantSaasAdmin,
  useRevokeSaasAdmin,
  useSaasAdmins,
} from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';

// stanoiloren20@gmail.com — the only user who can grant/revoke saas_admin.
// Mirrored in the DB trigger `_gate_saas_admin_role` at migration
// 20260528130000. If you change one, change the other in lockstep.
const FOUNDER_USER_ID = '208b524a-3b4f-47c8-ae05-6287a4d19b9c';

const emailSchema = z.string().trim().toLowerCase().email('Adresa de email invalidă');

/**
 * Echipa SaaS — admins surface. Browsable by any saas_admin; only the
 * founder sees the "Adaugă admin" form and the per-row Revoke action.
 * Backed by the founder-gated RPCs grant_saas_admin / revoke_saas_admin.
 */
export const SaasTeamSection = () => {
  const { user } = useAuth();
  const isFounder = user?.id === FOUNDER_USER_ID;

  const { data: admins, isLoading } = useSaasAdmins();
  const grant = useGrantSaasAdmin();
  const revoke = useRevokeSaasAdmin();

  const [email, setEmail] = useState('');
  const [pendingRevoke, setPendingRevoke] = useState<SaasAdmin | null>(null);
  // Desenat din ținta înghețată — altfel, în cele ~150 ms cât fereastra mai
  // stă pe ecran la închidere, adresa dispare și rămâne „ nu va mai putea
  // accesa /administrare". Ce se EXECUTĂ rămâne pe `pendingRevoke`.
  const tintaDesenata = useTintaFerestrei(pendingRevoke);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = emailSchema.safeParse(email);
    if (!validation.success) {
      toast.error(validation.error.errors[0].message);
      return;
    }
    try {
      await grant.mutateAsync(validation.data);
      toast.success(`${validation.data} este acum saas_admin.`);
      setEmail('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Eroare la acordare.';
      if (/no user with email/i.test(msg)) {
        toast.error('Nu există utilizator cu acest email — trimite-i întâi invitație.');
      } else if (/forbidden/i.test(msg)) {
        toast.error('Doar founder-ul poate face asta.');
      } else {
        toast.error(msg);
      }
    }
  };

  const handleRevoke = async () => {
    if (!pendingRevoke) return;
    try {
      await revoke.mutateAsync(pendingRevoke.user_id);
      toast.success(`Acces saas_admin retras pentru ${pendingRevoke.email}.`);
      setPendingRevoke(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Eroare la retragere.';
      toast.error(msg);
    }
  };

  return (
    <>
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4" />
            Echipa SaaS
          </CardTitle>
          <CardDescription className="text-xs">
            Membrii cu rol saas_admin pot administra toți dealerii. Doar founder-ul (Loren) poate
            acorda sau retrage acest rol.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Se încarcă…
            </div>
          ) : (
            <ul className="space-y-2">
              {(admins ?? []).map((a) => (
                <li
                  key={a.user_id}
                  className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{a.full_name}</span>
                      {a.is_founder && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
                        >
                          <Crown className="h-3 w-3" aria-hidden="true" />
                          Founder
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{a.email}</p>
                  </div>
                  {isFounder && !a.is_founder && a.user_id !== user?.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                      onClick={() => setPendingRevoke(a)}
                      aria-label={`Retrage acces saas_admin pentru ${a.email}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
              {!admins?.length && (
                <li className="py-3 text-center text-sm text-muted-foreground">
                  Niciun admin (improbabil — verifică DB).
                </li>
              )}
            </ul>
          )}

          {isFounder && (
            <form onSubmit={handleGrant} className="flex flex-col gap-2 border-t pt-4 sm:flex-row">
              <div className="flex-1 space-y-1">
                <Label htmlFor="saas-admin-email" className="text-xs">
                  Acordă saas_admin (email-ul trebuie să existe deja în sistem)
                </Label>
                <Input
                  id="saas-admin-email"
                  type="email"
                  placeholder="prieten@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={grant.isPending}
                  className="h-9"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={grant.isPending || !email.trim()}
                className="sm:self-end"
              >
                {grant.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4 mr-1.5" />
                )}
                Adaugă
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!pendingRevoke} onOpenChange={(open) => !open && setPendingRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retrage saas_admin?</AlertDialogTitle>
            <AlertDialogDescription>
              {tintaDesenata?.email} nu va mai putea accesa /administrare. Acțiunea se înregistrează
              în jurnalul de audit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRevoke}
              className="bg-destructive hover:bg-destructive/90"
            >
              Retrage acces
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
