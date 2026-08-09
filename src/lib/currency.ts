/**
 * Formatează o sumă pentru afișare, convertind între monede la nevoie.
 *
 * `sourceCurrency` este OBLIGATORIU. Până pe 2026-07-27 avea implicitul `'RON'`
 * „pentru compatibilitate", iar asta a fost cauza unei familii întregi de bug-uri:
 * o valoare în euro afișată printr-un apel care uita argumentul era ÎMPĂRȚITĂ la
 * curs. Dovedit live — o vânzare de 17.250 € s-a afișat „3.295 EUR"
 * (17.250 ÷ 5,2348), iar restul de plată 18.500 € s-a afișat „3.534 EUR".
 *
 * Un implicit care produce un NUMĂR GREȘIT e mai rău decât un argument
 * obligatoriu: nu se vede nici la citirea codului, nici la typecheck, doar pe
 * ecran, de către cineva care nu are cum să știe. Făcându-l obligatoriu,
 * compilatorul enumeră exhaustiv fiecare loc care trebuie să se decidă — ceea ce
 * niciun grep nu poate garanta.
 *
 * ## Zero e un răspuns, nu o valoare lipsă
 *
 * Funcția întorcea `'—'` și pentru `0`. O lună fără facturi arăta „—" în loc de
 * „0 RON"; o vânzare achitată integral arăta „—" la restul de plată. Măsurat:
 * din 214 apeluri, **120 erau greșite** din cauza asta (KPI-uri, totaluri,
 * solduri), iar 16 aveau nevoie legitimă de liniuță (costurile opționale ale
 * unei mașini, unde „Transport 0 RON" pe șaisprezece rânduri e zgomot).
 *
 * Doi autori diferiți au lovit bug-ul și l-au ocolit local, scriind `: '0'`
 * lângă un comentariu care descrie problema — semnul cel mai clar că implicitul
 * era greșit.
 *
 * Și propriul design system e de acord: `'—'` e definit acolo drept GOL
 * (`isEmpty`), iar două componente de rând ȘTERG rândul când textul e `'—'`.
 * Un zero real care ajunge în clasa „gol" nu e o preferință de stil, e o
 * contradicție internă.
 *
 * Așa că implicitul se inversează, iar cazurile care chiar vor liniuță o cer
 * explicit prin `zeroCaLiniuta`. Raportul 120:16 arată în ce direcție trebuie
 * să fie efortul.
 */
export function formatPrice(
  value: number | null | undefined,
  options: {
    /** Moneda în care este STOCATĂ valoarea. Obligatoriu — vezi comentariul de mai sus. */
    sourceCurrency: 'RON' | 'EUR';
    currency?: 'RON' | 'EUR';
    exchangeRate?: number;
    decimals?: number;
    showSymbol?: boolean;
    /**
     * Afișează `'—'` în loc de „0" pentru suma zero. Se folosește DOAR acolo
     * unde zero înseamnă „nu există", nu „e zero" — de exemplu costurile
     * opționale ale unei mașini. Pentru totaluri, KPI-uri și solduri, zero e
     * un rezultat și trebuie tipărit.
     */
    zeroCaLiniuta?: boolean;
  }
): string {
  const {
    sourceCurrency,
    currency = 'RON',
    exchangeRate,
    decimals = 0,
    showSymbol = true,
    zeroCaLiniuta = false,
  } = options;

  if (value == null) return '—';
  if (value === 0 && zeroCaLiniuta) return '—';

  let displayValue = value;
  if (sourceCurrency !== currency) {
    if (!exchangeRate || exchangeRate <= 0) return '—';
    displayValue =
      sourceCurrency === 'RON' && currency === 'EUR'
        ? value / exchangeRate // RON → EUR
        : value * exchangeRate; // EUR → RON
  }

  if (!showSymbol) {
    return new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(displayValue);
  }

  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(displayValue);
}

export const DEFAULT_EXCHANGE_RATE = 4.97;
export const CACHE_KEY_CURRENCY = 'crm-currency';
export const CACHE_KEY_RATE = 'crm-exchange-rate';
export interface CachedRate {
  rate: number;
  timestamp: string;
  source: 'bnr' | 'fallback';
}

export function getCachedRate(): CachedRate | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY_RATE);
    if (!raw) return null;
    return JSON.parse(raw) as CachedRate;
  } catch {
    return null;
  }
}

/**
 * Mai e bun cursul ținut în memoria browserului?
 *
 * BNR publică UN curs pe zi bancară. Între două publicări, cifra din memorie
 * chiar e cea în vigoare — deci vechimea nu se măsoară în ore, ci în zile:
 * valoarea e bună cât timp a fost luată **azi**. Mâine e alt curs, chiar dacă
 * au trecut doar două ore peste miezul nopții.
 *
 * Măsurătoarea în ore (un TTL de 60 de minute) exista scrisă aici, dar n-o
 * chema nimeni: cifra din memorie nu îmbătrânea niciodată. Dacă serverul de
 * curs nu răspundea, aplicația arăta mai departe „(1€ = …)" cu link spre
 * cursbnr.ro și cursul de acum o săptămână, fără niciun semn.
 *
 * Când răspunsul e „nu", ecranele scriu „—" în loc de lei. Un gol se vede; un
 * curs vechi cu 2% arată exact ca unul bun.
 */
export function isCacheValid(cached: CachedRate | null): cached is CachedRate {
  if (!cached) return false;
  const luatLa = new Date(cached.timestamp);
  // localStorage e scris de browser și poate ține resturi de la versiuni vechi.
  if (Number.isNaN(luatLa.getTime())) return false;
  const acum = new Date();
  return (
    luatLa.getFullYear() === acum.getFullYear() &&
    luatLa.getMonth() === acum.getMonth() &&
    luatLa.getDate() === acum.getDate()
  );
}
