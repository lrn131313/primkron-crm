import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COTE_TVA } from '@/lib/fiscal/cotaTva';
import { numarScrisDeOm, socotesteSuma } from '../sumaDeFacturat';

/**
 * Suma de pe factură o spune omul care a văzut extrasul.
 *
 * # Ce se vedea
 *
 * 🟥 Prețul trăiește doar pe PLAN, în `subscription_plans.price_ron`, același
 * pentru toți. Dar dealerii se aduc bătând la ușă, iar acolo se negociază: un
 * Gold dat cu 350 în loc de 414 primea o factură pe 414 — altă sumă decât cea
 * din bancă. Exact defectul reparat pe 23 aug pentru drumul Stripe, dar pe ușa
 * cealaltă: cea a butonului din panou.
 *
 * # Ce s-a deschis, și ce a trebuit închis odată cu el
 *
 * De când TVA-ul se poate scrie de mână, o tastă greșită — 350 lei bază, 50 lei
 * TVA — dă 14,29%, un procent care nu există în Codul fiscal. Până acum nimic
 * nu-l oprea: s-ar fi tipărit pe act și ar fi plecat așa la ANAF. E ca o
 * etichetă de preț într-o monedă care nu se bate nicăieri.
 *
 * Regula stă în DOUĂ locuri, anume: pe ecran, ca omul s-o vadă înainte de
 * apăsare, și în bază (`cotele_tva_legale`), fiindcă ecranul nu e singurul drum
 * către un act — mai există un `update` scris de mână, un import, o migrare.
 * Proba de mai jos le ține față în față.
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

function doarFunctia(simbol: string): string {
  const gasite = MIGRARI.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(citeste(f))
  );
  if (!gasite.length) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  const curat = faraComentarii(citeste(gasite[gasite.length - 1]));
  const i = curat.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  const rest = curat.slice(i);
  const sfarsit = rest.indexOf('$function$;');
  return sfarsit < 0 ? rest : rest.slice(0, sfarsit);
}

const sursa = (relativ: string) =>
  readFileSync(path.join(RADACINA, relativ), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('suma negociată de pe factura de abonament', () => {
  describe('socoteala de pe ecran', () => {
    it('gol înseamnă prețul planului, nu o eroare', () => {
      // Cazul OBIȘNUIT. Cine plătește prețul plin nu trebuie să tasteze nimic.
      expect(socotesteSuma({ pret: '', cuTvaInclus: false, tvaManual: null })).toBeNull();
      expect(socotesteSuma({ pret: '   ', cuTvaInclus: false, tvaManual: null })).toBeNull();
    });

    it('🟥 fără bifă, TVA-ul se ADAUGĂ peste preț', () => {
      // 350 negociat la ușă e prețul FĂRĂ TVA — la fel ca prețurile din Stripe.
      const s = socotesteSuma({ pret: '350', cuTvaInclus: false, tvaManual: null });
      expect(s).toEqual({ baza: 350, tva: 73.5, total: 423.5, cota: 21, problema: null });
    });

    it('🟥 cu bifă, TVA-ul se SCOATE din preț', () => {
      // 423,50 încasați, cu TVA înăuntru, dau înapoi aceeași pereche.
      const s = socotesteSuma({ pret: '423,50', cuTvaInclus: true, tvaManual: null });
      expect(s).toEqual({ baza: 350, tva: 73.5, total: 423.5, cota: 21, problema: null });
    });

    it('cele două bife sunt chiar două prețuri diferite', () => {
      const fara = socotesteSuma({ pret: '100', cuTvaInclus: false, tvaManual: null });
      const cu = socotesteSuma({ pret: '100', cuTvaInclus: true, tvaManual: null });
      expect(fara?.total).toBe(121);
      expect(cu?.total).toBe(100);
    });

    it('TVA-ul scris de mână bate socoteala', () => {
      // Extrasul de cont poate arăta un ban în plus sau în minus. Actul spune
      // ce s-a încasat, nu ce ar fi trebuit.
      const s = socotesteSuma({ pret: '350', cuTvaInclus: false, tvaManual: '73.49' });
      expect(s?.tva).toBe(73.49);
      expect(s?.total).toBe(423.49);
    });

    it('TVA-ul manual golit revine la socoteala automată', () => {
      const s = socotesteSuma({ pret: '350', cuTvaInclus: false, tvaManual: '  ' });
      expect(s?.tva).toBe(73.5);
    });

    it('🟥 o cotă care nu există în lege e oprită ÎNAINTE de apăsare', () => {
      const s = socotesteSuma({ pret: '350', cuTvaInclus: false, tvaManual: '50' });
      expect(s?.cota).toBe(14.29);
      expect(s?.problema).toMatch(/nu există în Codul fiscal/i);
      // 🟥 Zecimalele cu VIRGULĂ: mesajul îl citește cineva care caută o
      // greșeală de tastare, iar „14.29" se citește greșit din prima privire.
      expect(s?.problema).toContain('14,29%');
      expect(s?.problema).toContain('350,00 lei');
    });

    it('cota redusă de 11% trece', () => {
      const s = socotesteSuma({ pret: '100', cuTvaInclus: false, tvaManual: '11' });
      expect(s?.problema).toBeNull();
      expect(s?.cota).toBe(11);
    });

    it('zero și minus sunt refuzate, cu motivul scris', () => {
      expect(socotesteSuma({ pret: '0', cuTvaInclus: false, tvaManual: null })?.problema).toMatch(
        /mai mare ca zero/i
      );
      expect(socotesteSuma({ pret: '-5', cuTvaInclus: false, tvaManual: null })?.problema).toMatch(
        /mai mare ca zero/i
      );
    });

    it('🟥 numerele se scriu cu virgulă, ca în România', () => {
      // Tastatura numerică dă punct, omul scrie virgulă. Fără asta, „350,50"
      // ar fi ieșit `NaN` și fereastra ar fi refuzat fără să spună de ce.
      expect(numarScrisDeOm('350,50')).toBe(350.5);
      expect(numarScrisDeOm('350.50')).toBe(350.5);
      expect(numarScrisDeOm(' 1 250,00 ')).toBe(1250);
      expect(numarScrisDeOm('')).toBeNull();
      expect(numarScrisDeOm('abc')).toBeNaN();
    });
  });

  describe('baza', () => {
    it('🟥 lista cotelor legale din bază e ACEEAȘI ca pe ecran', () => {
      // Două liste care se pot despărți sunt două adevăruri. Cea din bază
      // păzește drumurile pe care ecranul nu le atinge.
      const sql = doarFunctia('cotele_tva_legale');
      const dinBaza = [...sql.matchAll(/(\d+)/g)].map((m) => Number(m[1])).filter((n) => n <= 100);
      const dinEcran = COTE_TVA.map((c) => c.valoare);
      expect([...dinBaza].sort((a, b) => b - a)).toEqual([...dinEcran].sort((a, b) => b - a));
    });

    it('compunerea refuză o cotă care nu e în listă', () => {
      const sql = doarFunctia('_compune_factura_abonament');
      expect(sql).toMatch(/not exists \(\s*select 1 from public\.cotele_tva_legale\(\)/i);
    });

    it('🟥 butonul cere suma ÎNTREAGĂ: și baza, și TVA-ul', () => {
      // O bază fără TVA ar lăsa taxa pe seama unei socoteli implicite, iar cine
      // a scris un singur număr n-ar ști care.
      const sql = doarFunctia('admin_genereaza_factura_abonament');
      expect(sql).toMatch(/\(p_baza is null\) <> \(p_tva is null\)/i);
    });

    it('suma ajunge până jos, la compunere', () => {
      expect(doarFunctia('admin_genereaza_factura_abonament')).toMatch(
        /_emite_factura_abonament\([\s\S]*p_baza,\s*p_tva\)/i
      );
      expect(doarFunctia('admin_previzualizeaza_factura_abonament')).toMatch(
        /_compune_factura_abonament\(p_subscription_id, v_start, v_end, p_baza, p_tva\)/i
      );
    });
  });

  describe('drumul de la ecran la act', () => {
    it('fereastra trimite suma mai departe', () => {
      const d = sursa('src/components/admin/DialogPerioadaFactura.tsx');
      expect(d).toMatch(/onConfirma\(perioada, deTrimis\)/);
      expect(d).toMatch(/socotesteSuma\(scris\)/);
    });

    it('🟥 hârtia de probă poartă ACEEAȘI sumă ca emiterea', () => {
      // Altfel omul s-ar uita la o foaie cu prețul din raft și ar tăia numărul
      // pe altă sumă.
      expect(sursa('src/components/admin/DialogPerioadaFactura.tsx')).toMatch(
        /baza=\$\{deTrimis\.baza\}&tva=\$\{deTrimis\.tva\}/
      );
      expect(sursa('src/pages/admin/AdminFacturaAbonamentPrint.tsx')).toMatch(
        /parametri\.get\('baza'\)/
      );
    });

    it('🟥 cheia de cache poartă suma, nu doar perioada', () => {
      // Fără ea, a doua previzualizare — cu alt preț — ar primi poza celei
      // dintâi din cache.
      const chei = sursa('src/lib/queryKeys.ts');
      expect(chei).toMatch(
        /adminPrevizualizareFacturaAbonament:[\s\S]{0,400}baza\?: number \| null/
      );
      expect(chei).toMatch(/adminPrevizualizareFacturaAbonament:[\s\S]{0,500}baza \?\? null/);
    });

    it('🟥 fereastra pornește de la perioada pe care baza o ȘTIE, minus o zi', () => {
      // Capătul din bază e clipa în care începe luna următoare. Fără scădere,
      // un rând deschis și confirmat fără nicio schimbare ar fi facturat o zi
      // în plus — tăcut.
      const d = sursa('src/components/admin/DialogPerioadaFactura.tsx');
      expect(d).toMatch(/subDays\(new Date\(end\), 1\)/);
      expect(d).toMatch(/perioadaDePornire\(startDinBaza, panaDinBaza\)/);
    });

    it('🟥 și rândurile curate trec prin fereastră', () => {
      // Altfel prețul negociat s-ar putea scrie doar pe rândurile deja
      // blocate — adică fix acolo unde nu e nevoie de el.
      const ecran = sursa('src/pages/admin/AdminFacturiAbonamente.tsx');
      expect(ecran).not.toMatch(/onClick=\{\(\) => genereaza\.mutate\(\{ subscriptionId/);
      expect(ecran).toMatch(/pretulPlanului=\{deIntrebat\?\.baza_ron/);
    });
  });
});
