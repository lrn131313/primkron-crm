/**
 * Preîncărcarea paginilor din meniu — codul se aduce cât timp mouse-ul e pe drum.
 *
 * ## Ce se vedea
 *
 * Owner, 14 aug 2026: „în CRM, când schimb dintr-un modul în altul, se schimbă
 * greu din meniul sidebar."
 *
 * Măsurat pe 15 aug 2026, pe **build real** (`vite build` + `vite preview`, NU
 * serverul de dezvoltare) cu reţea „Fast 4G" şi memoria browserului goală:
 *
 * | Apeşi pe | Cât dura până apărea ceva |
 * |---|---|
 * | Stoc (prima trecere) | **1747 ms** |
 * | Clienți (după) | 220 ms |
 * | Rapoarte (după) | 212 ms |
 *
 * Prima e cea care doare: aproape două secunde de ecran gol. Următoarele sunt
 * repezi fiindcă apucaseră să vină bucăţile comune.
 *
 * ## De ce
 *
 * Fiecare modul e împachetat separat, ca să nu se aducă tot programul la prima
 * deschidere. Bun pentru pornire — dar înseamnă că, la prima apăsare pe un
 * modul, browserul trebuie să CEARĂ acel pachet şi să-l aştepte. Comparaţie: e
 * ca şi cum ai comanda cartea abia când te aşezi s-o citeşti.
 *
 * ## Ce face fişierul ăsta
 *
 * Ţine, într-un singur loc, „cum se aduce" fiecare pagină din meniu. Meniul îl
 * cheamă când treci cu mouse-ul peste o intrare (sau când o atingi pe telefon,
 * sau când ajungi la ea cu Tab). Între clipa în care mouse-ul intră pe buton şi
 * clipa apăsării trec de obicei câteva sute de milisecunde — exact cât trebuie
 * ca pachetul să fie deja acolo când apeşi.
 *
 * 🟥 Adresele de aici trebuie să fie ACELEAŞI module ca în `DealerRoutes.tsx`,
 * literă cu literă. Aceeaşi adresă de fişier = acelaşi pachet la împachetare,
 * deci preîncărcarea chiar umple sertarul din care mănâncă pagina. Dacă cineva
 * mută o pagină şi uită să schimbe aici, testul din `__tests__` cade: el
 * verifică fiecare intrare de meniu are un import şi că fişierul chiar există.
 */

/** Ce se aduce pentru fiecare adresă din meniul din stânga. */
export const PAGINI_DE_PREINCARCAT: Record<string, () => Promise<unknown>> = {
  '/dashboard': () => import('@/pages/Dashboard'),
  '/calendar': () => import('@/pages/calendar/CalendarTestIndex'),
  '/sarcini': () => import('@/pages/tasks/TasksIndex'),
  '/mesaje': () => import('@/pages/messages/MessagesPage'),
  '/clienti': () => import('@/pages/customers/CustomersIndex'),
  '/pipeline': () => import('@/pages/pipeline/PipelineIndex'),
  '/test-drive': () => import('@/features/test-drives/pages/TestDrivesIndex'),
  '/vanzari': () => import('@/pages/sales/SalesIndex'),
  '/facturi': () => import('@/pages/invoices/InvoicesPage'),
  '/documente': () => import('@/pages/contracts/DocumentsIndex'),
  '/masini': () => import('@/pages/cars/CarsIndex'),
  '/comparare': () => import('@/pages/compare/CompareIndex'),
  '/alerte': () => import('@/pages/alerts/AlertsIndex'),
  '/service': () => import('@/pages/service/ServiceIndex'),
  '/rapoarte': () => import('@/pages/reports/ReportsIndex'),
};

/**
 * Ce s-a cerut deja. Fără asta, fiecare plimbare a mouse-ului peste meniu ar
 * porni încă o cerere — browserul le-ar servi din memorie, dar tot ar face
 * treabă degeaba la fiecare mişcare.
 */
const dejaCerute = new Set<string>();

/**
 * Adu codul paginii, dacă nu e deja adus.
 *
 * Nu aruncă niciodată. Preîncărcarea e un bonus: dacă reţeaua pică exact
 * atunci, apăsarea pe buton o cere din nou, pe calea obişnuită. O eroare aici
 * n-are voie să strice meniul.
 *
 * Se scoate din listă la eşec, ca o a doua trecere cu mouse-ul să mai încerce.
 */
export function preincarcaPagina(cale: string): void {
  if (dejaCerute.has(cale)) return;
  const adu = PAGINI_DE_PREINCARCAT[cale];
  if (!adu) return;
  dejaCerute.add(cale);
  adu().catch(() => {
    dejaCerute.delete(cale);
  });
}
