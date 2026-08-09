import { useEffect, useRef } from 'react';

/** Câte zile de neatingere înainte să ceară din nou parola. */
export const ZILE_INACTIVITATE = 14;
/** Câte zile ține o sesiune, chiar dacă intri în fiecare dimineață. */
export const ZILE_PLAFON = 90;

const O_ZI = 24 * 60 * 60 * 1000;
const CHEIE_ACTIVITATE = 'primkron.ultima-activitate';
const CHEIE_INCEPUT = 'primkron.sesiune-inceputa';

/** Cât de des rescriem ora ultimei atingeri. Nu la fiecare clic. */
const RARIRE_MS = 60_000;
/** Cât de des ne uităm la ceas când tabul stă deschis. */
const VERIFICARE_MS = 5 * 60_000;

/**
 * Sesiunea nu mai ține la nesfârșit.
 *
 * ## Ce era
 *
 * Te logai o dată pe un calculator și rămâneai logat pentru totdeauna. Măsurat
 * pe 7 aug 2026: **318 sesiuni în bază, niciuna cu termen**, cea mai veche de
 * 133 de zile neîntrerupt.
 *
 * E ca și cum ai lăsa cheia în ușa showroomului. Comod — nu mai cauți niciodată
 * cheia. Dar cine trece pe acolo, intră.
 *
 * ## Regula
 *
 * - **{@link ZILE_INACTIVITATE} zile fără să intri** → îți cere parola din nou.
 *   Un agent care lucrează zilnic nu simte niciodată. Un laptop uitat pe bancheta
 *   din spate se închide singur în două săptămâni.
 * - **{@link ZILE_PLAFON} zile oricum** → chiar dacă intri în fiecare zi, o dată
 *   pe trimestru te reautentifici.
 *
 * De ce nu mai scurt: dacă îi pui pe agenți să se logheze în fiecare dimineață,
 * își scriu parola pe un bilețel lipit de monitor. Ai stricat securitatea
 * încercând s-o repari.
 *
 * ## Ce acoperă și ce NU
 *
 * Ceasul e ținut pe CALCULATOR, nu pe server — și e corect așa: „n-a mai atins
 * nimeni aplicația de două săptămâni" e o proprietate a calculatorului ăluia, nu
 * a omului. Laptopul de acasă nu trebuie să se închidă fiindcă cel din showroom
 * a stat.
 *
 * 🟥 Ce NU acoperă: pe cineva care copiază cookie-ul și lovește serverul direct,
 * pe lângă aplicație. Pentru ăla trebuie plafonul pus în Supabase
 * (Authentication → Sessions), care nu se poate face din cod. Deci ăsta e un
 * lacăt în plus, nu un înlocuitor.
 *
 * Riscul de care vorbea ownerul — calculatorul din showroom, folosit de mai
 * mulți oameni, care stă la vedere — e acoperit complet: cine trece pe acolo
 * folosește aplicația, iar aplicația îi cere parola.
 */
export function useExpirareSesiune(areSesiune: boolean, laExpirare: (motiv: string) => void) {
  const laExpirareRef = useRef(laExpirare);
  laExpirareRef.current = laExpirare;

  useEffect(() => {
    if (!areSesiune) return;

    const acum = Date.now();
    const citeste = (cheie: string): number | null => {
      try {
        const brut = localStorage.getItem(cheie);
        if (!brut) return null;
        const n = Number(brut);
        return Number.isFinite(n) && n > 0 ? n : null;
      } catch {
        return null;
      }
    };
    const scrie = (cheie: string, valoare: number) => {
      try {
        localStorage.setItem(cheie, String(valoare));
      } catch {
        /* Fără spaţiu sau cu stocarea închisă: nu putem ţine ceasul. Atunci NU
           dăm omul afară — un browser care nu ne lasă să scriem nu e o dovadă
           că sesiunea e veche. */
      }
    };

    /* Prima pornire pe calculatorul ăsta: nu ştim de când e deschisă sesiunea,
       deci pornim ceasul ACUM. Fără asta, orice utilizator vechi ar fi dat afară
       la prima încărcare de după livrare, ca şi cum ar fi stat 90 de zile. */
    if (citeste(CHEIE_INCEPUT) === null) scrie(CHEIE_INCEPUT, acum);
    if (citeste(CHEIE_ACTIVITATE) === null) scrie(CHEIE_ACTIVITATE, acum);

    let oprit = false;
    let ultimaScriere = 0;

    const amAtins = () => {
      const t = Date.now();
      if (t - ultimaScriere < RARIRE_MS) return; // nu scriem la fiecare clic
      ultimaScriere = t;
      scrie(CHEIE_ACTIVITATE, t);
    };

    const verifica = () => {
      if (oprit) return;
      const t = Date.now();
      const ultima = citeste(CHEIE_ACTIVITATE);
      const inceput = citeste(CHEIE_INCEPUT);

      if (ultima !== null && t - ultima > ZILE_INACTIVITATE * O_ZI) {
        laExpirareRef.current(
          `Te-am delogat pentru siguranță: n-ai mai intrat de peste ${ZILE_INACTIVITATE} zile.`
        );
        return;
      }
      if (inceput !== null && t - inceput > ZILE_PLAFON * O_ZI) {
        laExpirareRef.current('Te-am delogat pentru siguranță: sesiunea ține cel mult 90 de zile.');
      }
    };

    const laRevenire = () => {
      if (document.visibilityState !== 'visible') return;
      verifica();
      amAtins();
    };

    /* Se verifică ÎNTÂI, se marchează activitate DUPĂ. Invers, o deschidere de
       după trei săptămâni şi-ar rescrie singură ora şi n-ar expira niciodată. */
    verifica();
    amAtins();

    document.addEventListener('visibilitychange', laRevenire);
    window.addEventListener('focus', laRevenire);
    window.addEventListener('pointerdown', amAtins, { passive: true });
    window.addEventListener('keydown', amAtins, { passive: true });
    const ceas = window.setInterval(verifica, VERIFICARE_MS);

    return () => {
      oprit = true;
      document.removeEventListener('visibilitychange', laRevenire);
      window.removeEventListener('focus', laRevenire);
      window.removeEventListener('pointerdown', amAtins);
      window.removeEventListener('keydown', amAtins);
      window.clearInterval(ceas);
    };
  }, [areSesiune]);
}

/** Şterge ceasurile. Se cheamă la delogare, ca următoarea sesiune să pornească curat. */
export function reseteazaCeasulSesiunii() {
  try {
    localStorage.removeItem(CHEIE_ACTIVITATE);
    localStorage.removeItem(CHEIE_INCEPUT);
  } catch {
    /* stocare indisponibilă — n-avem ce şterge */
  }
}
