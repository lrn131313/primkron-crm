import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export const useResendEmail = (email: string) => {
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timerId = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timerId);
  }, [cooldown]);

  /**
   * 🟥 `jetonCaptcha` e OBLIGATORIU de pe 9 aug 2026.
   *
   * De când captcha e activată în Supabase, `auth.resend` răspunde
   * `400 captcha_failed` fără el. Butonul arăta „Email-ul a fost retrimis!" şi
   * nu pleca nimic — omul aştepta un cod care nu venea.
   *
   * Vezi `usePoartaCaptcha` pentru widgetul care produce jetonul.
   */
  const resend = useCallback(
    async (jetonCaptcha: string) => {
      if (cooldown > 0 || isResending || !email) return;
      setIsResending(true);
      try {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email,
          options: { captchaToken: jetonCaptcha },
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
    },
    [email, cooldown, isResending]
  );

  return { resend, isResending, cooldown };
};
