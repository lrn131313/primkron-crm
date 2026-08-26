import { deriveState } from '@/hooks/useSubscriptionStatus';

/**
 * Abonamentul e o PROBĂ dată de noi și încă deschide ușa?
 *
 * # De ce nu se întreabă după stare
 *
 * În panou stătea de mult un card „N trial expiră în <7 zile" care numără
 * rândurile cu starea `trial`. Nu s-a aprins niciodată și nici n-avea cum:
 * drumul prin care un om din Primkron dă un plan din panou scrie starea
 * `active`, nu `trial`. Măsurat 21 aug 2026: ZERO rânduri au `status = 'trial'`
 * în toată baza.
 *
 * # Ce se întreabă în schimb
 *
 * CALEA pe care a intrat dreptul de acces — `subscriptions.motiv`, un CUVÂNT
 * scris de bază:
 *
 *   „acordat"  — l-a dat un om din Primkron, din panou, gratis;
 *   „transfer" — plătește, dar prin bancă: nu trece prin Stripe, deci factura
 *                se face cu mâna, după ce banii au intrat;
 *   „plata"    — a răspuns casa de marcat.
 *
 * Când dealerul plătește pe site, baza mută SINGURĂ motivul pe „plata". Deci
 * semnul „Manual" dispare de la sine — nu trebuie șters de nimeni.
 *
 * Un rând vechi, cu motivul gol, nu e o probă: nu știm pe ce cale a intrat, iar
 * „nu știu" nu se citește „e de la noi".
 *
 * # Un singur ceas pe perete
 *
 * „Încă deschide ușa" se întreabă cu `deriveState`, aceeași funcție ca poarta
 * de intrare — o probă terminată ieri nu mai e o probă care expiră, e una
 * expirată. Aceeași regulă trăiește și în bază, în `e_proba_data_de_noi`, iar
 * `probaDataDeNoi.test.ts` le ține față în față.
 */
export const MOTIV_ACORDAT = 'acordat';
export const MOTIV_PLATA = 'plata';
/**
 * 🟥 Plătește, dar prin bancă.
 *
 * Fără cuvântul ăsta, un dealer care aduce banii prin ordin de plată încăpea
 * doar în „acordat" — adică era socotit gratuit și nu i se mai emitea factură.
 * Măsurat pe 25 aug 2026: prima prelungire din panou îl și muta acolo singură.
 */
export const MOTIV_TRANSFER = 'transfer';

/** Căile pe care le poate scrie un OM din panou. „plata" o scrie serverul. */
export const CAILE_DIN_PANOU = [
  {
    cod: MOTIV_ACORDAT,
    nume: 'Probă gratuită',
    lamurire: 'Nu plătește nimic. Nu i se emite factură.',
  },
  {
    cod: MOTIV_TRANSFER,
    nume: 'Plătește prin bancă',
    lamurire: 'Aduce banii prin ordin de plată. Factura o emiți tu, după ce intră.',
  },
] as const;

/** Ce scrie omul pe ecran despre calea unui abonament. */
export type CaleDinPanou = (typeof CAILE_DIN_PANOU)[number]['cod'];

/** Numele de pe ecran al unei căi, oricare ar fi ea. */
export const numeleCaii = (motiv: string | null | undefined): string => {
  if (motiv === MOTIV_PLATA) return 'Plătește cu cardul (Stripe)';
  const dinPanou = CAILE_DIN_PANOU.find((c) => c.cod === motiv);
  return dinPanou ? dinPanou.nume : 'Nu se știe';
};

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
