const CHEIE = 'primkron.motiv-delogare';

/**
 * Biletul lăsat pe masă când aplicația te dă afară singură.
 *
 * ## Ce se vedea
 *
 * Sesiunea expira la pornirea aplicației, omul ateriza pe ecranul de login —
 * și atât. Fără niciun cuvânt. Din punctul lui de vedere, aplicația l-a
 * deconectat din senin. A doua oară când i se întâmplă, nu mai raportează; doar
 * nu mai are încredere.
 *
 * ## De ce nu merge o notificare obișnuită
 *
 * Notificarea se trimite în clipa în care se ia decizia — la pornire. Componenta
 * care afișează notificări încă nu ascultă în clipa aia, iar biblioteca nu reia
 * mesajele pierdute: dacă n-are cine să le prindă, dispar. Măsurat pe 7 aug
 * 2026: zero noduri de notificare pe ecran, deși mesajul fusese trimis.
 *
 * Același lucru pățește și tiparul cu evenimente pe fereastră folosit pentru
 * „cont dezactivat": acolo merge fiindcă omul e deja pe ecranul de login când se
 * întâmplă. Aici ecranul apare ABIA DUPĂ.
 *
 * ## Soluția
 *
 * Scriem motivul undeva și îl citește cine ajunge acolo, când ajunge. Ca un
 * bilet lăsat pe masă în loc de un lucru strigat pe hol: nu contează dacă erai
 * în cameră când s-a spus.
 *
 * `sessionStorage`, nu `localStorage`: biletul e pentru fereastra asta și pentru
 * întâmplarea asta. Într-un `localStorage` ar rămâne și l-ar citi altcineva,
 * altă dată, fără nicio legătură.
 */
export function scrieMotivulDelogarii(motiv: string) {
  try {
    sessionStorage.setItem(CHEIE, motiv);
  } catch {
    /* Stocare închisă. Omul rămâne fără explicaţie — neplăcut, dar nu e un
       motiv să oprim delogarea, care e partea importantă. */
  }
}

/** Citește biletul și îl rupe. Se cheamă o singură dată, de ecranul de login. */
export function preiaMotivulDelogarii(): string | null {
  try {
    const motiv = sessionStorage.getItem(CHEIE);
    if (motiv) sessionStorage.removeItem(CHEIE);
    return motiv;
  } catch {
    return null;
  }
}
