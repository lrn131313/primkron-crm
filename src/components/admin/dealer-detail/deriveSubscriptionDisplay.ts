/**
 * Starea abonamentului unui dealer, aşa cum o vede staff-ul Primkron.
 *
 * Oglinda regulii din `useSubscriptionStatus.ts`, doar pentru afişare. Funcţie
 * pură — `now` se dă din afară, ca să fie previzibilă şi probabilă.
 * NU importa cârligul CRM-ului aici.
 *
 * 🟥 Aici era o fereastră de graţie de 7 zile peste perioada plătită. Scoasă pe
 * 12 aug 2026: accesul se opreşte exact când se termină ce s-a plătit. Câmpurile
 * despre graţie au rămas cu acelaşi nume ca să nu se rupă ecranul de
 * administrare, dar înţelesul lor s-a mutat: „e anulat şi îşi duce la capăt
 * zilele CUMPĂRATE", nu „i-am mai dat noi o săptămână".
 */
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SubDisplay {
  /** Zile întregi până la sfârşitul perioadei plătite (negativ după). null dacă n-are dată. */
  daysRemaining: number | null;
  /** Perioada plătită s-a încheiat, ori starea e deja „expired". */
  isExpired: boolean;
  /** A anulat, dar mai are zile plătite. */
  isInGrace: boolean;
  /** Zilele plătite rămase; null dacă nu e în situaţia de mai sus. */
  graceDaysRemaining: number | null;
}

export function deriveSubscriptionDisplay(
  sub: { current_period_end: string | null; status: string } | null | undefined,
  now: number
): SubDisplay {
  if (!sub?.current_period_end) {
    return {
      daysRemaining: null,
      isExpired: sub?.status === 'expired',
      isInGrace: false,
      graceDaysRemaining: null,
    };
  }
  const end = new Date(sub.current_period_end).getTime();
  // O singură linie de demarcaţie: ziua până la care s-a plătit.
  const isExpired = sub.status === 'expired' || now >= end;
  const isInGrace = !isExpired && sub.status === 'cancelled';
  const daysRemaining = Math.ceil((end - now) / DAY_MS);
  return {
    daysRemaining,
    isExpired,
    isInGrace,
    graceDaysRemaining: isInGrace ? daysRemaining : null,
  };
}
