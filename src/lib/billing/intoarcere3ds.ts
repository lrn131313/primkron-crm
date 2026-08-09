/**
 * Întoarcerea de la banca clientului, după verificarea cardului.
 *
 * ## Ce se întâmplă
 *
 * În Europa, banca are voie să ceară o confirmare în plus când salvezi un card
 * — cod pe telefon, amprentă, aplicația băncii. Se cheamă 3-D Secure. Când o
 * cere, browserul **pleacă** de pe pagina noastră la bancă și se întoarce
 * abia după. Codul care aștepta răspunsul pe pagină nu mai apucă să ruleze:
 * pagina aia nu mai există.
 *
 * E ca o discuție la ghișeu întreruptă de „mergeți la casa 3 și reveniți".
 * Când omul revine, în fața lui e alt funcționar, care habar n-are ce discutau.
 * Fișierul ăsta e biletul cu care revine: din adresa paginii aflăm ce card era
 * în discuție și dacă banca l-a acceptat.
 *
 * Fără asta, cardul rămâne salvat la Stripe dar nu devine cardul implicit — și
 * la următoarea facturare se încearcă tot pe cel vechi. Cardurile românești
 * cer 3-D Secure aproape întotdeauna, deci nu e un caz rar; e cazul obișnuit.
 */

export interface Intoarcere3DS {
  /** Id-ul confirmării, cu care serverul întreabă Stripe ce s-a întâmplat. */
  setupIntentId: string;
  /** A acceptat banca? Dacă nu, nu promovăm nimic și nu mințim omul. */
  reusit: boolean;
}

/**
 * Citește biletul din adresa paginii. `null` = o vizită obișnuită, nu o
 * întoarcere de la bancă.
 *
 * 🟥 Nu ne bazăm pe `redirect_status` ca dovadă — e text din bara de adrese,
 * pe care oricine îl poate scrie. E doar un indiciu că merită să întrebăm
 * serverul; serverul întreabă Stripe și decide singur.
 */
export function citesteIntoarcereaDeLaBanca(cautare: string): Intoarcere3DS | null {
  const parametri = new URLSearchParams(cautare);
  const setupIntentId = parametri.get('setup_intent');
  if (!setupIntentId) return null;

  return {
    setupIntentId,
    reusit: parametri.get('redirect_status') === 'succeeded',
  };
}

/** Scoate urmele întoarcerii din adresă, ca un refresh să nu repete tot. */
export function stergeUrmeleIntoarcerii(cautare: string): string {
  const parametri = new URLSearchParams(cautare);
  for (const cheie of ['setup_intent', 'setup_intent_client_secret', 'redirect_status']) {
    parametri.delete(cheie);
  }
  const ramase = parametri.toString();
  return ramase ? `?${ramase}` : '';
}
