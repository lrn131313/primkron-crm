import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

export default function InviteAcceptPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const processInvite = async () => {
      const hash = window.location.hash.substring(1);
      const params = new URLSearchParams(hash);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');

      if (!accessToken || !refreshToken) {
        setError('Link invalid. Solicită o nouă invitație.');
        return;
      }

      // Set session and AWAIT completion before navigating
      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (sessionErr) {
        console.error('Session error:', sessionErr);
        setError('Link invalid sau expirat. Solicită o nouă invitație.');
        return;
      }

      // Verify session is established
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError('Sesiunea nu a putut fi stabilită. Încearcă din nou.');
        return;
      }

      // Session is ready — navigate to set password
      navigate('/setare-parola', { replace: true });
    };

    processInvite();
  }, [navigate]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-xl font-bold">Invitație invalidă</h1>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-muted-foreground">Se procesează invitația...</p>
      </div>
    </div>
  );
}
