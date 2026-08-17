import { toast } from 'sonner';
import { mesajDeEroareDeLaBaza } from '@/lib/translateDbError';

/**
 * Arată omului tot ce a spus baza, nu doar prima propoziție.
 *
 * ## Ce se vedea
 *
 * Un singur rând, scris identic în zeci de locuri: se lua `message` de pe
 * eroare, se punea într-un anunț roșu, și restul se arunca. Ce se pierdea,
 * măsurat 17 aug 2026:
 *
 * 🟥 **Un dealer pe un plan fără modulul respectiv vedea pe ecran, în engleză,
 * `feature_not_in_plan`.** Douăzeci de funcții din bază ridică exact șirul ăsta.
 * Traducerea exista, scrisă și testată — `parseFeatureGateError`, care spune
 * „Această acțiune necesită planul Platinum" — și n-o chema nimeni. Un paznic
 * angajat, cu uniformă, care n-a fost pus niciodată de tură.
 *
 * 🟥 **`hint`-ul, adică sfatul.** Baza nu spune doar că nu merge, ci și ce să
 * faci: „Anulează factura — rămâne în evidență, cu numărul ei — sau emite un
 * storno." Rândul ăla nu ajungea niciodată pe ecran.
 *
 * ## De ce contează
 *
 * Un mesaj care spune doar „nu se poate" îl trimite pe om să caute, sau să sune.
 * Același mesaj cu sfatul lângă el îl lasă să-și rezolve singur treaba. Iar
 * `feature_not_in_plan` nu-i spune nici măcar că nu se poate — pare o defecțiune
 * a aplicației, nu o limită a abonamentului.
 *
 * ## Cum se folosește
 *
 * Se dă eroarea întreagă, nu `message`-ul ei, plus textul de rezervă. Textul
 * rămâne al fiecărui apelant — el știe ce încerca omul să facă.
 */
export function aratEroarea(error: unknown, deRezerva: string): void {
  const { titlu, descriere } = mesajDeEroareDeLaBaza(error, deRezerva);
  // Fără sfat, anunţul rămâne EXACT cum era înainte — un singur argument. Nu se
  // trimite un `undefined` de formă: ar schimba apelul pentru toată lumea (şi a
  // şi picat două probe care se uitau la el), fără să câştige nimic pe ecran.
  if (descriere) {
    toast.error(titlu, { description: descriere });
    return;
  }
  toast.error(titlu);
}
