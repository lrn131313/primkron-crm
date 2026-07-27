/**
 * Când o mașină ARE preț de vânzare şi când doar pare că are.
 *
 * `cars.list_price` e nullable, dar are `DEFAULT 0` — vezi migrarea
 * `20260209230000_make_list_price_optional.sql`, care a scos `NOT NULL` şi a
 * rescris `validate_car_price` ca să accepte explicit „0 sau NULL". Decizia de
 * produs e deci luată de mult: **prețul e opțional, iar zero înseamnă
 * „nesetat", nu „gratis"**.
 *
 * Codul n-a urmat-o uniform. Măsurat pe cele 82 de mașini din bază, 16 au
 * `list_price = 0` (15 dintr-un singur dealer), iar aceeaşi regulă era rescrisă
 * de mână în trei variante diferite:
 *   - corect (`!= null && > 0`): KPI-urile din detaliu, fila clientului;
 *   - pe jumătate (`!= null`): pagina publică — zero trecea de gardă;
 *   - deloc: lista, grila, cardurile mobile, sheet-ul, fila financiară.
 *
 * Ultimele două categorii tipăreau „0 €". Cea mai urâtă instanţă era pagina
 * publică `/masina/:token`, unde suma ajunge la cumpărător într-un badge
 * portocaliu: „0 EUR" pe o maşină de vânzare.
 *
 * Pentru textul formatat, regula asta trăieşte deja în `formatPrice` sub
 * `zeroCaLiniuta` şi întoarce `'—'`. Predicatul de aici e pentru locurile care
 * decid dacă să randeze ceva — un badge gol cu „—" n-ar avea sens. Testul
 * `pretVanzare.test.ts` verifică faptul că cele două mecanisme spun exact
 * acelaşi lucru, ca să nu se depărteze în timp.
 */

/**
 * `true` doar când suma e o cifră pozitivă reală.
 *
 * Nu foloseşte `!pret`, deşi ar da acelaşi rezultat azi: intenţia e „lipseşte
 * sau e zero", nu „e falsy", iar `NaN` (dintr-un `Number('')` scăpat printr-un
 * formular) trebuie tratat tot ca lipsă.
 *
 * Întoarce `pret is number`, nu `boolean`, dintr-un motiv practic: gărzile pe
 * care le înlocuieşte erau `!= null`, iar TypeScript îngusta tipul prin ele. Un
 * predicat obişnuit ar fi rupt îngustarea şi ar fi împins consumatorii spre
 * `?.` sau `!` ca să treacă de compilator — adică exact spre ascunderea unui
 * null în loc de tratarea lui.
 */
export function arePretDeVanzare(pret: number | null | undefined): pret is number {
  return pret != null && Number.isFinite(pret) && pret > 0;
}
