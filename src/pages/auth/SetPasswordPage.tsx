import { Eye, EyeOff, Loader2 } from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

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

      // 2. Create/activate the dealership via the create-on-accept RPC. Runs as
      // the invited user (auth.uid()); idempotent; handles both legacy invites
      // (dealership pre-created at send) and new create-on-accept invites.
      // This is the step that actually provisions the tenant — if it fails, the
      // user would land on a profile-less app stuck on an infinite loader. So
      // surface the error and stay on this page (the RPC is idempotent, so the
      // user can simply submit again to retry) instead of swallowing it.
      const { error: acceptErr } = await supabase.rpc('accept_dealership_invitation');
      if (acceptErr) {
        console.error('Accept invite error:', acceptErr);
        toast.error(
          'Parola a fost setată, dar configurarea contului a eșuat. Te rugăm să reîncerci.'
        );
        return;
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
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                className="h-9 pr-10"
                placeholder="Minim 8 caractere"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ascunde parola' : 'Arată parola'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <PasswordHint />
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Confirmă parola</Label>
            <div className="relative">
              <Input
                type={showConfirm ? 'text' : 'password'}
                className="h-9 pr-10"
                placeholder="Repetă parola"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Ascunde parola' : 'Arată parola'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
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
