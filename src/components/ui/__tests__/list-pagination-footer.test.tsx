import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';

/**
 * Subsolul de sub fiecare listă: „Afișare 1-25 din 48 de mașini".
 *
 * ## Ce se vedea
 *
 * Scria **„din 25 mașini"**. În română, numerele de la 20 în sus cer „de":
 * *o mașină*, *18 mașini*, *25 **de** mașini*. Subsolul avea doar două forme,
 * așa că a treia lipsea peste tot.
 *
 * Iar când serverul avea mai multe rânduri decât s-au încărcat, forma se alegea
 * după numărul MIC și se lipea de cel MARE: cu 1 rând încărcat din 48, ieșea
 * **„48 mașină în total"**.
 *
 * ## De ce contează
 *
 * Componenta e montată în 10 liste — mașini, clienți, vânzări, facturi,
 * comenzi de service, test drive-uri, task-uri, lead-uri, audit, abonamente.
 * O greșeală aici se vede de zece ori. E ca o ștampilă strâmbă: n-o vezi o dată,
 * o vezi pe fiecare hârtie care iese din birou.
 *
 * Testele de mai jos sunt scrise pe NUMERE, nu pe cuvinte: 1 / 18 / 25 acoperă
 * cele trei forme, iar perechea 1-din-48 acoperă cazul cu două numere.
 */

const bazaProps = {
  page: 1,
  totalPages: 1,
  startIndex: 0,
  pageSize: 25,
  itemLabel: { singular: 'mașină', plural: 'mașini' },
  onPageChange: vi.fn(),
};

describe('subsolul listelor — acordul numărului cu substantivul', () => {
  it('spune „1 mașină" la un singur rând', () => {
    render(<ListPaginationFooter {...bazaProps} totalCount={1} />);
    expect(screen.getByText('Afișare 1-1 din 1 mașină')).toBeInTheDocument();
  });

  it('spune „18 mașini", fără „de", sub 20', () => {
    render(<ListPaginationFooter {...bazaProps} totalCount={18} />);
    expect(screen.getByText('Afișare 1-18 din 18 mașini')).toBeInTheDocument();
  });

  it('spune „25 de mașini", cu „de", de la 20 în sus', () => {
    render(<ListPaginationFooter {...bazaProps} totalCount={25} />);
    expect(screen.getByText('Afișare 1-25 din 25 de mașini')).toBeInTheDocument();
  });

  it('alege forma după numărul de pe server, nu după cel încărcat', () => {
    // 🟥 Bugul măsurat: 1 încărcată + 48 pe server dădea „48 mașină în total",
    // pentru că substantivul se alegea o singură dată, după `totalCount`.
    render(<ListPaginationFooter {...bazaProps} totalCount={1} serverTotal={48} />);
    expect(
      screen.getByText('Afișare 1-1 din 1 încărcate · 48 de mașini în total')
    ).toBeInTheDocument();
  });

  it('nu desenează nimic pe listă goală', () => {
    const { container } = render(<ListPaginationFooter {...bazaProps} totalCount={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});
