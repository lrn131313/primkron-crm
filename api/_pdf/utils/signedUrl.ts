/**
 * Cât timp trăiește legătura către un PDF de document.
 *
 * # Ce e o „legătură semnată"
 *
 * PDF-urile stau într-o găleată privată: nu le poate citi nimeni direct.
 * Serverul fabrică, la cerere, o adresă care conține propria ei cheie. Cine
 * are adresa, are fișierul — fără cont, fără parolă, fără nicio verificare de
 * dealer. E o cheie de la ușă lăsată sub preș: perfect utilă cât ești în prag,
 * periculoasă cât timp rămâne acolo.
 *
 * # De ce 10 minute și nu 4 ore
 *
 * Aceeași chestie era semnată în două feluri, pe același fișier:
 *   - `api/generate-pdf.ts`, imediat după generare  → 4 ORE
 *   - `src/hooks/useServerPdf.ts`, la fiecare redeschidere → 10 minute
 *
 * Iar adresa dată de generare e folosită IMEDIAT, în aceeași respirație:
 * `useServerPdfGenerate` o pune direct în `newTab.location.href`
 * (`src/hooks/useServerPdf.ts:98`). Nimeni nu o păstrează. Cele 4 ore nu
 * cumpărau nimic — plăteau doar: documentul conține CNP-ul clientului, iar
 * adresa lui ajunge în istoricul browserului, de unde se poate copia într-o
 * conversație.
 *
 * 10 minute e cât îi trebuie unui om să deschidă și să salveze un PDF, și e
 * exact durata pe care o folosea deja cealaltă cale.
 *
 * ⚠️ Dacă schimbi valoarea aici, testul `durataLegaturiiSemnate` cade până
 * pui aceeași valoare și în `src/hooks/useServerPdf.ts`. Nu e o formalitate:
 * cele două fișiere nu se pot importa unul pe altul (funcțiile din `api/` nu
 * au voie să importe din `src/` — vezi limita de 12 funcții pe Vercel), deci
 * singurul lucru care le ține la fel e testul.
 */
export const CONTRACT_PDF_SIGNED_URL_TTL_SECONDS = 600;
