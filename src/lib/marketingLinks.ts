/**
 * Adresele de pe site-ul de prezentare către care trimite aplicaţia.
 *
 * ## Ce s-a văzut
 *
 * Adresa paginii de planuri era scrisă de mână în cinci locuri, şi toate
 * arătau spre o pagină care nu exista — **404** (măsurat 6 aug 2026).
 *
 * Cine dădea peste ea: exact omul care voia să plătească. Cele cinci linkuri
 * stau pe ecranul „nu ai abonament", pe cel de abonament expirat şi pe banda de
 * avertizare — adică fix pe drumul dintre un dealer blocat şi banii lui. Un zid
 * la capătul singurului drum pe care îl lăsam deschis.
 *
 * ## De ce un fişier, nu cinci şiruri reparate
 *
 * Cinci copii ale aceleiaşi adrese s-au stricat toate odată, fiindcă nimic nu
 * le lega. Aici se schimbă într-un loc. `tsc` nu prinde un şir greşit, dar
 * prinde un nume greşit.
 *
 * 🟥 Rutele site-ului sunt în ROMÂNĂ, ca şi ale aplicaţiei. Când adaugi una,
 * verific-o întâi cu adevărat deschisă în browser — nu ghici după cum sună.
 */

const SITE = 'https://primkron.ro';

/**
 * Pagina de planuri.
 *
 * 🟥 S-a numit `/preturi` până la 8 aug 2026, când ownerul a redenumit-o
 * `/planuri` (şi în meniul site-ului). Site-ul păstrează o redirecţionare
 * permanentă de la vechea adresă, deci linkurile deja trimise nu se rup — dar
 * de aici încolo se scrie cea nouă, ca omul să nu vadă un ocol în bara de
 * adrese fix când vrea să plătească.
 */
export const LINK_PRETURI = `${SITE}/planuri`;

/**
 * Contul dealerului de pe site-ul de prezentare.
 *
 * Acolo îşi vede facturile de abonament, datele de facturare şi — din ziua 14
 * fără abonament — arhiva datelor. Nu în CRM: când arhiva chiar contează, omul
 * n-are cum să intre în CRM, fiindcă tocmai accesul e ce i-a expirat.
 *
 * Ruta e probată în `src/app/cont/page.tsx` din repo-ul site-ului.
 */
export const LINK_CONT = `${SITE}/cont`;

/**
 * Planurile au DOUĂ nume, şi nu se potrivesc.
 *
 * În bază codurile sunt `basic|premium|enterprise`; pe site, în adrese şi în
 * preţuri, sunt `silver|gold|platinum`. Traducerea trăia până acum doar în
 * funcţia `sync_subscription_from_site` din bază — deci aplicaţia n-avea cum să
 * construiască un link de plată fără să ghicească.
 */
const PLAN_CRM_LA_SITE: Record<string, string> = {
  basic: 'silver',
  premium: 'gold',
  enterprise: 'platinum',
};

/**
 * Linkul care duce DIRECT la plata planului pe care îl avea dealerul.
 *
 * Un dealer căruia i-a expirat abonamentul ştie deja ce plan vrea — pe ăla îl
 * avea ieri. Trimiţându-l în lista de planuri îl punem să aleagă din nou, adică
 * îi mai punem un pas fix acolo unde vrem cel mai puţine.
 *
 * Fără un cod de plan cunoscut, cade pe lista de planuri: mai bine o alegere în
 * plus decât un link către un plan greşit.
 */
export function linkPlata(planCodCrm: string | null | undefined): string {
  const cheieSite = planCodCrm ? PLAN_CRM_LA_SITE[planCodCrm] : undefined;
  return cheieSite ? `${SITE}/plata?plan=${cheieSite}` : LINK_PRETURI;
}
