import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Întâi stornul avansului, apoi factura finală.
 *
 * # Ce se poate vedea, dacă paza cade
 *
 * Clientul primeşte DOUĂ facturi pentru aceiaşi bani: una de avans, de 12.100
 * lei, rămasă în picioare, plus factura finală pe toată valoarea maşinii. Pe
 * hârtie datorează de două ori avansul.
 *
 * # De ce se poate întâmpla
 *
 * Owner a ales două butoane separate — „Emite storno" şi „Emite factura" — ca
 * să aibă control (9 aug 2026). Preţul controlului e că primul pas se poate
 * uita. Varianta cu un singur buton n-ar fi avut problema asta, dar nici
 * controlul.
 *
 * # Cele două straturi, şi de ce nu ajunge unul
 *
 * **Paza** stă în BAZĂ, pe `emite_factura`. Un avertisment pe ecran se ocoleşte
 * reîncărcând pagina; o gardă în bază, nu. Şi contează dublu, fiindcă
 * `emite_factura` taie un număr fiscal REAL din serie — o greşeală prinsă după
 * nu se mai şterge, se stornează.
 *
 * **Explicaţia** stă pe ecran: butonul se stinge şi scrie de ce, ca omul să nu
 * apese şi să primească o eroare din bază. Ca un bilet lipit pe o uşă care e
 * încuiată oricum.
 *
 * # De ce testul citeşte fişiere ca text
 *
 * Ce se verifică e o LEGĂTURĂ între trei locuri — regula scrisă în TypeScript,
 * firul din pagină, şi aceeaşi regulă în SQL. `tsc` nu vede niciuna dintre
 * legături, iar SQL-ul nu intră deloc în el.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf-8');

const PAGINA = citeste('src/pages/invoices/InvoiceDetailPage.tsx');
const HOOK = citeste('src/hooks/useAvansurileVanzarii.ts');
const MIGRARE = citeste(
  'supabase/migrations/20260809185000_paza_avansului_vine_dupa_protectia_la_dublu_clic.sql'
);

describe('pe ecran', () => {
  it('butonul „Emite factura" se stinge cât timp un avans e nestornat', () => {
    expect(PAGINA).toMatch(/verdictAvans\s*=\s*poateEmiteFacturaFinala\(/);
    expect(PAGINA).toMatch(/poateEmite[\s\S]{0,500}verdictAvans\.sePoate/);
  });

  it('şi scrie motivul, nu doar stinge butonul', () => {
    // Un buton stins fără explicaţie trimite omul la telefon, nu la storno.
    expect(PAGINA).toMatch(/!verdictAvans\.sePoate[\s\S]{0,300}verdictAvans\.motiv/);
  });

  it('întreabă doar pe factura finală a unui dosar — nu pe orice factură', () => {
    expect(PAGINA).toMatch(
      /useAvansurileVanzarii\(\s*invoice\?\.invoice_type === 'standard' \? invoice\.sale_id : null/
    );
  });
});

describe('ecranul şi baza citesc aceeaşi regulă', () => {
  it('ambele sar peste ciornele de avans', () => {
    // Un avans fără număr din serie n-a plecat nicăieri: n-are ce dubla.
    expect(HOOK).toMatch(/DRAFT\|TEST-LIVE/);
    expect(MIGRARE).toMatch(/DRAFT\|TEST-LIVE/);
  });

  it('ambele socotesc „stornat" ca un storno nesters care arată spre avans', () => {
    expect(HOOK).toContain('original_invoice_id');
    expect(HOOK).toMatch(/invoice_type[^\n]*storno/);
    expect(HOOK).toMatch(/is\('deleted_at', null\)/);

    expect(MIGRARE).toContain('s.original_invoice_id = a.id');
    expect(MIGRARE).toContain("s.invoice_type = 'storno'");
    expect(MIGRARE).toContain('s.deleted_at IS NULL');
  });
});

describe('în bază', () => {
  it('paza se lipeşte DUPĂ protecţia la dublu-clic, nu înainte', () => {
    // Altfel o factură deja emisă ar primi sfatul greşit: „stornează întâi
    // avansul", când răspunsul adevărat e „are deja numărul X".
    //
    // Ordinea din FIŞIER nu spune nimic — blocurile sunt doar declarate acolo.
    // Ordinea din FUNCŢIE o hotărăşte lipitura: textul pazei se pune după
    // protecţie, nu înaintea ei. Verificat şi pe baza vie, cu control pozitiv
    // şi negativ, în tranzacţie anulată (9 aug 2026).
    expect(MIGRARE).toContain("replace(v_def, v_deja_emisa, v_deja_emisa || E'\\n\\n' || v_bloc)");
    // Şi întâi se scoate din locul vechi, altfel ar rămâne în două locuri.
    expect(MIGRARE).toContain("replace(v_def, E'\\n\\n' || v_bloc, '')");
  });

  it('înlocuirea pe definiţia vie se opreşte dacă nu găseşte ancorele', () => {
    // O migrare care caută un text dispărut ar „reuşi" în tăcere şi ar lăsa
    // funcţia neschimbată — exact felul de eşec care nu se vede niciodată.
    expect(MIGRARE).toMatch(/raise exception 'Blocul de mutat nu s-a găsit exact/);
    expect(MIGRARE).toMatch(/raise exception 'Protecţia la dublu-clic nu s-a găsit/);
  });
});
