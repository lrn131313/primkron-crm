/**
 * Singurul loc din TypeScript care răspunde la „data asta cum stă".
 *
 * ## De ce există
 *
 * Erau patru ceasuri în aplicație. Aceeași mașină — VW Tiguan, cu ITP-ul pe 16
 * august — apărea roșie pe etichetă, portocalie pe tabloul de bord și numărată
 * ca expirată în cardurile de sus. Trei ecrane, trei verdicte, aceeași zi.
 *
 * ## Care e ceasul adevărat
 *
 * Ceasul adevărat e în BAZĂ: vederea `v_alerte_itp_rca` calculează `stare` și
 * `zile_ramase` cu `(now() at time zone 'Europe/Bucharest')::date`. Ecranul de
 * alerte le primește gata făcute și nu socotește nimic.
 *
 * Ajutorul ăsta e pentru locurile care NU citesc vederea: eticheta de pe fișa
 * mașinii și filtrele din Stoc, care au doar data brută. De aceea trebuie să
 * dea EXACT același răspuns ca regula SQL.
 *
 * ## De ce nu `new Date()` și nu `toISOString()`
 *
 * `toISOString()` dă ziua de la Greenwich. `new Date()` dă fusul laptopului —
 * al unui patron plecat în Spania, al unui calculator pus pe UTC, al unuia
 * intrat prin VPN. O zi de expirare ITP e o zi din calendarul ROMÂNESC,
 * oriunde ar sta omul.
 */

/** De la câte zile înainte de expirare se face gălăgie. Un singur număr. */
export const ZILE_PRAG_ALERTA = 30;

export type StareDocument = 'expirat' | 'expira_curand' | 'in_regula';

export interface StareaUneiDate {
  stare: StareDocument;
  zileRamase: number;
}

/**
 * Ce zi e azi, în România, ca `yyyy-MM-dd`.
 *
 * `en-CA` fiindcă e singura limbă care scrie datele exact în forma asta — un
 * truc, dar unul stabil și fără bibliotecă. Ora de vară e tratată de sistem.
 */
export function ziuaDeAzi(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Câte zile de calendar sunt între două zile scrise `yyyy-MM-dd`.
 *
 * Se socotește pe amiaza zilei, în ora Greenwich, ca să nu poată o schimbare
 * de oră (vara/iarna) să mute rezultatul cu o zi.
 *
 * Exportată fiindcă și vechimea unei mașini în stoc se numără la fel — în zile
 * de calendar, nu în bucăți de 24 de ore de la un moment la altul. Cu
 * scăderea de milisecunde, o mașină facturată acum zece zile arăta „9 zile"
 * până la ora 3 dimineața.
 */
export function zileDeCalendarIntre(deLa: string, panaLa: string): number {
  const a = Date.UTC(
    Number(deLa.slice(0, 4)),
    Number(deLa.slice(5, 7)) - 1,
    Number(deLa.slice(8, 10))
  );
  const b = Date.UTC(
    Number(panaLa.slice(0, 4)),
    Number(panaLa.slice(5, 7)) - 1,
    Number(panaLa.slice(8, 10))
  );
  return Math.round((b - a) / 86_400_000);
}

const FORMA_UNEI_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Ce zi ROMÂNEASCĂ e „momentul ăsta", scrisă `yyyy-MM-dd`.
 *
 * Baza ţine două feluri de timp, iar ele nu se traduc la fel:
 *
 * - o coloană `date` (ex. `invoice_date`) e **deja** o zi din calendar. Se
 *   întoarce ca atare. Trecută printr-un fus orar s-ar muta degeaba: `new
 *   Date('2026-07-16')` înseamnă miezul nopţii la Greenwich, care în America
 *   e încă 15 iulie.
 * - o coloană `timestamptz` (ex. `sold_at`) e un **moment**. Ăsta chiar
 *   trebuie aşezat pe calendarul românesc, altfel o vânzare făcută la 01:00
 *   noaptea la Bucureşti se socoteşte pe ziua de ieri.
 *
 * Întoarce `null` pentru ce nu e nici una, nici alta.
 */
export function ziuaRomaneasca(moment: string | null | undefined): string | null {
  const brut = moment?.trim();
  if (!brut) return null;

  // Zi de calendar curată — se ia aşa cum e.
  if (FORMA_UNEI_DATE.test(brut)) return brut;

  const clipa = new Date(brut);
  if (Number.isNaN(clipa.getTime())) return null;

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(clipa);
}

/**
 * Câte zile stă maşina în stoc, de la factură până azi.
 *
 * Perechea din bază e `public.vechime_zile(cars)` — aceeaşi regulă, acelaşi
 * rezultat: zile de calendar româneşti, negativul turtit la 0 (o factură cu
 * dată în viitor e o greşeală de tastare, dar maşina chiar e în curte azi).
 */
export function zileInStoc(dataFacturii: string | null | undefined): number | null {
  const ziua = ziuaRomaneasca(dataFacturii);
  if (!ziua) return null;
  return Math.max(0, zileDeCalendarIntre(ziua, ziuaDeAzi()));
}

/**
 * Starea unui document, după data lui de expirare.
 *
 * Întoarce `null` când nu există dată — fără dată nu există alertă, și nu
 * inventăm una.
 */
export function stareaDocumentului(dataExpirare: string | null): StareaUneiDate | null {
  const data = dataExpirare?.trim();
  if (!data) return null;

  const doarZiua = data.slice(0, 10);
  if (!FORMA_UNEI_DATE.test(doarZiua)) return null;
  if (Number.isNaN(Date.parse(doarZiua))) return null;

  const zileRamase = zileDeCalendarIntre(ziuaDeAzi(), doarZiua);

  if (zileRamase < 0) return { stare: 'expirat', zileRamase };
  if (zileRamase <= ZILE_PRAG_ALERTA) return { stare: 'expira_curand', zileRamase };
  return { stare: 'in_regula', zileRamase };
}
