import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AvertismentMonedaPret } from '../AvertismentMonedaPret';

/**
 * Cazurile vin din datele reale de pe 2026-07-27, nu din exemple inventate:
 * un dealer avea 31 de mașini cu prețul de vânzare tastat în lei, iar alt
 * dealer 5 introduse corect. Raportul dintre cele două grupuri e separat de un
 * gol complet (0,35–0,60), deci pragul e o graniță măsurată.
 */
describe('AvertismentMonedaPret', () => {
  const textAvertisment = /pare introdus în lei/i;

  it('tace când prețurile sunt introduse corect', () => {
    // Dacia Duster 2021, Gold Test SRL: 77.500 lei achiziție, 15.500 € vânzare.
    render(<AvertismentMonedaPret listPriceEur={15500} priceRon={77500} />);
    expect(screen.queryByText(textAvertisment)).toBeNull();
  });

  it('avertizează când aceeași cifră apare în ambele câmpuri', () => {
    // Dacia Sandero 2025: 72.000 în ambele. La 72.000 € nu există Sandero nouă.
    render(<AvertismentMonedaPret listPriceEur={72000} priceRon={72000} />);
    expect(screen.getByText(textAvertisment)).toBeInTheDocument();
  });

  it('avertizează și pe cazul de la marginea grupului corupt', () => {
    // Raportul maxim măsurat în date: 1,061.
    render(<AvertismentMonedaPret listPriceEur={106100} priceRon={100000} />);
    expect(screen.getByText(textAvertisment)).toBeInTheDocument();
  });

  it('tace pe cazul de la marginea grupului corect', () => {
    // Raportul maxim din grupul corect: 0,229.
    render(<AvertismentMonedaPret listPriceEur={22900} priceRon={100000} />);
    expect(screen.queryByText(textAvertisment)).toBeNull();
  });

  it('tace când lipsește una dintre valori — nu se poate compara nimic', () => {
    render(<AvertismentMonedaPret listPriceEur={15500} priceRon={null} />);
    expect(screen.queryByText(textAvertisment)).toBeNull();

    render(<AvertismentMonedaPret listPriceEur={undefined} priceRon={77500} />);
    expect(screen.queryByText(textAvertisment)).toBeNull();
  });

  it('tace pe zero, ca să nu strige la un formular abia deschis', () => {
    render(<AvertismentMonedaPret listPriceEur={0} priceRon={0} />);
    expect(screen.queryByText(textAvertisment)).toBeNull();
  });

  it('spune că salvarea rămâne posibilă — e o întrebare, nu o interdicție', () => {
    render(<AvertismentMonedaPret listPriceEur={72000} priceRon={72000} />);
    expect(screen.getByText(/poți salva mai departe/i)).toBeInTheDocument();
  });
});
