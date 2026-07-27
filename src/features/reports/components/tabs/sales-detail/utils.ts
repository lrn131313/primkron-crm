import { PAYMENT_METHODS } from '@/hooks/useSalePayments';
import { SALE_STATUSES } from '@/hooks/useSales';

const FALLBACK_BADGE_CLASS =
  'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800';

export const getStatusColor = (status: string): string =>
  SALE_STATUSES.find((s) => s.value === status)?.color ?? FALLBACK_BADGE_CLASS;

export const getMethodLabel = (method: string): string =>
  PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;

/*
 * Aici era `formatRON`, un `Intl.NumberFormat` local cu `currency: 'RON'` fix,
 * aplicat pe `sales.sale_price`, `total_paid` și `remaining_amount` — care sunt
 * în EURO. O vânzare de 18.500 € se afișa „18.500 RON", adică de 5,2 ori sub
 * valoarea reală, în tot tabul „Vânzări detaliat".
 *
 * Comentariul care îl apăra amesteca două lucruri: decizia de interfață „nu
 * urmăm comutatorul de monedă" și afirmația de fapt „sumele sunt în lei". A
 * doua era falsă, iar motivul invocat — „vânzări în monede amestecate" — nu
 * există: toate vânzările sunt în euro (`sales.sale_price` e copiat din
 * `cars.list_price`, câmpul etichetat „Preț Vânzare (EUR)").
 *
 * Fiind formatter local, nici compilatorul n-avea cum să-l semnaleze când
 * `sourceCurrency` a devenit obligatoriu: doar apelurile către formatterele
 * partajate au fost enumerate. Consumatorii folosesc acum `useCurrencyFormat`
 * cu `'EUR'`, ca restul aplicației, deci respectă și comutatorul.
 */

export const STATUS_BAR_COLORS: Record<string, string> = {
  waiting_payment: 'bg-amber-500',
  preparation: 'bg-blue-500',
  documents: 'bg-purple-500',
  ready: 'bg-cyan-500',
  delivered: 'bg-green-500',
  cancelled: 'bg-red-500',
};

export const METHOD_BAR_COLORS: Record<string, string> = {
  cash: 'bg-green-500',
  bank_transfer: 'bg-blue-500',
  financing: 'bg-indigo-500',
  leasing: 'bg-purple-500',
  ifn: 'bg-pink-500',
  card: 'bg-cyan-500',
  buy_back: 'bg-amber-500',
};
