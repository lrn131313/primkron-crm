/**
 * Adresele de pe site-ul de prezentare către care trimite aplicaţia.
 *
 * ## Ce s-a văzut
 *
 * Adresa paginii de preţuri era scrisă de mână în cinci locuri, toate
 * `https://primkron.ro/planuri`. Site-ul n-are pagina asta: `/planuri` dă
 * **404**, iar ruta adevărată e `/preturi` (măsurat pe 6 aug 2026).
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

/** Pagina de preţuri şi planuri. Verificată: 200. */
export const LINK_PRETURI = `${SITE}/preturi`;
