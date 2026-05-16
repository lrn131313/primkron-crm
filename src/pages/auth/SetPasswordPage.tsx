import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PasswordHint } from '@/components/auth/PasswordHint';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

export default function SetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  const isValid = password.length >= 8 && password === confirm;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    setLoading(true);
    try {
      // 1. Set the password and clear invited flag
      const { error } = await supabase.auth.updateUser({
        password,
        data: { invited: false },
      });
      if (error) throw error;

      // 2. Call accept-invite Edge Function (server-side activation)
      // This activates dealership, marks invite as accepted — all with service role
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        const supabaseUrl =
          import.meta.env.VITE_SUPABASE_URL || 'https://rlimecnytanppzmgbtlp.supabase.co';
        const res = await fetch(`${supabaseUrl}/functions/v1/accept-invite`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({}),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          console.error('Accept invite error:', body);
          // Non-fatal: password was set, user can still proceed
        }
      }

      toast.success('Parolă setată cu succes!');
      navigate('/', { replace: true });
    } catch {
      toast.error('Eroare la setarea parolei');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-xl font-bold">Setează parola</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Alege o parolă pentru contul tău PrimKron CRM
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm">Parolă nouă</Label>
            <Input
              type="password"
              className="h-9"
              placeholder="Minim 8 caractere"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <PasswordHint />
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Confirmă parola</Label>
            <Input
              type="password"
              className="h-9"
              placeholder="Repetă parola"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {confirm && password !== confirm && (
              <p className="text-xs text-destructive">Parolele nu coincid</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={!isValid || loading}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvează parola
          </Button>
        </form>
      </div>
    </div>
  );
}
