/**
 * Regula „o programare de test drive, un singur acord viu".
 *
 * ## Ce se vedea
 *
 * Acordul de test drive (hârtia pe care clientul o semnează înainte să plece cu
 * mașina) se putea tipări din client + mașină, fără nicio programare în spate.
 * Puteai scoate şi trei acorduri vii pe aceeaşi programare, fiecare cu alt
 * traseu şi alţi kilometri — şi niciunul nu ştia de celelalte.
 *
 * Ownerul, 22 aug 2026: *„Trebuie să te notifice că există un acord test drive
 * deja şi acela trebuie reziliat/anulat pentru a putea genera altul. Deci nu
 * poţi genera un acord dacă ai deja unul. Şi nu poţi genera acord test drive
 * fără să ai intrare de test drive."*
 *
 * ## Unde trăieşte regula
 *
 * În BAZĂ, nu în formular — un formular e o sugestie pentru cine intră pe uşa
 * din faţă. Migrarea `20260822020854_acordul_de_test_drive_are_o_intrare`:
 *
 *   - `contracts.test_drive_id` → `test_drives(id) on delete restrict`
 *   - `uq_un_acord_viu_pe_test_drive` — index UNIC cu predicat:
 *       `test_drive_id is not null and deleted_at is null
 *        and status not in ('cancelled','reziliat')`
 *   - `contracts_acordul_nou_are_programare` — CHECK pe hârtiile NOI
 *
 * Lista de mai jos e OGLINDA predicatului. Dacă cele două se despart, ecranul
 * arată ca liber un loc pe care baza îl refuză (sau invers, ascunde o
 * programare care de fapt se poate folosi). De asta există şi proba de
 * potrivire: `__tests__/acordTestDrive.test.ts` citeşte migrarea şi compară.
 */

/**
 * Stările în care un acord NU mai ţine locul ocupat.
 *
 * Comparaţie: o rezervare anulată la restaurant nu mai ţine masa. Acordul
 * anulat sau reziliat e exact aşa — a existat, dar nu mai apără nimic, deci
 * programarea poate primi altul.
 */
export const STARI_ACORD_STINS = ['cancelled', 'reziliat'] as const;

/**
 * Aceeaşi listă, în forma pe care o cere PostgREST la `.not('status','in', …)`.
 * Se compune din constanta de mai sus, ca să nu existe două liste de întreţinut.
 */
export const FILTRU_ACORD_STINS = `(${STARI_ACORD_STINS.join(',')})`;

/** Tipul de document care ESTE acordul de test drive. */
export const TIP_ACORD_TEST_DRIVE = 'test_drive';
