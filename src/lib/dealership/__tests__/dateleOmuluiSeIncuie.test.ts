import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Şi datele OMULUI din configurare se încuie.
 *
 * # Hotărârea ownerului (20 aug 2026)
 *
 * Arătând spre cutia „DATELE TALE" de pe primkron.ro/cont — prenume, nume,
 * telefon: *„nu se schimba nici astea din onboarding."*
 *
 * # Ce se vedea
 *
 * Măsurat pe bază, ca proprietarul HardTech însuşi, în tranzacţii anulate:
 * îşi putea rescrie prenumele şi telefonul. Numele lui se tipăreşte pe
 * contracte şi procese-verbale deja semnate — „întocmit de".
 *
 * # Ce NU se încuie, şi de ce
 *
 * Fişa unui AGENT. Configurarea scrie doar fişa proprietarului (pasul 3); un
 * agent invitat luna viitoare n-a trecut prin ea, iar încuiat n-ar putea nici
 * măcar să-şi scrie numele o dată.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');

const fisiereleMigrarilor = () =>
  readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();

function migrareaVie(simbol: string): string {
  const potrivite = fisiereleMigrarilor().filter((f) =>
    readFileSync(path.join(MIGRARI, f), 'utf8').match(
      new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
    )
  );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  return readFileSync(path.join(MIGRARI, potrivite[potrivite.length - 1]), 'utf8');
}

const faraComentarii = (sql: string) =>
  sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');

const LACAT = '_datele_omului_se_incuie_dupa_configurare';
const sql = faraComentarii(migrareaVie(LACAT));

/** Exact ce scrie pasul 3 din configurare în `profiles`. */
const SCRISE_LA_CONFIGURARE = ['first_name', 'last_name', 'phone', 'position'];

describe('lacătul datelor personale', () => {
  it.each(SCRISE_LA_CONFIGURARE)('🟥 `%s` e păzit', (camp) => {
    expect(sql).toMatch(new RegExp(`'${camp}'`));
  });

  it('🟥 doar fişa PROPRIETARULUI — agentul trebuie să-şi poată scrie numele', () => {
    expect(sql).toMatch(/ur\.role\s*=\s*'owner'/);
    expect(sql).toMatch(/user_roles/);
  });

  it('🟥 şi doar după ce configurarea s-a terminat', () => {
    expect(sql).toMatch(/onboarding_progress[\s\S]{0,200}is_complete/);
  });

  it('🟥 uşa de scăpare e echipa Primkron', () => {
    expect(sql).toMatch(/is_saas_admin\s*\(/);
    expect(sql).toMatch(/office@primkron\.ro/);
  });

  it('e-mailul de logare NU intră în lacăt — are drumul lui', () => {
    // Cheia contului se schimbă prin fluxul de autentificare, nu de aici.
    expect(sql).not.toMatch(/'email'/);
  });

  it('🟥 declanşatorul e chiar PUS pe masă — şi nescos de atunci', () => {
    let montat = false;
    for (const f of fisiereleMigrarilor()) {
      const text = faraComentarii(readFileSync(path.join(MIGRARI, f), 'utf8'));
      if (
        /create trigger \w+\s+before update on public\.profiles[\s\S]{0,200}_datele_omului_se_incuie_dupa_configurare/i.test(
          text
        )
      ) {
        montat = true;
      }
      if (/drop trigger[^;]*profiles_datele_din_configurare_se_incuie/i.test(text)) {
        montat = false;
      }
    }
    expect(montat).toBe(true);
  });
});
