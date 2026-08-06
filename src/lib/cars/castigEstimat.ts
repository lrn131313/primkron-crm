/**
 * Cât AR câștiga dealerul dacă ar vinde mașina azi, la prețul cerut.
 *
 * # De ce nu se numește „venit" sau „profit"
 *
 * Mașina nu s-a vândut. Nimeni n-a plătit nimic, nimic nu e sigur: poate sta în
 * parc încă șase luni, se poate vinde cu reducere, sau deloc. Un „profit" scris
 * pe o fișă de mașină nevândută arată exact ca unul realizat, iar dealerul îl
 * adună în cap la ce a încasat de fapt.
 *
 * Comparație: e prețul de pe eticheta din vitrină, nu banii din sertar.
 *
 * # De ce cursul face parte din răspuns
 *
 * Prețul cerut e în euro (`cars.list_price`), costurile sunt în lei
 * (`cars.total_cost`, coloană generată din `price_ron` + cele 16 cheltuieli).
 * Diferența dintre ele nu există fără un curs — iar cursul se schimbă în
 * fiecare dimineață, deci aceeași mașină „câștigă" altceva zilnic. Cifra e
 * onestă doar dacă spune la ce curs și din ce zi.
 *
 * Cursul NU se salvează nicăieri: nu e un fapt despre mașină, e o părere de azi.
 * Se îngheață abia când se întâmplă ceva real — o încasare
 * (`sale_payments.exchange_rate`) sau o factură (`invoices.exchange_rate_used`).
 *
 * # De ce lipsa se numește pe nume
 *
 * Măsurat pe 101 mașini: 16 fără preț de vânzare, 29 fără preț de achiziție. Un
 * calcul care le sare pur și simplu afișează „—" — exact ce afișează și un
 * câștig de zero. Dealerul nu poate deosebi „n-am completat" de „nu câștig
 * nimic". Aici lipsa se întoarce cu numele câmpului, ca ecranul să poată scrie
 * ce anume trebuie completat.
 */

/** Ce se poate spune despre banii unei mașini încă nevândute. */
export type CastigEstimat =
  /** Nu se poate calcula fiindcă cineva n-a completat câmpurile. */
  | { fel: 'lipsesc-date'; ceLipseste: string[] }
  /** Datele sunt întregi, dar cursul BNR nu e disponibil. */
  | { fel: 'fara-curs' }
  /** Se poate estima — cu cursul și ziua lui alături. */
  | { fel: 'estimare'; castigRon: number; curs: number; dataCursului: string | null };

export interface DateCastigEstimat {
  /** `cars.list_price` — prețul cerut, în EURO. */
  listPriceEur: number | null | undefined;
  /** `cars.price_ron` — cât a costat mașina, în LEI. */
  priceRon: number | null | undefined;
  /** `cars.total_cost` — achiziție + toate cheltuielile, în LEI (coloană generată). */
  totalCostRon: number | null | undefined;
  /** Lei pentru un euro. */
  curs: number | null | undefined;
  /** Ziua căreia îi aparține cursul, pentru eticheta de pe ecran. */
  dataCursului: string | null | undefined;
}

/** `true` doar pentru o cifră pozitivă reală — `NaN` și zero sunt „necompletat". */
function eCompletat(v: number | null | undefined): v is number {
  return v != null && Number.isFinite(v) && v > 0;
}

export function castigEstimatMasina(date: DateCastigEstimat): CastigEstimat {
  // Se citesc în variabile locale tocmai ca îngustarea de tip dată de
  // `eCompletat` să se păstreze până jos. Pe proprietăți, orice apel intermediar
  // ar putea, din punctul de vedere al compilatorului, să le schimbe — iar
  // atunci ar fi nevoie de un `as number`, adică exact de ascunderea unui null.
  const pret = date.listPriceEur;
  const achizitie = date.priceRon;
  const curs = date.curs;

  // Poarta e o singură condiție, ca îngustarea să treacă de ea pe amândouă
  // câmpurile; enumerarea lipsurilor se face înăuntru, unde chiar contează.
  if (!eCompletat(pret) || !eCompletat(achizitie)) {
    const ceLipseste: string[] = [];
    if (!eCompletat(pret)) ceLipseste.push('prețul de vânzare');
    if (!eCompletat(achizitie)) ceLipseste.push('prețul de achiziție');
    return { fel: 'lipsesc-date', ceLipseste };
  }

  if (!eCompletat(curs)) return { fel: 'fara-curs' };

  // Costul poate lipsi legitim (mașină fără nicio cheltuială peste prețul de
  // achiziție), deci zero e o valoare, nu o necunoscută.
  const pretInLei = pret * curs;
  const cost = eCompletat(date.totalCostRon) ? date.totalCostRon : 0;

  return {
    fel: 'estimare',
    castigRon: pretInLei - cost,
    curs: date.curs,
    dataCursului: date.dataCursului ?? null,
  };
}
