import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeadFaraPlata } from '@/hooks/useLeaduriFaraPlata';
import AdminLeaduriFaraPlata from '@/pages/admin/AdminLeaduriFaraPlata';

/**
 * Ecranul „Lead-uri".
 *
 * Un singur criteriu — cont de logare fără firmă — dar două feluri de om:
 * cel care nu a ajuns niciodată la plată, şi fostul dealer căruia i s-au şters
 * datele la ziua 90. Ecranul trebuie să spună care e care, fiindcă omul de la
 * telefon sună altfel un necunoscut decât un client pierdut.
 *
 * Ce se probează aici e ce vede omul, nu de unde vin datele: paza de rol stă
 * în bază (probată cu control pozitiv şi negativ, în tranzacţii anulate).
 *
 * 🟥 Regula de proiect: ce lipseşte se ARATĂ ca lipsă — „date lipsă", nu „—"
 * şi nu zero. Un CUI gol pe un ecran de lead-uri înseamnă „n-avem cu ce suna",
 * nu „firma n-are CUI".
 */

const stare: { data: LeadFaraPlata[]; isLoading: boolean; error: Error | null } = {
  data: [],
  isLoading: false,
  error: null,
};
vi.mock('@/hooks/useLeaduriFaraPlata', () => ({
  useLeaduriFaraPlata: () => stare,
}));

const LEAD_COMPLET: LeadFaraPlata = {
  user_id: 'u1',
  email: 'cineva@example.ro',
  fel: 'nou',
  inregistrat_la: '2026-08-11T09:00:00Z',
  email_confirmat: true,
  prenume: 'Ion',
  nume: 'Popescu',
  telefon: '0712345678',
  firma: 'ITAL BANC SRL',
  cui: 'RO74504',
  plan_ales: 'silver',
  ultima_vizita: '2026-08-11T12:00:00Z',
  dealer_pana_la: null,
};

/** Fostul dealer: a plătit, s-a oprit, i s-au şters datele la ziua 90. */
const FOST_DEALER: LeadFaraPlata = {
  ...LEAD_COMPLET,
  user_id: 'u2',
  email: 'fost@example.ro',
  fel: 'fost dealer',
  firma: 'HardTech Motors SRL',
  cui: '49548767',
  dealer_pana_la: '2026-08-01T03:00:00Z',
};

/* Ecranul are de azi un buton care scrie în bază („Dă-i acces"), deci cere un
   QueryClient. Se face unul nou la fiecare desen, ca un test să nu moştenească
   ce a lăsat altul în cache. */
const deseneaza = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <AdminLeaduriFaraPlata />
      </MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  stare.data = [LEAD_COMPLET];
  stare.isLoading = false;
  stare.error = null;
});

describe('Lead-uri', () => {
  it('arată firma, CUI-ul şi cum se ia legătura', () => {
    deseneaza();
    expect(screen.getByText('ITAL BANC SRL')).toBeInTheDocument();
    expect(screen.getByText('RO74504')).toBeInTheDocument();
    expect(screen.getByText('Ion Popescu')).toBeInTheDocument();
    // Adresa şi telefonul sunt legături: un clic şi scrii sau suni.
    expect(screen.getByRole('link', { name: /cineva@example\.ro/ })).toHaveAttribute(
      'href',
      'mailto:cineva@example.ro'
    );
    expect(screen.getByRole('link', { name: /0712345678/ })).toHaveAttribute(
      'href',
      'tel:0712345678'
    );
  });

  /* 🟥 Regula de proiect: golul se arată ca gol. */
  it('scrie „date lipsă" acolo unde omul n-a completat', () => {
    stare.data = [
      { ...LEAD_COMPLET, firma: null, cui: null, prenume: null, nume: null, plan_ales: null },
    ];
    deseneaza();
    expect(screen.getAllByText('date lipsă')).toHaveLength(4); // firmă, CUI, persoană, plan
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  /* Cine n-a confirmat emailul n-a văzut niciodată pagina de plată — e un
     lead mai slab, şi trebuie să se vadă asta înainte de a-l suna. */
  it('spune pe faţă când emailul n-a fost confirmat', () => {
    stare.data = [{ ...LEAD_COMPLET, email_confirmat: false }];
    deseneaza();
    expect(screen.getByText('email neconfirmat')).toBeInTheDocument();
    expect(screen.getByText(/n-a confirmat nici emailul/)).toBeInTheDocument();
  });

  it('numără corect la singular şi la plural', () => {
    const unul = deseneaza();
    expect(screen.getByText(/^1 cont fără firmă/)).toBeInTheDocument();
    unul.unmount();

    stare.data = [LEAD_COMPLET, { ...LEAD_COMPLET, user_id: 'u2' }];
    deseneaza();
    expect(screen.getByText(/^2 conturi fără firmă/)).toBeInTheDocument();
  });

  /* Cele două feluri de lead trebuie să se deosebească dintr-o privire: pe unul
     îl suni ca pe un necunoscut, pe celălalt ca pe un client pierdut. */
  it('deosebeşte fostul dealer de cel care nu a plătit niciodată', () => {
    stare.data = [LEAD_COMPLET, FOST_DEALER];
    deseneaza();
    expect(screen.getByText('a fost dealer')).toBeInTheDocument();
    expect(screen.getByText('nu a plătit')).toBeInTheDocument();
    expect(screen.getByText(/^2 conturi fără firmă · unul a fost dealer/)).toBeInTheDocument();
  });

  /* 🟥 Cererea ownerului: după ştergerea de la 90 de zile trebuie să ştim „cine
     este, de la ce dealership". Identitatea vine de pe fişă, nu de pe rândul
     firmei — acela nu mai există. */
  it('păstrează CUI-ul şi firma fostului dealer după ce firma a dispărut', () => {
    stare.data = [FOST_DEALER];
    deseneaza();
    expect(screen.getByText('HardTech Motors SRL')).toBeInTheDocument();
    expect(screen.getByText('49548767')).toBeInTheDocument();
    expect(screen.getByText(/date şterse/)).toBeInTheDocument();
  });

  it('nu lasă niciodată să se creadă că lista goală e o eroare', () => {
    stare.data = [];
    deseneaza();
    expect(screen.getByText(/Niciun cont de logare fără firmă/)).toBeInTheDocument();
  });

  it('spune când lista n-a putut fi încărcată', () => {
    stare.error = new Error('boom');
    deseneaza();
    expect(screen.getByText(/nu s-a putut încărca/i)).toBeInTheDocument();
  });

  /**
   * Butonul „Dă-i acces" — jumătatea care lipsea din cererea ownerului
   * („sau îi dăm noi acces din dashboard").
   *
   * 🟥 Partea care contează nu e că butonul EXISTĂ, ci că se stinge singur
   * când firma n-ar putea fi creată. Baza refuză oricum, cu PK001 (fără CUI)
   * sau PK003 (fără denumire) — dar un buton care se apasă şi apoi dă eroare
   * te învaţă că produsul e stricat. Unul stins, cu explicaţia în `title`, te
   * învaţă ce lipseşte.
   */
  describe('butonul „Dă-i acces"', () => {
    it('se poate apăsa pentru un lead cu CUI şi denumire', () => {
      deseneaza();
      expect(screen.getByRole('button', { name: /dă-i acces/i })).toBeEnabled();
    });

    it('e stins când lipseşte CUI-ul', () => {
      stare.data = [{ ...LEAD_COMPLET, cui: null }];
      deseneaza();
      expect(screen.getByRole('button', { name: /dă-i acces/i })).toBeDisabled();
    });

    it('e stins când lipseşte denumirea firmei', () => {
      stare.data = [{ ...LEAD_COMPLET, firma: null }];
      deseneaza();
      expect(screen.getByRole('button', { name: /dă-i acces/i })).toBeDisabled();
    });

    it('spune de ce e stins, nu doar că e', () => {
      stare.data = [{ ...LEAD_COMPLET, cui: null }];
      deseneaza();
      expect(screen.getByRole('button', { name: /dă-i acces/i })).toHaveAttribute(
        'title',
        expect.stringContaining('Lipsesc CUI-ul sau denumirea')
      );
    });
  });
});
