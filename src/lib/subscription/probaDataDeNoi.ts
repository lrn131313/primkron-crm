import { deriveState } from '@/hooks/useSubscriptionStatus';

/**
 * Abonamentul e o PROBĂ dată de noi şi încă deschide uşa?
 *
 * # De ce nu se întreabă după stare
 *
 * În panou stătea de mult un card „N trial expiră în <7 zile" care numără
 * rândurile cu starea `trial`. Nu s-a aprins niciodată şi nici n-avea cum:
 * drumul prin care un om din Primkron dă un plan din panou scrie starea
 * `active`, nu `trial`. Măsurat 21 aug 2026: ZERO rânduri au `status = 'trial'`
 * în toată baza.
 *
 * # Ce se întreabă în schimb
 *
 * CALEA pe care a intrat dreptul de acces — `subscriptions.motiv`, un CUVÂNT
 * scris de bază:
 *
 *   „acordat" — l-a dat un om din Primkron, din panou, fără Stripe;
 *   „plata"   — a răspuns casa de marcat.
 *
 * Când dealerul plăteşte pe site, baza mută SINGURĂ motivul pe „plata". Deci
 * semnul „Manual" dispare de la sine — nu trebuie şters de nimeni.
 *
 * Un rând vechi, cu motivul gol, nu e o probă: nu ştim pe ce cale a intrat, iar
 * „nu ştiu" nu se citeşte „e de la noi".
 *
 * # Un singur ceas pe perete
 *
 * „Încă deschide uşa" se întreabă cu `deriveState`, aceeaşi funcţie ca poarta
 * de intrare — o probă terminată ieri nu mai e o probă care expiră, e una
 * expirată. Aceeaşi regulă trăieşte şi în bază, în `e_proba_data_de_noi`, iar
 * `probaDataDeNoi.test.ts` le ţine faţă în faţă.
 */
export const MOTIV_ACORDAT = 'acordat';
export const MOTIV_PLATA = 'plata';

export interface AbonamentCuMotiv {
  motiv: string | null;
  status: string;
  current_period_end: string;
}

export function eProbaDataDeNoi(sub: AbonamentCuMotiv | null | undefined): boolean {
  if (!sub) return false;
  if (sub.motiv !== MOTIV_ACORDAT) return false;
  return deriveState(sub) !== 'expired';
}
