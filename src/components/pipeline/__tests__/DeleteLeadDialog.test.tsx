import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import { DeleteLeadDialog } from '../DeleteLeadDialog';

/**
 * 🟥 Ce se vedea
 *
 * Deschizi un lead din care a ieşit o vânzare, apeşi „Şterge", fereastra spune
 * „Lead-ul dispare din pipeline şi nu poate fi adus înapoi", butonul roşu e
 * aprins. Apeşi — şi lead-ul chiar dispare. Vânzarea rămâne, dar fără origine:
 * `sales.pipeline_deal_id` (coloana care spune din ce lead s-a născut vânzarea)
 * devine NULL, tăcut, fiindcă cheia străină era `ON DELETE SET NULL`.
 *
 * Măsurat 22 aug 2026, în tranzacţie anulată: lead „Deal Elena - Audi" şters,
 * vânzarea 53048501 rămasă orfană. 6 din 21 de lead-uri aveau vânzare.
 *
 * Comparaţie: rupi din dosar pagina pe care scrie de unde a venit clientul.
 * Contractul rămâne, dar nu mai ştie nimeni din ce a ieşit.
 */

const blocaje = vi.hoisted(() => ({ date: undefined as DeleteBlocker[] | undefined, cere: false }));
/* A doua întrebare, adăugată pe 22 aug: câte notiţe pleacă odată cu lead-ul.
   Păpuşa dă un răspuns ADEVĂRAT (un obiect), nu `undefined` — altfel fereastra
   ar zice, corect, „n-am putut întreba" şi n-am mai proba nimic despre blocaje. */
const impact = vi.hoisted(() => ({
  date: {} as Record<string, unknown> | undefined,
  cere: false,
}));

vi.mock('@/hooks/usePipeline', () => ({
  useLeadDeleteBlockers: () => ({
    data: blocaje.date,
    isLoading: blocaje.cere,
    refetch: vi.fn(),
  }),
  useLeadDeleteImpact: () => ({ data: impact.date, isLoading: impact.cere, refetch: vi.fn() }),
}));

const VANZARE: DeleteBlocker = {
  entity_type: 'sale',
  id: '53048501',
  label: 'Vânzare ieșită din acest lead · Elena Vasilescu · Audi A4 Avant 40 TDI',
  route: '/vanzari/53048501',
  hint: 'șterge întâi vânzarea, din modulul Vânzări',
};

const desenam = (onConfirm = vi.fn()) => {
  render(
    <DeleteLeadDialog
      dealId="20bc299b"
      dealLabel="Deal Elena - Audi"
      onClose={vi.fn()}
      onConfirm={onConfirm}
      isDeleting={false}
    />
  );
  return onConfirm;
};

describe('DeleteLeadDialog', () => {
  beforeEach(() => {
    blocaje.date = undefined;
    blocaje.cere = false;
    impact.date = {};
    impact.cere = false;
  });

  it('🟥 lead-ul care a scos o vânzare: butonul roşu e STINS, iar vânzarea se vede pe nume', () => {
    blocaje.date = [VANZARE];
    desenam();

    expect(screen.getByText(/Elena Vasilescu · Audi A4 Avant 40 TDI/)).toBeInTheDocument();
    expect(screen.getByText(/șterge întâi vânzarea/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Șterge definitiv/ })).toBeDisabled();
  });

  it('🟥 butonul stins nu doar arată stins — nu cheamă ştergerea', () => {
    /* Controlul negativ care contează: un buton „dezactivat" care tot execută
       la click e acelaşi bug, doar mai greu de văzut. */
    blocaje.date = [VANZARE];
    const onConfirm = desenam();
    screen.getByRole('button', { name: /Șterge definitiv/ }).click();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('lead fără vânzare: se poate şterge, cu propoziţia adevărată', () => {
    blocaje.date = [];
    const onConfirm = desenam();

    /* Propoziţia pomeneşte ACUM şi notiţele: `deal_notes` e pe CASCADE, iar
       ştergerea în masă din pipeline nu întreabă lead cu lead, deci regula
       trebuie spusă în cuvinte, nu doar numărată. */
    expect(screen.getByText(/notițele lui dispar din pipeline/)).toBeInTheDocument();
    expect(screen.getByText(/nu pot fi aduse înapoi/)).toBeInTheDocument();
    const buton = screen.getByRole('button', { name: /Șterge definitiv/ });
    expect(buton).toBeEnabled();
    buton.click();
    expect(onConfirm).toHaveBeenCalledWith('20bc299b');
  });

  it('🟥 notiţele lead-ului se numără, nu pleacă tăcut', () => {
    /* Până pe 22 aug 2026, fereastra spunea DOAR „Lead-ul dispare din pipeline".
       Măsurat în bază: `deal_notes` e pe CASCADE şi 7 lead-uri din 21 aveau
       notiţe — 9 cu totul. Plecau fără ca omul să afle câte.
       Controlul negativ: pune `impact: null` înapoi în fereastră şi proba cade. */
    // Lead FĂRĂ vânzare — altfel s-ar arăta lista de blocaje. Şi cu un răspuns
    // ADEVĂRAT la piedici (listă goală), nu `undefined`: fără el fereastra ar
    // zice, corect, „n-am putut întreba".
    blocaje.date = [];
    impact.date = { notes: 2 };
    desenam();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('note')).toBeInTheDocument();
  });

  it('🟥 dacă întrebarea despre notiţe pică, butonul roşu moare', () => {
    /* Nu ştim ce se pierde ⇒ nu promitem nimic. Aceeaşi regulă ca la celelalte
       cinci ferestre — vezi `useFereastraDeStergere`. */
    blocaje.date = [];
    impact.date = undefined;
    const onConfirm = desenam();
    expect(screen.getByText(/Nu am putut întreba baza/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Șterge definitiv/ })).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cât timp baza n-a răspuns, butonul stă stins', () => {
    /* „N-am întrebat încă" nu se citeşte „nu e nimic în cale". */
    blocaje.cere = true;
    const onConfirm = desenam();
    expect(screen.getByText(/Se verifică ce ține lead-ul/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Șterge definitiv/ })).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('🟥 paza nu trăieşte doar în ecran', () => {
  const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');
  const migrari = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const citeste = (f: string) => readFileSync(path.join(MIGRARI, f), 'utf8');

  it('declanşatorul din bază cheamă ACEEAŞI funcţie ca ecranul', () => {
    /* Dacă paza ar trăi doar în fereastră, orice alt drum (RPC direct, script,
       altă filă) ar şterge lead-ul liniştit. Clasa e măsurată aici de mai multe
       ori: „blocajele trăiau doar în RPC". */
    const cu_declansator = migrari.filter((f) =>
      /create trigger trg_paznicul_stergerii[\s\S]*?on public\.sales_pipeline/i.test(citeste(f))
    );
    expect(cu_declansator.length).toBeGreaterThan(0);
    const sql = citeste(cu_declansator[cu_declansator.length - 1]);
    expect(sql).toMatch(/_paznicul_stergerii\('get_lead_delete_blockers'\)/);
    expect(sql).toMatch(/before delete on public\.sales_pipeline/i);
  });

  it('🟥 portiţa pentru ştergerea întregii firme rămâne deschisă', () => {
    /* Fără `pleaca_toata_firma()`, paznicul ridică 23503, `sterge_datele_firmei`
       îl înghite, bucla nu mai face progres, totul se dă înapoi — şi firma
       devine imposibil de şters la 90 de zile, fără nicio alarmă afară.
       Proba se uită la paznicul comun, fiindcă lead-ul îl foloseşte pe ăla. */
    const cu_paznic = migrari.filter((f) =>
      /function public\._paznicul_stergerii\s*\(/i.test(citeste(f))
    );
    expect(cu_paznic.length).toBeGreaterThan(0);
    const sql = citeste(cu_paznic[cu_paznic.length - 1]);
    expect(sql).toMatch(/pleaca_toata_firma\(\)/);
  });
});

describe('🟥 ecranele nu-şi mai scriu singure fereastra de ştergere a lead-ului', () => {
  const SRC = path.resolve(__dirname, '../../..');
  const ECRANE = ['pages/pipeline/PipelineIndex.tsx', 'pages/pipeline/DealDetailPage.tsx'];

  it.each(ECRANE)('%s foloseşte fereastra comună', (rel) => {
    /* Două ferestre scrise de mână = două adevăruri care pot să difere. Prima
     dată s-a întâmplat exact aşa: una spunea „mutat în arhivă", alta „nu poate
     fi anulată", pentru ACEEAŞI operaţie. */
    const s = readFileSync(path.join(SRC, rel), 'utf8');
    expect(s).toContain('<DeleteLeadDialog');
    /* Comentariile se taie întâi: o probă care citeşte cod trebuie să se sperie
       de hoţ, nu de descrierea lui. */
    const curat = s
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((r) => r.replace(/\/\/.*$/, ''))
      .join('\n');
    expect(curat).not.toMatch(/Ștergi lead-ul/);
  });
});
