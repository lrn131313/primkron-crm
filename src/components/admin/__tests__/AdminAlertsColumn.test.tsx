import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminAlertsColumn } from '../AdminAlertsColumn';

const ZERO = {
  emailsBounced: 0,
  trialExpiringSoon: 0,
  pendingApproval: 0,
  templatesPending: 0,
  invoicesFailed: 0,
};

describe('AdminAlertsColumn', () => {
  it('renders live cards + the single reserved slot (Plăți eșuate)', () => {
    render(
      <AdminAlertsColumn
        counts={{ ...ZERO, emailsBounced: 3, trialExpiringSoon: 1, pendingApproval: 2 }}
      />
    );
    expect(screen.getByText(/3 emails respinse/i)).toBeInTheDocument();
    expect(screen.getByText(/1 probă dată de noi expir/i)).toBeInTheDocument();
    expect(screen.getByText(/2 dealeri în așteptare/i)).toBeInTheDocument();
    // Only one reserved slot remains (support is now live, not a placeholder).
    expect(screen.getByText(/Plăți eșuate/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Soon/i).length).toBe(1);
    expect(screen.queryByText(/Phase 2/i)).not.toBeInTheDocument();
  });

  /* 🟥 Bani încasaţi la Stripe, factură nedată. Până pe 21 aug 2026 vestea
     ajungea doar într-un `console.error` din jurnalul site-ului — nicăieri pe
     un ecran. E singura alarmă din listă în care ceasul de 5 zile lucrătoare
     către ANAF curge deja. */
  it('🟥 arată facturile de abonament neemise, primele în listă', () => {
    render(<AdminAlertsColumn counts={{ ...ZERO, invoicesFailed: 2, emailsBounced: 3 }} />);
    const alarma = screen.getByText(/2 facturi de abonament neemise/i);
    expect(alarma).toBeInTheDocument();

    // Prima, nu undeva la coadă: e cea mai scumpă dintre ele.
    const butoane = screen.getAllByRole('button');
    expect(butoane[0]).toHaveTextContent(/facturi de abonament neemise/i);
  });

  it('🟥 tace când nu e nicio factură neemisă', () => {
    render(<AdminAlertsColumn counts={ZERO} />);
    expect(screen.queryByText(/facturi de abonament neemise/i)).not.toBeInTheDocument();
  });

  it('duce la ecranul facturilor de abonament, nu la lista de dealeri', () => {
    const onCardClick = vi.fn();
    render(<AdminAlertsColumn counts={{ ...ZERO, invoicesFailed: 1 }} onCardClick={onCardClick} />);
    screen
      .getByText(/1 facturi de abonament neemise/i)
      .closest('button')
      ?.click();
    expect(onCardClick).toHaveBeenCalledWith('invoicesFailed');
  });

  it('hides zero-count cards (reserved slot stays)', () => {
    render(<AdminAlertsColumn counts={ZERO} />);
    expect(screen.queryByText(/emails respinse/i)).not.toBeInTheDocument();
    /* 🟥 Textul trebuie să fie cel de ACUM. Cu vechiul „trial expiră", proba
       trecea verde orice s-ar fi întâmplat — eticheta nu mai conţine cuvântul,
       deci căutarea n-avea cum să găsească ceva. O probă care nu mai poate cădea
       nu păzeşte nimic. */
    expect(screen.queryByText(/dat[ăa] de noi expir/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Plăți eșuate/i)).toBeInTheDocument();
  });

  it('calls onCardClick with category when a card is clicked', () => {
    const onCardClick = vi.fn();
    render(<AdminAlertsColumn counts={{ ...ZERO, emailsBounced: 1 }} onCardClick={onCardClick} />);
    screen
      .getByText(/1 emails respinse/i)
      .closest('button')
      ?.click();
    expect(onCardClick).toHaveBeenCalledWith('emailsBounced');
  });

  it('renders the support card only when supportNewCount > 0 and calls onSupportClick', () => {
    const onSupportClick = vi.fn();
    const { rerender } = render(
      <AdminAlertsColumn counts={ZERO} supportNewCount={0} onSupportClick={onSupportClick} />
    );
    expect(screen.queryByText(/mesaj.*suport/i)).not.toBeInTheDocument();

    rerender(
      <AdminAlertsColumn counts={ZERO} supportNewCount={5} onSupportClick={onSupportClick} />
    );
    const card = screen.getByText(/5 mesaje suport noi/i);
    expect(card).toBeInTheDocument();
    card.closest('button')?.click();
    expect(onSupportClick).toHaveBeenCalledTimes(1);
  });

  it('uses singular copy for a single support ticket', () => {
    render(<AdminAlertsColumn counts={ZERO} supportNewCount={1} />);
    expect(screen.getByText(/1 mesaj suport nou/i)).toBeInTheDocument();
  });
});
