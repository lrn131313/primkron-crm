import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Paznicul sesiunii împărțite cu site-ul de prezentare.
 *
 * ## Ce se vede fără el
 *
 * Te deloghezi pe `primkron.ro`. Ai un tab de CRM deschis pe
 * `app.primkron.ro`. Tabul ăla arată în continuare meniul, numele tău, poza —
 * pare logat. Dar toate listele se golesc: mașini zero, clienți zero, facturi
 * zero.
 *
 * Adică cel mai prost lucru cu putință: nu arată ca o delogare, arată ca o
 * aplicație stricată. Omul crede că i-au dispărut datele.
 *
 * ## De ce se întâmplă
 *
 * Cele două aplicații împart aceeași sesiune, ținută într-un cookie pe
 * `.primkron.ro`. Delogarea de pe site șterge cookie-ul — corect. Dar tabul de
 * CRM nu află: biblioteca de autentificare anunță o delogare doar când
 * *ea* șterge sesiunea. Când cookie-ul dispare pe altă ușă, ea găsește „nimic"
 * și tace.
 *
 * E ca o cheie de hotel dezactivată la recepție: cardul din buzunar arată la
 * fel, ușa camerei pur și simplu nu se mai deschide. Nimeni nu te anunță.
 *
 * Nici sincronizarea între taburi nu ajută: ea merge doar între taburi ale
 * *aceleiași* adrese, deci `primkron.ro` nu poate striga la `app.primkron.ro`.
 *
 * ## Ce face paznicul
 *
 * Întreabă din când în când: „mai există sesiunea?". Dacă nu mai există, dar noi
 * încă ne purtăm ca și cum ar exista, spune apelantului să se poarte ca la
 * delogare.
 *
 * Momentele în care întreabă sunt alese ca să nu obosească pe nimeni:
 *   - **când te întorci în tab** (`visibilitychange`) — clipa în care omul chiar
 *     se uită la ecran. Aici se prinde cazul din viața reală: te-ai delogat în
 *     alt tab, te întorci în ăsta.
 *   - **la fiecare minut**, ca plasă de siguranță pentru tabul lăsat deschis pe
 *     al doilea monitor, la care nu te mai întorci.
 *
 * 🟥 Nu întreabă deloc cât timp nu avem sesiune. Altfel ecranul de login ar
 * porni un ceas fără rost, iar la fiecare bătaie ar cere din nou ceva ce știm
 * deja că lipsește.
 */
export function useSesiuneImpartita(areSesiune: boolean, laDisparitie: () => void) {
  /* Callback-ul se ține într-o cutie, ca ascultătorii să nu se lege și
     dezlege la fiecare randare a providerului de autentificare. Fără asta,
     `visibilitychange` s-ar reînregistra de zeci de ori pe minut. */
  const laDisparitieRef = useRef(laDisparitie);
  laDisparitieRef.current = laDisparitie;

  useEffect(() => {
    if (!areSesiune) return;

    let oprit = false;

    const verifica = async () => {
      if (oprit) return;
      try {
        const { data } = await supabase.auth.getSession();
        if (!oprit && !data.session) laDisparitieRef.current();
      } catch {
        /* O verificare picată NU e o dovadă de delogare. Aici tăcerea e alegerea
           corectă: dacă am da afară omul la prima eroare de rețea, o pană de o
           secundă i-ar închide aplicația în mijlocul unei facturi. */
      }
    };

    const laRevenire = () => {
      if (document.visibilityState === 'visible') verifica();
    };

    document.addEventListener('visibilitychange', laRevenire);
    window.addEventListener('focus', verifica);
    const ceas = window.setInterval(verifica, 60_000);

    return () => {
      oprit = true;
      document.removeEventListener('visibilitychange', laRevenire);
      window.removeEventListener('focus', verifica);
      window.clearInterval(ceas);
    };
  }, [areSesiune]);
}
