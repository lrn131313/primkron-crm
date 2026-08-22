import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDealTitle, MASINA_NEALEASA, masinaDeLead } from '../pipelineDealLabel';

/**
 * 🟥 Ce se vedea
 *
 * Ştergi o maşină din stoc. Lead-urile care o cereau rămân — dar goale: pe fişa
 * lead-ului scria „Model: —". Nu mai ştiai ce voia omul, deci nu mai ştiai ce
 * să-i oferi.
 *
 * Măsurat 22 aug 2026, în tranzacţie anulată: am şters „Volvo XC40 (2024)";
 * lead-ul „SC Imobiliare Vest SRL - Volvo XC40" a rămas, iar pe coloane nu mai
 * avea nici marcă, nici model, nici an. Cheia `sales_pipeline.car_id` e
 * `ON DELETE SET NULL` — legătura se rupe, şi cu ea tot ce ştiam.
 *
 * Ownerul, 22 aug 2026: „e bine să apară maşina chiar dacă a fost vândută, ca
 * să ştim ce şi-ar dori clientul aproximativ."
 *
 * ⚠️ Maşina VÂNDUTĂ nu e problema: rândul rămâne în bază (trece pe
 * `status='sold'`) şi se vede în continuare — 3 lead-uri măsurate aşa. Gaura e
 * la maşina ŞTEARSĂ de tot.
 */

const VIE = { id: 'car-1', make: 'Volvo', model: 'XC40', year: 2024, list_price: 30_000 };

describe('masinaDeLead', () => {
  it('maşina din stoc se arată din fişa ei', () => {
    expect(
      masinaDeLead({ car: VIE, car_make: 'Volvo', car_model: 'XC40', car_year: 2024 })
    ).toEqual({ text: 'Volvo XC40 (2024)', fel: 'vie' });
  });

  it('🟥 maşina ştearsă: rămâne notiţa lead-ului, spusă pe faţă', () => {
    expect(
      masinaDeLead({ car: null, car_make: 'Volvo', car_model: 'XC40', car_year: 2024 })
    ).toEqual({ text: 'Volvo XC40 (2024) · mașină ștearsă', fel: 'notata' });
  });

  it('notiţa fără an nu inventează unul', () => {
    /* Un an lipsă nu se completează cu zero şi nu se ghiceşte. */
    const m = masinaDeLead({ car: null, car_make: 'Volvo', car_model: 'XC40', car_year: null });
    expect(m.text).toBe('Volvo XC40 · mașină ștearsă');
    expect(m.text).not.toMatch(/\(0\)|\(null\)|undefined/);
  });

  it('lead fără maşină aleasă: „nicio mașină aleasă", nu „—" şi nu „date lipsă"', () => {
    /* Rubrica e OPŢIONALĂ prin proiectare: omul sună întâi, maşina se alege pe
       urmă (1 lead măsurat aşa). N-ar fi cinstit s-o acuzăm de necompletare. */
    const m = masinaDeLead({ car: null, car_make: null, car_model: null, car_year: null });
    expect(m).toEqual({ text: MASINA_NEALEASA, fel: 'nealeasa' });
    expect(m.text).not.toBe('—');
    expect(m.text).not.toMatch(/date lipsă/i);
  });

  it('notiţa scrisă doar din spaţii nu e notiţă', () => {
    expect(masinaDeLead({ car: null, car_make: '  ', car_model: '' }).fel).toBe('nealeasa');
  });

  it('numai marca, fără model, e tot o notiţă', () => {
    expect(masinaDeLead({ car: null, car_make: 'Volvo', car_model: null }).text).toBe(
      'Volvo · mașină ștearsă'
    );
  });
});

describe('titlul lead-ului ţine şi după ce maşina pleacă', () => {
  /* `getDealTitle` cere un `PipelineDeal` întreg, dar citeşte doar patru
     rubrici. Ca să nu scriem un rând fals de 25 de câmpuri (şi nici să tăiem
     verificarea de tip cu `as any`), îngustăm tipul la ce se citeşte
     CHIAR — iar dacă mâine funcţia mai citeşte ceva, proba nu compilează. */
  type CeCiteste = Parameters<typeof getDealTitle>[0];
  const lead = (extra: Partial<CeCiteste>): CeCiteste =>
    ({
      deal_name: '',
      customer: {
        customer_type: 'individual',
        first_name: 'Ion',
        last_name: 'Popescu',
        company_name: null,
      },
      ...extra,
    }) as CeCiteste;

  it('🟥 fără maşină legată, titlul se compune din notiţă', () => {
    expect(getDealTitle(lead({ car: null, car_make: 'Volvo', car_model: 'XC40' }))).toBe(
      'Ion Popescu - Volvo XC40'
    );
  });

  it('cu maşina vie, titlul rămâne cel de dinainte', () => {
    expect(getDealTitle(lead({ car: VIE, car_make: 'Volvo', car_model: 'XC40' }))).toBe(
      'Ion Popescu - Volvo XC40'
    );
  });
});

describe('🟥 notiţa se scrie în BAZĂ, nu în formular', () => {
  const MIGRARI = path.resolve(__dirname, '../../..', 'supabase/migrations');
  const migrari = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const citeste = (f: string) => readFileSync(path.join(MIGRARI, f), 'utf8');

  it('un declanşator completează rubricile la fiecare scriere', () => {
    /* Dacă regula ar trăi în `pipeline_update_deal`, orice `.update()` direct
       din browser ar ocoli-o — politica RLS „Users can update deals" îl
       permite, iar `fn_vanzarea_inchide_dealul_deschis` chiar scrie direct în
       masă. Clasa e măsurată aici: „blocajele trăiau doar în RPC". */
    const cu = migrari.filter((f) =>
      /create trigger trg_leadul_isi_noteaza_masina/i.test(citeste(f))
    );
    expect(cu.length).toBeGreaterThan(0);
    const sql = citeste(cu[cu.length - 1]);
    expect(sql).toMatch(/before insert or update on public\.sales_pipeline/i);
    expect(sql).toMatch(/_leadul_isi_noteaza_masina\(\)/);
  });

  it('🟥 preţul NU se îngheaţă a doua oară', () => {
    /* `expected_price` e deja o COLOANĂ pe lead — nu se pierde când pleacă
       maşina. Iar `fn_pipeline_won_to_sale` citeşte `cars.list_price` viu la
       câştig; o a doua copie ar putea să difere de ea. */
    const cu = migrari.filter((f) =>
      /create trigger trg_leadul_isi_noteaza_masina/i.test(citeste(f))
    );
    const sql = citeste(cu[cu.length - 1]);
    expect(sql).not.toMatch(/add column if not exists car_(list_)?price/i);
    expect(sql).not.toMatch(/new\.car_price/i);
  });
});

describe('🟥 ecranele folosesc regula, nu şi-o scriu singure', () => {
  const SRC = path.resolve(__dirname, '../..');
  const ECRANE = [
    'components/pipeline/DealInfoTab.tsx',
    'components/pipeline/PipelineDealCard.tsx',
    'components/pipeline/MobilePipelineView.tsx',
    'pages/pipeline/PipelineIndex.tsx',
  ];

  it.each(ECRANE)('%s cheamă masinaDeLead', (rel) => {
    expect(readFileSync(path.join(SRC, rel), 'utf8')).toContain('masinaDeLead');
  });

  it.each(ECRANE)('%s nu mai citeşte marca direct din join', (rel) => {
    /* Controlul negativ: pune la loc `${deal.car.make} ${deal.car.model}` şi
       proba cade. Comentariile se taie întâi — paza trebuie să se sperie de
       hoţ, nu de descrierea lui. */
    const curat = readFileSync(path.join(SRC, rel), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((r) => r.replace(/\/\/.*$/, ''))
      .join('\n');
    expect(curat).not.toMatch(/deal\.car\??\.make/);
    expect(curat).not.toMatch(/deal\.car\??\.model/);
  });
});
