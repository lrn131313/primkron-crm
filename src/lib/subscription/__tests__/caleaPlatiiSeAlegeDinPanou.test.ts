import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETICHETA_PROBLEMEI, seReparaSpunandPerioada } from '@/hooks/useFacturiAbonamente';
import { CAILE_DIN_PANOU, MOTIV_ACORDAT, MOTIV_TRANSFER, numeleCaii } from '../probaDataDeNoi';

/**
 * Cine plătește prin bancă poate fi spus — din panou.
 *
 * # Ce se vedea
 *
 * 🟥 Măsurat pe 25 aug 2026, la același nivel la care lucrează browserul
 * (`set local role authenticated`, într-o tranzacție ANULATĂ):
 *
 *     acorda_plan               → 42501 permission denied
 *     admin_activate_subscription → PK001 (refuz de business)
 *
 * Adică butonul „Dă-i acces" din Lead-uri nu făcea nimic. E mort din 12 august
 * 2026, când o migrare de drepturi a închis funcția din spate și a notat în
 * comentariu că „panoul merge în continuare prin coajă" — dar nimeni n-a mutat
 * panoul pe coajă. Comparație: s-a schimbat cheia de la ușa din spate și s-a
 * lipit un bilet „intră pe ușa din față", fără să mute nimeni covorașul.
 *
 * # Ce mai lipsea
 *
 * Chiar mutat pe coajă, panoul n-avea ce să spună: coaja cerea mereu „acordat",
 * adică gratis. Un dealer care aduce banii prin ordin de plată ar fi fost trecut
 * la gratuiți și n-ar mai fi primit factură niciodată.
 *
 * # Ce păzesc probele
 *
 * Regulile trăiesc în BAZĂ, deci `tsc` n-are ce vedea. Registrul migrărilor
 * garantează că discul și baza sunt același lucru
 * (`scripts/verifica-registrul-migrarilor.py`), deci ultima migrare care
 * (re)scrie o funcție E funcția vie.
 *
 * ⚠️ Comentariile se TAIE înainte de verificare: migrarea explică bugul, deci
 * scrie și forma greșită ca să spună ce era stricat.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const DIR = path.join(RADACINA, 'supabase/migrations');
const MIGRARI = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const citeste = (f: string) => readFileSync(path.join(DIR, f), 'utf8');

const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

/** Ultima migrare, după număr, care (re)scrie simbolul. */
function migrareaVie(simbol: string): string {
  const gasite = MIGRARI.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(citeste(f))
  );
  if (gasite.length === 0) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  return citeste(gasite[gasite.length - 1]);
}

/** DOAR funcţia cerută, tăiată la `$function$;` — un fişier nu e o funcţie. */
function doarFunctia(simbol: string): string {
  const curat = faraComentarii(migrareaVie(simbol));
  const i = curat.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  if (i < 0) throw new Error(`\`${simbol}\` nu se mai găseşte după tăierea comentariilor`);
  const rest = curat.slice(i);
  const sfarsit = rest.indexOf('$function$;');
  return sfarsit < 0 ? rest : rest.slice(0, sfarsit);
}

const sursa = (relativ: string) =>
  readFileSync(path.join(RADACINA, relativ), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('calea plății se alege din panou', () => {
  describe('vocabularul', () => {
    it('panoul poate scrie exact două căi: gratis şi prin bancă', () => {
      expect(CAILE_DIN_PANOU.map((c) => c.cod)).toEqual([MOTIV_ACORDAT, MOTIV_TRANSFER]);
    });

    it('🟥 „plata" NU e printre ele — o scrie serverul, nu un om', () => {
      // Dacă panoul ar putea scrie „plata", ar declara încasată o sumă care
      // n-a intrat niciodată în cont.
      expect(CAILE_DIN_PANOU.map((c) => c.cod)).not.toContain('plata');
    });

    it('fiecare cale are un nume omenesc, inclusiv cea necunoscută', () => {
      expect(numeleCaii(MOTIV_TRANSFER)).toMatch(/bancă/i);
      expect(numeleCaii(MOTIV_ACORDAT)).toMatch(/gratuit/i);
      expect(numeleCaii('plata')).toMatch(/card|stripe/i);
      expect(numeleCaii(null)).toMatch(/nu se ştie|nu se știe/i);
    });
  });

  describe('baza', () => {
    it('🟥 coaja panoului refuză „plata"', () => {
      const sql = doarFunctia('admin_activate_subscription');
      expect(sql).toMatch(/p_motiv\s+not\s+in\s*\(\s*'acordat'\s*,\s*'transfer'\s*\)/i);
    });

    it('coaja duce cuvântul mai departe, nu-l înlocuieşte cu „acordat"', () => {
      // 🟥 Aici scria `'acordat'` bătut în cuie: orice ar fi ales omul pe ecran,
      // baza scria „gratis".
      const sql = doarFunctia('admin_activate_subscription');
      expect(sql).toMatch(/acorda_plan\([\s\S]*p_motiv[\s\S]*\)/i);
    });

    it('funcţia din spate cunoaşte al treilea cuvânt', () => {
      const sql = doarFunctia('acorda_plan');
      expect(sql).toMatch(/not in \('plata', 'acordat', 'transfer'\)/i);
    });

    it('🟥 un abonament ţinut de Stripe nu-şi lasă calea mutată cu mâna', () => {
      // Altfel factura s-ar face de două ori: o dată din semnalul lui Stripe
      // şi o dată cu mâna.
      const sql = doarFunctia('admin_schimba_calea_platii');
      expect(sql).toMatch(/if v_stripe is not null then[\s\S]{0,400}raise exception/i);
    });

    it('schimbarea căii cere saas_admin şi intră în jurnal', () => {
      const sql = doarFunctia('admin_schimba_calea_platii');
      expect(sql).toMatch(/role\s*=\s*'saas_admin'/i);
      expect(sql).toMatch(/insert into public\.admin_audit_log/i);
    });

    it('🟥 prelungirea nu mai rescrie calea', () => {
      // Un dealer care plăteşte prin bancă tot n-are Stripe; până pe 25 aug
      // prima prelungire îl trecea la gratuiţi şi dispărea din lista de facturat.
      const sql = doarFunctia('admin_extend_subscription');
      expect(sql).not.toMatch(/motiv\s*=\s*case/i);
      expect(sql).not.toMatch(/then\s*'acordat'/i);
    });

    it('fişa dealerului trimite calea, ca ecranul s-o poată arăta', () => {
      expect(doarFunctia('admin_dealer_detail')).toMatch(/'motiv',\s*s\.motiv/i);
    });
  });

  describe('felul problemei', () => {
    it('🟥 compunerea spune CE FEL de problemă e, nu doar că e una', () => {
      // Fără fel, ecranul ghicea — şi ghicea mereu „perioada".
      const sql = doarFunctia('_compune_factura_abonament');
      expect(sql).toMatch(/'fel',\s*v_fel/i);
      for (const fel of ['cale', 'moneda', 'bani', 'tva', 'perioada', 'ritm']) {
        expect(sql, `felul \`${fel}\``).toMatch(
          new RegExp(`v_fel\\s*:?=\\s*(coalesce\\(v_fel,\\s*)?'${fel}'`, 'i')
        );
      }
    });

    it('lista scoate felul la iveală', () => {
      const sql = doarFunctia('admin_facturile_abonamentelor');
      expect(sql).toMatch(/problema_fel text\)/i);
      expect(sql).toMatch(/\(c\.calc ->> 'fel'\)::text\s+as problema_fel/i);
    });

    it('fiecare fel din bază are o etichetă pe ecran', () => {
      const sql = doarFunctia('_compune_factura_abonament');
      const dinBaza = new Set(
        [...sql.matchAll(/v_fel\s*:?=\s*(?:coalesce\(v_fel,\s*)?'([a-z]+)'/gi)].map((m) => m[1])
      );
      expect(dinBaza.size).toBeGreaterThan(0);
      for (const fel of dinBaza) {
        expect(Object.keys(ETICHETA_PROBLEMEI), `felul \`${fel}\``).toContain(fel);
      }
    });

    it('🟥 DOAR problema de perioadă se repară spunând perioada', () => {
      // Un buton care nu poate ajuta e mai rău decât niciunul: îl apeşi, nu se
      // schimbă nimic, şi nu afli de ce.
      expect(seReparaSpunandPerioada('perioada')).toBe(true);
      for (const fel of ['cale', 'bani', 'moneda', 'tva', 'ritm'] as const) {
        expect(seReparaSpunandPerioada(fel), fel).toBe(false);
      }
      expect(seReparaSpunandPerioada(null)).toBe(false);
    });

    it('🟥 ecranul nu mai are eticheta bătută în cuie', () => {
      const ecran = sursa('src/pages/admin/AdminFacturiAbonamente.tsx');
      expect(ecran).toMatch(/ETICHETA_PROBLEMEI\[r\.problema_fel\]/);
      expect(ecran).toMatch(/seReparaSpunandPerioada\(r\.problema_fel\)/);
    });
  });

  describe('ecranele', () => {
    it('🟥 panoul NU mai bate la uşa închisă', () => {
      // `acorda_plan` întoarce 42501 pentru un utilizator logat. Se intră prin
      // coajă, care rulează cu drepturile proprietarului.
      const hook = sursa('src/hooks/useAcordaPlan.ts');
      expect(hook).toMatch(/rpc\('admin_activate_subscription'/);
      expect(hook).not.toMatch(/rpc\('acorda_plan'/);
    });

    it('toate locurile în care un om dă acces întreabă cum plăteşte', () => {
      for (const fisier of [
        'src/pages/admin/AdminLeaduriFaraPlata.tsx',
        'src/pages/admin/AdminDealers.tsx',
        'src/components/admin/dealer-detail/PlanBillingTab.tsx',
      ]) {
        expect(sursa(fisier), fisier).toMatch(/CAILE_DIN_PANOU/);
      }
    });

    it('calea chiar ajunge la bază, nu rămâne pe ecran', () => {
      expect(sursa('src/hooks/useAcordaPlan.ts')).toMatch(/p_motiv:\s*calea/);
      expect(sursa('src/hooks/useAdminData.ts')).toMatch(/p_motiv:\s*calea/);
    });

    it('🟥 se porneşte de la „gratis", nu de la „plăteşte"', () => {
      // Presupunerea cinstită când nimeni n-a spus nimic: n-a plătit. Invers ar
      // însemna să-i cerem bani din tăcere.
      for (const fisier of [
        'src/pages/admin/AdminLeaduriFaraPlata.tsx',
        'src/pages/admin/AdminDealers.tsx',
        'src/components/admin/dealer-detail/PlanBillingTab.tsx',
      ]) {
        expect(sursa(fisier), fisier).toMatch(/useState<CaleDinPanou>\(MOTIV_ACORDAT\)/);
      }
    });
  });
});
