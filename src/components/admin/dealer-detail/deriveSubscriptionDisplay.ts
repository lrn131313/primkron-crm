/**
 * Starea abonamentului unui dealer, aşa cum o vede staff-ul Primkron.
 *
 * Oglinda regulii din `useSubscriptionStatus.ts`, doar pentru afişare. Funcţie
 * pură — `now` se dă din afară, ca să fie previzibilă şi probabilă.
 * NU importa cârligul CRM-ului aici.
 *
 * 🟥 Aici era o fereastră de graţie de 7 zile peste perioada plătită, pentru
 * toată lumea. Scoasă pe 12 aug 2026: accesul se opreşte exact când se termină
 * ce s-a plătit. Câmpurile despre graţie au rămas cu acelaşi nume ca să nu se
 * rupă ecranul de administrare, dar înţelesul lor s-a mutat: „e anulat şi îşi
 * duce la capăt zilele CUMPĂRATE", nu „i-am mai dat noi o săptămână".
 *
 * Din 20 aug 2026 există o singură excepţie, cu factură în spate: cui i-a picat
 * plata reînnoirii (`suspended`) uşa îi rămâne deschisă exact cât e scadenţa
 * facturii emise atunci. Numărul nu se scrie aici — se citeşte din
 * `@/lib/subscription/gratie`, singurul loc în care trăieşte.
 */
import { accesulSeInchideLa } from '@/lib/subscription/gratie';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SubDisplay {
  /** Zile întregi până la sfârşitul perioadei plătite (negativ după). null dacă n-are dată. */
  daysRemaining: number | null;
  /** Uşa s-a închis: perioada plătită s-a încheiat (plus scadenţa, dacă plata a picat), ori starea e deja „expired". */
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
  /* O singură linie de demarcaţie: ziua în care se închide uşa. Pentru aproape
     toţi e chiar ziua până la care s-a plătit; pentru cel căruia i-a picat
     reînnoirea e scadenţa facturii emise atunci. Aceeaşi funcţie ca poarta. */
  const inchidere = accesulSeInchideLa(sub.status, sub.current_period_end).getTime();
  const isExpired = sub.status === 'expired' || now >= inchidere;
  const isInGrace = !isExpired && sub.status === 'cancelled';
  const daysRemaining = Math.ceil((end - now) / DAY_MS);
  return {
    daysRemaining,
    isExpired,
    isInGrace,
    graceDaysRemaining: isInGrace ? daysRemaining : null,
  };
}
