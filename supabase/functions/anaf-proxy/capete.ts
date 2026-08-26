/**
 * Spre ce ANAF pleacă cererea: cel de test sau cel REAL.
 *
 * ## De ce trăiește separat
 *
 * Alegerea era scrisă de mână în ZECE locuri din `index.ts`
 * (`creds.testMode ? TEST : PROD`). Zece locuri înseamnă zece șanse să uiți
 * unul — iar greșeala nu se vede la rulare: cererea pleacă frumos, primește
 * răspuns frumos, doar că a intrat în evidența fiscală a unei firme.
 *
 * S-a și întâmplat: pe 27 aug 2026 o firmă de probă (`Test Dealership SRL`, CUI
 * inventat `RO12345678`) avea modul de test oprit și apucase să trimită o
 * factură. Nimic n-o oprea, fiindcă pe decizia asta nu era nicio probă.
 *
 * Aici e un modul fără niciun import, ca să poată fi probat cu vitest — același
 * tipar ca `arhiva.ts` de la arhiva dealerului.
 */

const EFACTURA_PROD = 'https://api.anaf.ro/prod/FCTEL/rest';
const EFACTURA_TEST = 'https://api.anaf.ro/test/FCTEL/rest';
const ETRANSPORT_PROD = 'https://api.anaf.ro/prod/ETRANSPORT/ws/v1';

/* ⚠️ `webserviceapl.anaf.ro` NU apare nicăieri aici, dinadins. Ăla e profilul
   mTLS: serverul cere certificat de client în handshake, deci un
   `Authorization: Bearer` nu ajunge niciodată la aplicație — conexiunea pică la
   TLS, cu o eroare care nu spune de ce. Măsurat: `openssl` arată
   CertificateRequest pe webserviceapl și NU pe api.anaf.ro; un POST cu Bearer
   dă „000" (fără răspuns) pe primul și 401 pe al doilea. Profilul OAuth2 — cel
   folosit aici — stă pe api.anaf.ro. */
const ETRANSPORT_TEST = 'https://api.anaf.ro/test/ETRANSPORT/ws/v1';

export type ServiciuAnaf = 'efactura' | 'etransport';

/**
 * Necunoscutul înseamnă TEST.
 *
 * 🟥 Spre ANAF-ul real se pleacă DOAR când cineva a spus răspicat `false`. Un
 * rând fără setare, o firmă nou-născută, o coloană goală — toate merg spre test.
 * Ordinea asta a implicitului e singurul lucru care stă între o probă și o
 * factură intrată în evidența fiscală a cuiva.
 */
export function eModTest(spvTestMode: boolean | null | undefined): boolean {
  return spvTestMode ?? true;
}

/** Capătul ANAF pentru serviciul cerut. */
export function capatulAnaf(testMode: boolean, serviciu: ServiciuAnaf): string {
  if (serviciu === 'etransport') {
    return testMode ? ETRANSPORT_TEST : ETRANSPORT_PROD;
  }
  return testMode ? EFACTURA_TEST : EFACTURA_PROD;
}
