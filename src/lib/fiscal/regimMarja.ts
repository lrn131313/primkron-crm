/**
 * Regimul special de TVA la bunuri second-hand — „regimul marjei" (art. 312).
 *
 * # Ce e altfel
 *
 * La o vânzare obișnuită, TVA-ul se socotește din **tot prețul**. La o mașină
 * cumpărată de la o persoană fizică (sau de la un dealer care aplică și el
 * regimul), dealerul n-a putut deduce niciun TVA la cumpărare — deci statul îi
 * cere taxă doar pe **cât a câștigat**, nu pe cât a încasat.
 *
 * Comparație: la un anticariat, statul nu cere taxă pe toată cartea, ci pe
 * diferența dintre cât ai dat pe ea și cât ai luat.
 *
 * Concret, la o mașină cumpărată cu 100.000 lei și vândută cu 120.000 lei:
 *
 * | | Regim normal | Regimul marjei |
 * |---|---|---|
 * | Baza taxei | 99.174 lei | 16.529 lei |
 * | TVA de plată | 20.826 lei | **3.471 lei** |
 *
 * Diferența e de peste șase ori. Un dealer care bifează greșit plătește de șase
 * ori mai mult, sau — mai rău — de șase ori mai puțin decât datorează.
 *
 * # Cele trei reguli care se văd pe hârtie
 *
 * 1. **Taxa se scoate DIN marjă**, cu „cota recalculată": marja conține deja
 *    taxa, ca orice preț de raft. 21% devine 21/121.
 * 2. **Pe factură NU se scrie TVA separat** (art. 312 alin. 12). Clientul vede
 *    o singură sumă.
 * 3. **Factura trebuie să poarte mențiunea** „regimul marjei – bunuri
 *    second-hand". Fără ea, documentul nu spune sub ce regim s-a emis.
 *
 * # Marja negativă
 *
 * Când mașina se vinde în pierdere, nu se colectează TVA — nu se colectează
 * „minus TVA". Se întoarce marja ca atare, ca ecranul s-o poată arăta, dar taxa
 * e zero.
 *
 * # Ce cere ANAF în XML (măsurat, nu presupus)
 *
 * Întrebat direct validatorul public pe 4 aug 2026, cu o factură de marjă:
 *
 *   - categoria `E` **fără** motivul scutirii → respins, `BR-E-10`
 *   - aceeași, **cu** `<cbc:TaxExemptionReason>` → `{"stare":"ok"}`
 *
 * De aceea `MENTIUNE_MARJA` de mai jos ajunge și în XML, nu doar pe hârtie.
 */

/**
 * Textul cerut pe factură și în XML-ul e-Factura.
 *
 * 🟥 Formularea e cea DICTATĂ de owner pe 9 aug 2026, după ce a confirmat-o cu
 * contabilul: „pe facturile cu TVA la marjă, în zona de câmp TVA trebuie să
 * apară scris «Regim special conform art. 312 regimul marjei - bunuri
 * second-hand»". Aceeași formulare apare pe factura reală HTM 0230, emisă de
 * programul lor de contabilitate.
 *
 * Nu o rescrie „mai frumos": e text care se tipărește pe un act fiscal, iar
 * potrivirea cu ce emite contabilul contează mai mult decât stilul.
 *
 * Probat pe validatorul public ANAF (9 aug 2026): textul nou → `ok`; fără
 * niciun motiv → respins `BR-E-10`. Deci proba chiar poate pica.
 */
export const MENTIUNE_MARJA = 'Regim special conform art. 312 regimul marjei - bunuri second-hand';

/**
 * Menţiunea pentru o firmă NEÎNREGISTRATĂ în scopuri de TVA — regimul special
 * de scutire pentru întreprinderi mici.
 *
 * Art. 310 alin. (10) lit. b) din Codul fiscal: cine e în regimul ăsta n-are
 * VOIE să înscrie TVA pe factură. Art. 319 alin. (20) lit. l) cere în schimb o
 * menţiune din care să reiasă scutirea.
 *
 * 🟥 Textul trebuie să fie IDENTIC cu cel scris de `regimul_de_tva_al_facturii`
 * în bază — Postgres nu poate importa din TypeScript. Paza:
 * `fiscal/__tests__/mentiuneaMarjeiEUnaSingura.test.ts`.
 *
 * Probat pe validatorul PUBLIC al ANAF (18 aug 2026), pe o factură de la o
 * firmă neplătitoare: categoria `E` cu textul ăsta → `{"stare":"ok"}`. Aceeaşi
 * factură fără niciun motiv → respinsă, `BR-E-10`, deci proba poate chiar pica.
 *
 * ⚠️ Recomandarea care circulă — categoria `O` cu `VATEX-EU-O` — a fost probată
 * şi RESPINSĂ: `BR-O-02` (categoria `O` interzice identificatorul de TVA al
 * vânzătorului), `BR-O-05` (interzice procentul pe linie), iar scoţând
 * `PartyTaxScheme` dispare CUI-ul vânzătorului cu totul → `ERRIdentif: Nu a
 * fost identificat cui vanzator`. Nu se schimbă categoria fără să se mute
 * întâi CUI-ul în `PartyLegalEntity`.
 */
export const MENTIUNE_NEPLATITOR = 'Neplătitor de TVA conform art. 310 din Codul fiscal';

/** Motivul scutirii pentru facturile cu TVA 0 care NU sunt în regim de marjă. */
export const MENTIUNE_SCUTIT = 'Operațiune scutită de TVA';

export type TvaLaMarja =
  /** Mașina nu e în regim de marjă — se aplică regulile obișnuite. */
  | { fel: 'regim-normal' }
  /**
   * E bifată marja, dar nu se știe cât a costat mașina. Marja nu se poate
   * calcula, iar a presupune zero ar declara toată suma drept câștig — adică
   * taxă de șase ori prea mare.
   */
  | { fel: 'lipseste-pretul-achizitie' }
  /** S-a vândut în pierdere: nu se colectează taxă. */
  | { fel: 'marja-negativa'; marjaRon: number }
  /** Se colectează taxă doar pe diferență. */
  | { fel: 'marja'; marjaRon: number; tvaRon: number; cota: number };

export interface DateRegimMarja {
  /** `cars.tva_la_marja` — bifa de pe fișa mașinii. */
  laMarja: boolean | null | undefined;
  /** Prețul de vânzare adus în LEI. */
  pretVanzareRon: number | null | undefined;
  /** `cars.price_ron` — cât a costat mașina, în LEI. */
  pretAchizitieRon: number | null | undefined;
  /** Cota standard în vigoare la data facturii. */
  cota: number;
}

function laBani(x: number): number {
  return Math.round(x * 100) / 100;
}

export function tvaLaMarja(date: DateRegimMarja): TvaLaMarja {
  if (date.laMarja !== true) return { fel: 'regim-normal' };

  const vanzare = date.pretVanzareRon;
  const achizitie = date.pretAchizitieRon;

  // Zero nu e un preț de achiziție — e o fișă necompletată. Aceeași regulă ca
  // în `lib/money/costulVanzarii`, din același motiv: `cars.price_ron` lipsă
  // înseamnă „nu se știe", iar aici diferența costă bani reali.
  if (
    vanzare == null ||
    !Number.isFinite(vanzare) ||
    achizitie == null ||
    !Number.isFinite(achizitie) ||
    achizitie <= 0
  ) {
    return { fel: 'lipseste-pretul-achizitie' };
  }

  const marjaRon = laBani(vanzare - achizitie);
  if (marjaRon <= 0) return { fel: 'marja-negativa', marjaRon };

  // Cota RECALCULATĂ: marja conține deja taxa, ca orice preț de raft.
  const tvaRon = laBani((marjaRon * date.cota) / (100 + date.cota));
  return { fel: 'marja', marjaRon, tvaRon, cota: date.cota };
}
