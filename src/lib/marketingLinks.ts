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
