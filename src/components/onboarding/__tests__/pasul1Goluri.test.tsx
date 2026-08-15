import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnboardingStep1 } from '../OnboardingStep1';

/* Formularul cheamă ANAF singur când se deschide cu goluri (13 aug 2026), deci
   sursa aia trebuie să fie a noastră aici — altfel testul ar depinde de reţea
   şi de ce răspunde ANAF azi. Implicit: „n-am găsit", adică un no-op. */
type RaspunsAnaf = { found: boolean } & Record<string, unknown>;
const cautaLaAnaf = vi.fn(
  async (): Promise<{ data: RaspunsAnaf; error: null }> => ({ data: { found: false }, error: null })
);
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => cautaLaAnaf(...(a as [])) } },
}));

beforeEach(() => {
  cautaLaAnaf.mockClear();
  cautaLaAnaf.mockResolvedValue({ data: { found: false }, error: null });
});

// =============================================================================
// După plată, omul aterizează pe PASUL 1 cu datele firmei deja scrise de la
// registrul comerţului (decizie owner, 8 aug 2026). Nu completează un formular
// gol — VERIFICĂ munca altcuiva. Deci ecranul trebuie să-i spună, dintr-o
// privire, ce mai lipseşte şi unde.
//
// Testele astea folosesc rândul REAL scris de provizionare pentru IONEMIR SRL:
// registrul dă adresa şi judeţul, dar NU dă telefon şi email.
// =============================================================================

/**
 * Ce ştie provizionarea imediat după plată. Lipsesc telefonul, emailul şi
 * capitalul social — pe ultimul registrul nu-l dă deloc (verificat în
 * `lookup-cui`: nu există câmpul), deci se scrie de mână de fiecare dată.
 */
const dinRegistru = {
  company_name: 'IONEMIR SRL',
  cui: 'RO3045384',
  reg_commerce: 'J08/168/1993',
  capital_social: null,
  vat_payer: false,
  phone: '',
  email: '',
  address: 'Str. Alba, Nr. 9',
  city: 'Municipiul Brașov',
  county: 'Brașov',
  postal_code: '2200',
  website: '',
};

describe('Pasul 1 — golurile se văd la aterizare', () => {
  it('numeşte câmpurile care lipsesc, cu numele de pe ecran', async () => {
    render(<OnboardingStep1 defaultValues={dinRegistru} onNext={vi.fn()} />);

    const anunt = await screen.findByText(/Mai sunt necesare/i);
    expect(anunt.textContent).toContain('Telefon companie');
    expect(anunt.textContent).toContain('Email companie');
    // Ce E completat nu se pomeneşte — altfel avertismentul devine zgomot.
    expect(anunt.textContent).not.toContain('Adresă');
    expect(anunt.textContent).not.toContain('Județ');
  });

  it('marchează vizual exact rubricile goale, nu pe cele completate', async () => {
    render(<OnboardingStep1 defaultValues={dinRegistru} onNext={vi.fn()} />);

    const telefon = await screen.findByLabelText(/^Telefon companie/i);
    const adresa = screen.getByLabelText(/^Adresă/i);

    expect(telefon.className).toContain('border-amber-400');
    expect(adresa.className).not.toContain('border-amber-400');
  });

  it('marcajul se stinge pe măsură ce omul completează', async () => {
    const user = userEvent.setup();
    // Pornim cu tot completat în afară de telefon şi email, ca proba să fie
    // despre marcaj, nu despre câte rubrici mai sunt goale.
    render(
      <OnboardingStep1 defaultValues={{ ...dinRegistru, capital_social: 200 }} onNext={vi.fn()} />
    );

    const telefon = await screen.findByLabelText(/^Telefon companie/i);
    expect(telefon.className).toContain('border-amber-400');

    await user.type(telefon, '0745144859');

    expect(telefon.className).not.toContain('border-amber-400');
    // Emailul e tot gol, deci anunţul rămâne — dar acum la singular.
    expect(screen.getByText(/Mai e nevoie de/i).textContent).toContain('Email companie');
  });

  it('când totul e complet, cere VERIFICAREA datelor — nu tace', async () => {
    render(
      <OnboardingStep1
        defaultValues={{
          ...dinRegistru,
          phone: '0745144859',
          email: 'contact@ionemir.ro',
          capital_social: 200,
        }}
        onNext={vi.fn()}
      />
    );

    // Registrul poate avea adresa de acum doi ani, iar ea se tipăreşte pe
    // contracte. „Complet" nu înseamnă „corect".
    const anunt = await screen.findByText(/Datele firmei sunt complete/i);
    expect(anunt.textContent).toMatch(/contracte/i);
  });

  it('pe un formular gol, început de la zero, NU sperie cu marcaje', () => {
    render(<OnboardingStep1 onNext={vi.fn()} />);

    // Fără date precompletate se intră pe ecranul de CUI, nu pe formular.
    expect(screen.getByText(/Introdu CUI-ul companiei/i)).toBeTruthy();
    expect(screen.queryByText(/Mai sunt necesare/i)).toBeNull();
  });
});

// =============================================================================
// Steluţa de „obligatoriu" se vede ROŞU pe tot onboarding-ul (cerere owner,
// 9 aug 2026). Era un asterisc negru, topit în eticheta gri — pe un ecran plin
// de rubrici, nu-l vedea nimeni.
//
// `aria-hidden` pe steluţă + „(obligatoriu)" ascuns vizual: un cititor de ecran
// spune cuvântul, nu citeşte „stea".
// =============================================================================
describe('câmpurile obligatorii se văd', () => {
  it('fiecare etichetă cu stea o are ROŞIE, nu neagră', async () => {
    const { container } = render(<OnboardingStep1 defaultValues={dinRegistru} onNext={vi.fn()} />);
    await screen.findByLabelText(/^Telefon companie/i);

    const stelute = container.querySelectorAll('label span[aria-hidden="true"]');
    expect(stelute.length).toBeGreaterThan(0);
    for (const stea of stelute) {
      expect(stea.textContent).toBe('*');
      expect(stea.className).toContain('text-destructive');
    }
  });

  it('spune „obligatoriu" pentru cititoarele de ecran', async () => {
    render(<OnboardingStep1 defaultValues={dinRegistru} onNext={vi.fn()} />);
    await screen.findByLabelText(/^Telefon companie/i);
    expect(screen.getAllByText('(obligatoriu)').length).toBeGreaterThan(0);
  });
});

// =============================================================================
// Ajutorul de la ANAF: porneşte singur, şi nu şterge nimic.
//
// Două lucruri stricate, reparate împreună pe 13 aug 2026:
//
//  1. Butonul „Verifică și completează automat" stă pe ecranul dinainte, la
//     care cine vine cu denumire de la înscriere nu mai ajunge niciodată. Deci
//     nu se apăsa nici o dată, deşi ANAF avea exact ce lipsea.
//  2. Când se apăsa, scria peste TOT formularul — inclusiv cu şiruri goale.
//     Butonul care promitea ajutor ştergea munca.
// =============================================================================

/** Ce răspunde ANAF pentru IONEMIR: are telefonul care ne lipseşte. */
const raspunsAnaf = {
  found: true,
  company_name: 'IONEMIR SRL',
  cui: 'RO3045384',
  reg_commerce: 'J08/168/1993',
  vat_payer: false,
  phone: '0268123456',
  email: '',
  address: 'Str. Alba, Nr. 9',
  city: 'Municipiul Brașov',
  county: 'Brașov',
  postal_code: '2200',
};

describe('Pasul 1 — ajutorul de la ANAF', () => {
  it('porneşte singur când formularul se deschide cu goluri', async () => {
    cautaLaAnaf.mockResolvedValue({ data: raspunsAnaf, error: null });

    render(<OnboardingStep1 defaultValues={dinRegistru} onNext={vi.fn()} />);

    await waitFor(() => expect(cautaLaAnaf).toHaveBeenCalled());
    // Telefonul lipsea din bază şi ANAF îl are — acum e în rubrică.
    await waitFor(() =>
      expect(screen.getByLabelText(/^Telefon companie/i)).toHaveValue('0268123456')
    );
  });

  it('NU porneşte singur când nu lipseşte nimic', async () => {
    render(
      <OnboardingStep1
        defaultValues={{
          ...dinRegistru,
          phone: '0268999888',
          email: 'contact@ionemir.ro',
          capital_social: 200,
        }}
        onNext={vi.fn()}
      />
    );

    await new Promise((r) => setTimeout(r, 50));
    expect(cautaLaAnaf).not.toHaveBeenCalled();
  });

  /* 🟥 Inima reparaţiei, văzută pe ecran. */
  it('nu scrie peste ce a scris omul — îi arată diferenţa şi îl lasă să aleagă', async () => {
    const user = userEvent.setup();
    cautaLaAnaf.mockResolvedValue({
      data: { ...raspunsAnaf, address: 'P-ța Republicii 43' },
      error: null,
    });

    render(<OnboardingStep1 defaultValues={dinRegistru} onNext={vi.fn()} />);

    const adresa = await screen.findByLabelText(/^Adresă/i);
    // Adresa din bază („Str. Alba, Nr. 9") rezistă, deşi ANAF spune altceva.
    await waitFor(() => expect(cautaLaAnaf).toHaveBeenCalled());
    expect(adresa).toHaveValue('Str. Alba, Nr. 9');

    // …şi diferenţa i se spune, cu butonul lui.
    const buton = await screen.findByRole('button', { name: /Folosește varianta ANAF/i });
    await user.click(buton);

    expect(adresa).toHaveValue('P-ța Republicii 43');
  });

  it('nu goleşte o rubrică doar fiindcă ANAF n-o ştie', async () => {
    cautaLaAnaf.mockResolvedValue({ data: { ...raspunsAnaf, phone: '' }, error: null });

    render(
      <OnboardingStep1 defaultValues={{ ...dinRegistru, phone: '0268999888' }} onNext={vi.fn()} />
    );

    await waitFor(() => expect(cautaLaAnaf).toHaveBeenCalled());
    expect(screen.getByLabelText(/^Telefon companie/i)).toHaveValue('0268999888');
  });
});
