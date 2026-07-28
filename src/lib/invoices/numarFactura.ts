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

/**
 * Ce scrie pe ecran în locul unui număr care încă nu există.
 *
 * NU „Ciornă (fără număr)": pe acelaşi rând din listă există deja o coloană de
 * status ANAF care scrie „Ciornă", deci eticheta ar fi repetat cuvântul lângă
 * el însuşi. Şi ar fi fost şi inexactă pe rândurile unde statusul e „Anulată"
 * sau „Trimisă" dar numărul tot lipseşte.
 */
export const ETICHETA_FARA_NUMAR = 'Fără număr';

/**
 * Numărul aşa cum îl vede omul.
 *
 * Până acum modulul exporta doar PREDICATE — de validare şi de gating — iar
 * randarea numărului era peste tot `{invoice.invoice_number}` brut. Aşa a ajuns
 * lista de facturi să afişeze 17 rânduri de forma
 * `DRAFT-aa2a5d2a-2ba7-4870-9084-ef8c0fde9f74`, tăiate de `truncate` la
 * „DRAFT-aa2a5d2a-2b…", deci indistincte între ele; iar pagina de detaliu să se
 * contrazică singură: în titlu „Factura #DRAFT-aa2a…", lateral „numărul e
 * provizoriu".
 *
 * Substituentul nu e o informaţie utilă nimănui: `auto_generate_deal_drafts` îl
 * pune ca să satisfacă `NOT NULL`. Singurul lucru pe care îl comunică e chiar
 * absenţa numărului, deci asta se scrie.
 *
 * Regula e aceeaşi cu „zero pe bani = nesetat": o valoare tehnică pusă ca să
 * umple o coloană nu se tipăreşte ca dată reală.
 */
export function numarAfisat(numar: string | null | undefined): string {
  const curatat = (numar ?? '').trim();
  return areNumarFiscal(curatat) ? curatat : ETICHETA_FARA_NUMAR;
}
