import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Când factura de abonament nu se poate emite, rămâne o urmă în BAZĂ.
 *
 * # Ce se vedea
 *
 * Nimic — şi ăsta era defectul. Stripe confirmă plata, noi încercăm să tăiem
 * factura fiscală, iar dacă nu merge (n-avem serie, lipseşte ceva din antet)
 * funcţia prinde eroarea, o întoarce ca text şi merge mai departe. Singurul loc
 * în care ajungea vestea era un `console.error` în jurnalul site-ului.
 *
 * Adică: am încasat banii şi n-am dat factura, şi nu află nimeni până se uită
 * cineva întâmplător în listă şi observă un rând care LIPSEŞTE. O absenţă nu
 * sare în ochi niciodată.
 *
 * # Măsurat pe bază, 21 aug 2026, în tranzacţii anulate
 *
 * - un semnal care pică  → 1 rând scris, cu motivul exact din bază;
 * - acelaşi semnal iar   → tot 1 rând, `incercari` = 2 (alarma nu devine zgomot);
 * - contorul seriei fiscale: 0 → 0, neatins (poarta pică ÎNAINTE de numerotare);
 * - factura apare        → rândul se închide singur (`rezolvat_la`).
 *
 * # De ce proba se uită la migrare
 *
 * Regula trăieşte în PL/pgSQL. Registrul migrărilor garantează că discul şi baza
 * sunt acelaşi lucru, deci ultima migrare care scrie funcţia E funcţia vie.
 * Purtarea a fost măsurată pe bază, nu aici.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');

const fisiereleMigrarilor = () =>
  readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();

/** Comentariile POVESTESC bugul, deci scriu chiar textul vechi. Se taie întâi. */
const faraComentarii = (sql: string) =>
  sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');

function migrareaVie(simbol: string): string {
  const potrivite = fisiereleMigrarilor().filter((f) =>
    readFileSync(path.join(MIGRARI, f), 'utf8').match(
      new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
    )
  );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  return readFileSync(path.join(MIGRARI, potrivite[potrivite.length - 1]), 'utf8');
}

const MASA = 'esecuri_facturare_abonament';
const sql = faraComentarii(migrareaVie('factura_de_abonament_din_semnal_stripe'));

describe('eşecul facturării de abonament lasă urmă', () => {
  it('🟥 eşecul se SCRIE, nu doar se întoarce ca text', () => {
    expect(sql).toMatch(new RegExp(`insert into public\\.${MASA}`));
    // …şi chiar în mâna care prinde eroarea, nu altundeva.
    const dupaExceptie = sql.slice(sql.search(/exception\s+when\s+others/));
    expect(dupaExceptie).toMatch(new RegExp(`insert into public\\.${MASA}`));
    expect(dupaExceptie).toMatch(/sqlerrm/);
    expect(dupaExceptie).toMatch(/sqlstate/);
  });

  it('🟥 un semnal repetat împrospătează rândul, nu adaugă o linie', () => {
    expect(sql).toMatch(/on conflict\s*\(\s*stripe_invoice_id\s*\)\s*do update/i);
    expect(sql).toMatch(/incercari\s*=\s*public\.esecuri_facturare_abonament\.incercari\s*\+\s*1/);
    // Reapariţia redeschide alarma stinsă.
    expect(sql).toMatch(/rezolvat_la\s*=\s*null/);
  });

  it('🟥 alarma se stinge SINGURĂ când factura iese', () => {
    /* O alarmă pe care trebuie s-o stingi de mână devine zgomot, iar zgomotul se
       ignoră. Sunt două drumuri pe care factura ajunge să existe: emisă acum,
       sau găsită deja oglindită. Amândouă trebuie s-o stingă. */
    const inchideri = sql.match(
      new RegExp(`update public\\.${MASA}[\\s\\S]{0,160}rezolvat_la\\s*=\\s*now\\(\\)`, 'g')
    );
    expect(inchideri?.length).toBeGreaterThanOrEqual(2);
  });

  it('🟥 masa e clasificată în registrul păstrării', () => {
    /* `registrul_pastrarii_e_complet()` refuză orice masă nouă neclasificată —
       dar refuză în bază, la rulare. Aici se prinde la commit. */
    const toate = fisiereleMigrarilor()
      .map((f) => readFileSync(path.join(MIGRARI, f), 'utf8'))
      .join('\n');
    expect(toate).toMatch(new RegExp(`create table[\\s\\S]{0,40}public\\.${MASA}`));
    expect(toate).toMatch(
      new RegExp(`insert into public\\.registrul_pastrarii[\\s\\S]{0,400}'${MASA}'`)
    );
  });

  it('🟥 masa nu se citeşte direct din aplicaţie — RLS pornit, fără poliţie', () => {
    const toate = fisiereleMigrarilor()
      .map((f) => faraComentarii(readFileSync(path.join(MIGRARI, f), 'utf8')))
      .join('\n');
    expect(toate).toMatch(new RegExp(`alter table public\\.${MASA} enable row level security`));
    expect(toate).not.toMatch(new RegExp(`create policy[\\s\\S]{0,120}on public\\.${MASA}`));
  });
});
