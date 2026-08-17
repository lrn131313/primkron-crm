/**
 * Ce e o defecțiune și ce e doar un răspuns.
 *
 * 🟥 Măsurat 17 aug 2026: ștergi un test drive din pagina lui și primești DOUĂ
 * anunțuri deodată — „Test drive șters" (verde) și „Eroare la încărcarea
 * datelor." (roșu). Al doilea e o minciună: nu s-a stricat nimic.
 *
 * Ce se întâmplă: pagina de detaliu e încă pe ecran când se golesc cache-urile,
 * așa că mai cere o dată rândul tocmai șters. Serverul răspunde „nu există",
 * plasa globală din `App.tsx` prinde răspunsul ca pe o eroare și îl strigă. Abia
 * apoi se face navigarea înapoi la listă.
 *
 * Comparație: ai aruncat o hârtie la coș, iar secretara te anunță panicată că
 * hârtia nu mai e pe birou. Da. De asta ai aruncat-o.
 *
 * Paguba nu e doar zgomot: omul care vede o eroare roșie imediat după o ștergere
 * nu mai știe dacă ștergerea a mers. Iar dacă se obișnuiește să le ignore, n-o să
 * creadă nici eroarea adevărată, când o să apară.
 */

/**
 * Codul cu care PostgREST spune „interogarea ta cerea exact un rând și n-am
 * găsit niciunul". Apare la fiecare `.single()` pe un rând care nu mai e.
 *
 * Nu e scris de mână de noi: e codul din răspunsul serverului, folosit deja în
 * șase locuri din aplicație pentru exact același înțeles (`useCarMutations`,
 * `useDealershipSettings`, `AuthProvider` ș.a.).
 */
export const COD_NICIUN_RAND = 'PGRST116';

/**
 * `true` dacă eroarea înseamnă doar „rândul nu mai există".
 *
 * Primește `unknown` fiindcă asta primește și plasa de erori: o eroare de rețea
 * e un `Error`, una de la Supabase e un obiect simplu cu `code`, iar de la o
 * bibliotecă poate veni orice. Se verifică pe rând, fără să se mintă
 * verificatorul de tipuri cu vreun `as`.
 */
export function randulNuMaiExista(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'code' in error && error.code === COD_NICIUN_RAND
  );
}
