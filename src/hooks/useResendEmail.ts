import { useState, useCallback, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const useResendEmail = (email: string) => {
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timerId = setInterval(() => {
      setCooldown(prev => prev - 1);
    }, 1000);
    return () => clearInterval(timerId);
  }, [cooldown > 0]);

  const resend = useCallback(async () => {
    if (cooldown > 0 || isResending || !email) return;
    setIsResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });
      if (error) throw error;
      toast.success('Email-ul de confirmare a fost retrimis!');
      setCooldown(60);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Eroare la retrimiterea email-ului';
      toast.error(message);
    } finally {
      setIsResending(false);
    }
  }, [email, cooldown, isResending]);

  return { resend, isResending, cooldown };
};
