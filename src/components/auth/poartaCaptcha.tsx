import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { useCallback, useRef, useState } from 'react';

/**
 * Cheia publică Turnstile. Perechea ei secretă stă în Supabase → Authentication
 * → Attack Protection, pusă de owner pe 9 aug 2026.
 *
 * Era copiată de mână în trei ecrane; acum are un singur loc.
 */
export const CHEIE_TURNSTILE = '0x4AAAAAACqwwht14n4U_53l';

/**
 * Poarta anti-robot pentru orice apel de autentificare.
 *
 * ## De ce trebuie pe FIECARE astfel de buton
 *
 * 🟥 Măsurat pe 9 aug 2026, imediat după ce captcha a fost activată în Supabase:
 * ea nu păzeşte doar înregistrarea, ci **toate** uşile de autentificare.
 *
 * ```
 * POST /auth/v1/recover  (resetare parolă)   → 400 captcha_failed
 * POST /auth/v1/resend   (retrimite email)   → 400 captcha_failed
 * POST /auth/v1/token    (autentificare)     → 400 captcha_failed
 * POST /auth/v1/verify   (codul din email)   → trece, nu cere captcha
 * ```
 *
 * Ecranele de login, înregistrare şi „am uitat parola" trimiteau deja jetonul.
 * Butonul „Retrimite email" şi cel de resetare din Setări NU — şi s-au rupt în
 * clipa activării. De-aia există fişierul ăsta: ca următorul buton de
 * autentificare să nu poată fi scris fără poartă.
 *
 * ## Cum se foloseşte
 *
 * ```tsx
 * const captcha = usePoartaCaptcha();
 * ...
 * {captcha.widget}
 * <Button disabled={!captcha.jeton} onClick={async () => {
 *   await ceva(captcha.jeton);
 *   captcha.reseteaza();  // jetonul e de UNICĂ folosinţă
 * }} />
 * ```
 *
 * 🟥 Jetonul se consumă la prima folosire. Fără `reseteaza()`, a doua apăsare
 * pică cu „captcha_failed" — exact eroarea pe care omul n-o poate înţelege.
 *
 * ⚠️ Pe `localhost` widgetul merge doar dacă `localhost` e trecut în Cloudflare
 * la Hostname Management. Nu e implicit — Cloudflare chiar recomandă să nu fie,
 * pentru o cheie de producţie.
 */
export function usePoartaCaptcha() {
  const referinta = useRef<TurnstileInstance>(null);
  const [jeton, setJeton] = useState('');

  const reseteaza = useCallback(() => {
    referinta.current?.reset();
    setJeton('');
  }, []);

  const widget = (
    <Turnstile ref={referinta} siteKey={CHEIE_TURNSTILE} onSuccess={(t) => setJeton(t)} />
  );

  return { jeton, widget, reseteaza };
}
