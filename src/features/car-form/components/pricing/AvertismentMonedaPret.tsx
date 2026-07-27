import { AlertTriangle } from 'lucide-react';

/**
 * Peste ce raport `list_price / price_ron` devine suspectă introducerea.
 *
 * Nu e ales din burtă. Măsurat pe datele reale din 2026-07-27, raportul dintre
 * prețul de vânzare (euro) și cel de achiziție (lei) formează două grupuri net
 * separate, cu un gol complet gol între ele:
 *
 *   0,200 … 0,229  →  5 mașini   (corect: ~un cincime, adică împărțit la curs)
 *   0,35  … 0,60   →  0 mașini   (nimeni nu e aici)
 *   0,60  … 1,061  →  31 mașini  (toate cu raport ≈ 1: aceeași cifră în ambele)
 *
 * Un dealer își trecuse toate cele 31 de mașini cu suma în lei în câmpul
 * etichetat „(EUR)" — o Dacia Sandero 2025 apărea la 72.000 €. Golul dintre
 * grupuri face pragul o graniță reală, nu o convenție: nicio mașină legitimă nu
 * cade lângă el.
 */
const RAPORT_SUSPECT = 0.6;

interface AvertismentMonedaPretProps {
  /** `cars.list_price` — se introduce în EURO. */
  listPriceEur: number | null | undefined;
  /** `cars.price_ron` — se introduce în LEI. */
  priceRon: number | null | undefined;
}

/**
 * Avertizează când prețul de vânzare pare tastat în lei, nu în euro.
 *
 * Nu blochează salvarea: pot exista mașini scumpe cu costuri mari, iar un
 * formular care refuză o valoare corectă e mai costisitor decât unul care
 * întreabă. Dar tăcerea a lăsat 31 de mașini să intre greșit, iar de acolo
 * cifra alimenta rapoartele de marjă, scorul de risc și pagina de prezentare —
 * fără ca nimic să pară în neregulă, fiindcă „72.000" arată la fel în orice
 * monedă.
 */
export function AvertismentMonedaPret({ listPriceEur, priceRon }: AvertismentMonedaPretProps) {
  if (!listPriceEur || !priceRon || listPriceEur <= 0 || priceRon <= 0) return null;

  const raport = listPriceEur / priceRon;
  if (raport < RAPORT_SUSPECT) return null;

  return (
    <div className="mt-2 flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs dark:border-amber-800 dark:bg-amber-950/50">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="text-amber-900 dark:text-amber-200">
        <p className="font-medium">Prețul de vânzare pare introdus în lei.</p>
        <p className="mt-0.5">
          E aproape egal cu prețul de achiziție, care se completează în lei. Câmpul acesta așteaptă{' '}
          <strong>euro</strong>. Dacă cifra e corectă așa, poți salva mai departe.
        </p>
      </div>
    </div>
  );
}
