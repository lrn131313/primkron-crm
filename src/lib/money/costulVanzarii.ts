/**
 * Cât a costat mașina pe care s-a semnat contractul — în lei.
 *
 * # Cele două minciuni pe care le desface
 *
 * **1. `?? 0`.** Regula era scrisă de mână în cinci locuri din
 * `useReportData.ts`, toate în forma `c.cost_at_signing ?? c.car?.total_cost ??
 * 0`. Zero nu e un cost — e o necunoscută. Un contract fără niciun cost
 * raporta, prin acel zero, **întreg prețul de vânzare drept marjă**. Adică
 * exact vânzarea despre care se știe cel mai puțin apărea drept cea mai
 * profitabilă.
 *
 * Comparație: ai vândut ceva cu 20.000 și n-ai scris cât ai dat pe el.
 * Raportul spune „ai câștigat 20.000". Adevărul e „nu se știe".
 *
 * **2. Costul de AZI pe un contract de ieri.** `cost_at_signing` e poza costului
 * la semnare. Când lipsește (contracte de dinainte de 27 iul 2026), se cade pe
 * `cars.total_cost` — costul CURENT. Adică dacă dealerul mai adaugă mâine o
 * cheltuială pe mașina aia, marja unei vânzări încheiate acum trei luni se
 * schimbă retroactiv. Se păstrează, fiind singura cifră disponibilă pentru
 * contractele vechi, dar se marchează ca atare (`aproximat`) ca ecranul să poată
 * spune de unde vine.
 *
 * # De ce un singur loc
 *
 * În același fișier, un raport (`RAPO-Q12`, linia ~1490) filtra deja corect
 * contractele fără cost calculabil. Ceilalți patru nu. O regulă despre bani
 * scrisă de mai multe ori se desparte în timp, iar `tsc` vede peste tot doar
 * `number`.
 */

/** Ce trebuie știut despre un contract ca să i se afle costul. */
export interface ContractCuCost {
  /** `contracts.cost_at_signing` — poza costului la semnare, în LEI. */
  cost_at_signing: number | null;
  car?: { total_cost: number | null } | null;
}

export interface CostulVanzarii {
  /** Lei. `null` când nu se poate ști — atunci vânzarea iese din marjă. */
  ron: number | null;
  /**
   * `true` când cifra vine din costul CURENT al mașinii, nu din poza de la
   * semnare: se poate schimba dacă cineva editează mașina.
   */
  aproximat: boolean;
}

/**
 * Costul, cu proveniența lui.
 *
 * `null` înseamnă „nu se știe", nu „zero". Apelantul scoate rândul din marjă și
 * îl numără separat — un total incomplet declarat ca atare e util, unul
 * completat cu zerouri e o minciună care arată exact ca adevărul.
 */
export function costulVanzarii(contract: ContractCuCost): CostulVanzarii {
  if (eCost(contract.cost_at_signing)) {
    return { ron: contract.cost_at_signing, aproximat: false };
  }
  const curent = contract.car?.total_cost;
  if (eCost(curent)) return { ron: curent, aproximat: true };

  return { ron: null, aproximat: false };
}

/**
 * `true` doar pentru un cost care chiar s-a măsurat.
 *
 * **Zero înseamnă „nu se știe", nu „a fost gratis".** `cars.total_cost` e o
 * coloană GENERATĂ din `COALESCE(price_ron,0) + cele 16 cheltuieli`, deci o fișă
 * la care nimeni n-a completat nimic iese 0,00 — nu NULL. Măsurat: 29 din 101
 * mașini n-au preț de achiziție, iar toate arată `total_cost = 0`.
 *
 * O verificare doar pe `!= null` ar fi lăsat exact cazul obișnuit să treacă
 * drept cost real, iar marja ar fi ieșit egală cu tot prețul de vânzare — adică
 * fix minciuna pe care fișierul ăsta există s-o oprească.
 *
 * Aceeași regulă o aplică de mult `marjaSauNimic` din `useReportData.ts`
 * (`if (!(totalCostRon > 0)) return null`). Aici e scrisă o dată, pentru toți.
 */
function eCost(v: number | null | undefined): v is number {
  return v != null && Number.isFinite(v) && v > 0;
}
