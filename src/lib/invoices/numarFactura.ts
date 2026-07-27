/**
 * Ce e un număr de factură şi ce e doar un substituent.
 *
 * `auto_generate_deal_drafts` creează ciorna de factură cu
 * `'DRAFT-' || gen_random_uuid()`, iar un flux de test a lăsat în bază şi
 * `TEST-LIVE-<uuid>`. Amândouă sunt string-uri nevide, deci un `if
 * (!invoice.invoice_number)` trece pe lângă ele — exact aşa a ajuns o factură
 * cu numărul `DRAFT-aa2a5d2a-…` până la validatorul ANAF, care a respins-o cu
 * BR-02 / BR-RO-010.
 *
 * Tiparul ăsta ajunsese scris de mână în trei locuri: validatorul local, pagina
 * de detaliu şi RPC-ul `emite_factura`. Primele două trăiesc acum aici. Al
 * treilea e în SQL şi nu poate importa — dacă se schimbă unul, se schimbă
 * amândouă (`^(DRAFT|TEST-LIVE)-`).
 */

const NUMAR_PROVIZORIU = /^(DRAFT|TEST-LIVE)-/i;

/**
 * `true` pentru substituenţii generaţi automat — nu pentru un număr lipsă.
 * „Fără număr" şi „cu număr provizoriu" sunt stări diferite: prima e o factură
 * necompletată, a doua e o ciornă creată de sistem care aşteaptă emiterea.
 */
export function esteNumarProvizoriu(numar: string | null | undefined): boolean {
  return NUMAR_PROVIZORIU.test((numar ?? '').trim());
}

/**
 * `true` când factura ARE deja un număr din seria fiscală.
 *
 * Predicatul pozitiv există separat fiindcă întrebarea „trebuie emisă?" adună
 * cele două stări pe care validarea le desparte: numărul GOL și cel PROVIZORIU
 * au mesaje diferite (BR-02 vs BR-RO-010), dar amândouă înseamnă acelaşi lucru
 * pentru butonul de emitere — lipseşte numărul legal.
 *
 * Prima versiune a butonului folosea direct `esteNumarProvizoriu`, aşa că nu
 * apărea deloc pe factura cu numărul gol: singura din bază aflată exact în
 * starea aia rămânea fără nicio cale de a fi emisă din interfaţă. RPC-ul o
 * accepta; poarta din UI o refuza.
 */
export function areNumarFiscal(numar: string | null | undefined): boolean {
  const curatat = (numar ?? '').trim();
  return curatat !== '' && !esteNumarProvizoriu(curatat);
}
