import { useCurrency } from '@/contexts/CurrencyContext';

/**
 * Cât fac în lei euroii tocmai tastați.
 *
 * # La ce folosește
 *
 * Prețul de vânzare se scrie în euro, iar cel de achiziție în lei — două câmpuri
 * alăturate, cu unități diferite. Un dealer și-a trecut toate cele 31 de mașini
 * cu suma în lei în câmpul etichetat „(EUR)": o Dacia Sandero apărea la
 * 72.000 €. Cifra arată la fel în orice monedă, deci nimic nu părea în neregulă.
 *
 * Rândul ăsta face greșeala vizibilă în timp ce se tastează: „72.000 €" devine
 * imediat „≈ 377.712 lei", și oricine vede că nu e o Sandero. E oglinda de lângă
 * casa de marcat — nu te oprește, dar nu te lasă să greșești în tăcere.
 *
 * # De ce cursul NU se salvează de aici
 *
 * E cursul de azi, o părere, nu un fapt despre mașină. Mașina poate sta în parc
 * șase luni. Cursul se îngheață abia când se întâmplă ceva real: o încasare
 * (`sale_payments.exchange_rate`, la data plății) sau o factură
 * (`invoices.exchange_rate_used`, la emitere). Îngheţat aici, ar fi un număr
 * vechi care ar arăta exact ca unul bun.
 *
 * De aceea rândul spune și DIN CE ZI e cursul — altfel „≈ 377.712 lei" pare o
 * proprietate a mașinii, nu fotografia unei zile.
 */
export function EchivalentLei({ sumaEur }: { sumaEur: number | null | undefined }) {
  const { exchangeRate, rateLastUpdated } = useCurrency();

  if (!sumaEur || sumaEur <= 0 || !exchangeRate || exchangeRate <= 0) return null;

  const inLei = sumaEur * exchangeRate;
  // Luna scurtă în română vine deja cu punct („4 aug."), iar fraza îl mai pune
  // o dată la final: „din 4 aug..". Se taie punctul lunii, nu cel al frazei.
  const zi = rateLastUpdated
    ? rateLastUpdated
        .toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })
        .replace(/\.$/, '')
    : null;

  return (
    <p className="mt-1 text-xs text-muted-foreground">
      ≈{' '}
      <strong className="font-medium text-foreground">
        {new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(inLei)} lei
      </strong>{' '}
      la cursul BNR {exchangeRate.toFixed(4)}
      {zi ? ` din ${zi}` : ''}. Orientativ — cursul se îngheață abia la încasare și pe factură.
    </p>
  );
}
