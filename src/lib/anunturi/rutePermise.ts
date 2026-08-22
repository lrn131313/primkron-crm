/**
 * Unde are voie să ducă un anunţ din clopoţel.
 *
 * Lista asta trăia scrisă de mână, o singură dată, direct în expresia din
 * `NotificationItem.tsx`. Acum are DOI cititori: paza de la clic (care refuză
 * un link din afară) şi ecranul din care ownerul trimite anunţul (care îi
 * oferă rutele din care poate alege).
 *
 * Doi cititori, o singură listă — altfel ownerul ar putea alege din ecran o
 * rută pe care paza o taie la clic, iar dealerul ar apăsa şi nu s-ar întâmpla
 * NIMIC. E clasa de defect prinsă de şase ori în proiectul ăsta: două liste
 * scrise de mână care se despart în timp.
 */

/**
 * Toate prefixele de rută acceptate la clic. Ordinea nu contează.
 *
 * ⚠️ Nu se scurtează şi nu se lungeşte fără motiv: un anunţ vechi, salvat cu
 * un link scos de aici, devine tăcut — arată la fel, dar nu duce nicăieri.
 */
export const RUTE_PERMISE = [
  'dashboard',
  'calendar',
  'sarcini',
  'clienti',
  'pipeline',
  'test-drive',
  'vanzari',
  'facturi',
  'documente',
  'masini',
  'comparare',
  'alerte',
  'service',
  'rapoarte',
  'mesaje',
  'setari',
  'administrare',
] as const;

export type RutaPermisa = (typeof RUTE_PERMISE)[number];

/** Expresia de pază, construită DIN listă — nu scrisă a doua oară. */
export const TIPAR_RUTA_PERMISA = new RegExp(`^/(${RUTE_PERMISE.join('|')})(/|$|\\?)`);

/**
 * Ce i se oferă ownerului în ecranul de trimitere, cu numele pe româneşte.
 *
 * E o parte din lista de sus, nu toată: `administrare` e panoul PRIMKRON, unde
 * dealerul n-are ce căuta, iar `comparare` şi `mesaje` n-au pagină de listă la
 * care să duci pe cineva fără context. Rămân în paza de la clic (anunţurile
 * vechi n-au voie să amuţească), dar nu se pot ALEGE.
 */
export const RUTE_DE_OFERIT: ReadonlyArray<{ ruta: RutaPermisa; nume: string }> = [
  { ruta: 'dashboard', nume: 'Tablou de bord' },
  { ruta: 'masini', nume: 'Mașini' },
  { ruta: 'clienti', nume: 'Clienți' },
  { ruta: 'pipeline', nume: 'Pipeline' },
  { ruta: 'vanzari', nume: 'Vânzări' },
  { ruta: 'facturi', nume: 'Facturi' },
  { ruta: 'documente', nume: 'Documente' },
  { ruta: 'service', nume: 'Service' },
  { ruta: 'test-drive', nume: 'Test drive' },
  { ruta: 'sarcini', nume: 'Task-uri' },
  { ruta: 'calendar', nume: 'Calendar' },
  { ruta: 'alerte', nume: 'Alerte' },
  { ruta: 'rapoarte', nume: 'Rapoarte' },
  { ruta: 'setari', nume: 'Setări' },
];
