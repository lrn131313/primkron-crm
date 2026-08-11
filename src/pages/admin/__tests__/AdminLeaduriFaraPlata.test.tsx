import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeadFaraPlata } from '@/hooks/useLeaduriFaraPlata';
import AdminLeaduriFaraPlata from '@/pages/admin/AdminLeaduriFaraPlata';

/**
 * Ecranul „Înregistraţi fără plată".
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
  inregistrat_la: '2026-08-11T09:00:00Z',
  email_confirmat: true,
  prenume: 'Ion',
  nume: 'Popescu',
  telefon: '0712345678',
  firma: 'ITAL BANC SRL',
  cui: 'RO74504',
  plan_ales: 'silver',
  ultima_vizita: '2026-08-11T12:00:00Z',
};

const deseneaza = () =>
  render(
    <MemoryRouter>
      <AdminLeaduriFaraPlata />
    </MemoryRouter>
  );

beforeEach(() => {
  stare.data = [LEAD_COMPLET];
  stare.isLoading = false;
  stare.error = null;
});

describe('Înregistraţi fără plată', () => {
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
    deseneaza().unmount();
    stare.data = [LEAD_COMPLET];
    const unul = deseneaza();
    expect(screen.getByText('1 cont s-a oprit înainte de plată')).toBeInTheDocument();
    unul.unmount();

    stare.data = [LEAD_COMPLET, { ...LEAD_COMPLET, user_id: 'u2' }];
    deseneaza();
    expect(screen.getByText(/^2 conturi s-au oprit înainte de plată/)).toBeInTheDocument();
  });

  it('nu lasă niciodată să se creadă că lista goală e o eroare', () => {
    stare.data = [];
    deseneaza();
    expect(screen.getByText(/Nimeni nu s-a oprit înainte de plată/)).toBeInTheDocument();
  });

  it('spune când lista n-a putut fi încărcată', () => {
    stare.error = new Error('boom');
    deseneaza();
    expect(screen.getByText(/nu s-a putut încărca/i)).toBeInTheDocument();
  });
});
