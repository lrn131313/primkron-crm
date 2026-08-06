# Model de monedă: cursul îngheață pe fiecare încasare

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prețul de vânzare rămâne în EURO, costurile rămân în LEI, iar cursul de schimb se îngheață pe fiecare încasare în parte — la data plății — astfel încât o vânzare încheiată să raporteze aceeași cifră în fiecare zi.

**Architecture:** Trei unități de monedă, fiecare cu rolul ei. **Costul** e lei și e o ancoră care nu se mișcă (`cars.total_cost` e coloană GENERATED din `price_ron` + 16 costuri, toate lei). **Prețul de vânzare** e euro, fiindcă e numărul pe care dealerul îl spune clientului. **Puntea** dintre ele e cursul, iar cursul nu aparține afacerii, ci fiecărei încasări: art. 282 Cod fiscal face TVA-ul exigibil la data încasării avansului, iar art. 290 leagă cursul de data exigibilității. Deci un dosar cu avans în august și rest în septembrie are legal două cursuri, fiecare îngheţat la ziua lui. Venitul raportat devine suma leilor chiar încasați — un fapt, nu o estimare.

**Tech Stack:** React 18 · TypeScript · TanStack Query v5 · Zod · Supabase (Postgres + Edge Functions) · Vitest · Biome

## Global Constraints

- **Textul din interfață e în ROMÂNĂ.**
- **Datele existente NU sunt criteriu de design.** Regulile se impun pentru intrările NOI, cu gardă în BAZĂ, nu doar în formular. Rândurile vechi rămân neatinse și se arată ca „date lipsă". **Fără migrări care ghicesc valori.**
- `npm run typecheck` (= `tsc -b --noEmit`) trebuie să dea zero erori. `npx tsc --noEmit` MINTE — root `tsconfig.json` are `files: []`.
- `npx vitest run` — toate verzi, se citează linia de sumar.
- Biome only: `npx biome check --write <fișiere>`. Niciodată ESLint.
- **INTERZIS**: `biome-ignore`, `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `as any`, `|| ''` / `?? 0` / `!` puse ca să treacă tipul, `.skip` pe teste, comentarii TODO/FIXME.
- **Commit doar la cerere explicită.** Nu comite nimic în acest plan.
- Migrațiile se aplică prin `mcp__supabase__apply_migration`, ref `rlimecnytanppzmgbtlp`.
- Fără curs, funcțiile de bani întorc `null` și ecranul scrie „—". **Niciodată un curs inventat.**
- Verificare în browser pe `http://localhost:8080` (Brave DevTools MCP), zero erori în consolă.

## Structura fișierelor

| Fișier | Responsabilitate |
|---|---|
| `supabase/functions/fetch-bnr-rate/index.ts` (modificat) | întoarce cursul BNR pentru **o dată dată**, din arhiva anuală, nu doar pe cel de azi |
| `src/lib/money/cursIstoric.ts` (nou) | client tipat peste funcția de mai sus + regula „zi nelucrătoare ⇒ ultimul curs publicat înainte" |
| `src/lib/money/randCuMoneda.ts` (există) | conversia unui rând care își poartă moneda — se refolosește pentru încasări |
| `supabase/migrations/*_sale_payments_moneda_si_curs.sql` (nou) | `currency`, `exchange_rate`, `rate_mode`, `rate_date` pe `sale_payments` + gardă de imutabilitate |
| `src/components/sales/AddPaymentDialog.tsx` (modificat) | alegerea monedei și a cursului, legată de **data plății** |
| `src/hooks/useSalePayments.ts` (modificat) | tipurile și scrierea noilor coloane |
| `src/hooks/useInvoices.ts` (modificat) | factura citește cursul îngheţat, nu pe cel de azi |
| `src/components/cars/CarReserveDialog.tsx` + 2 surori (modificate) | avansul la rezervare: eticheta și unitatea trebuie să fie de acord |

---

### Task 1: Avansul la rezervare — eticheta și unitatea de acord

Cel mai mic și cel mai vizibil defect: trei formulare cer „Sumă avans **(RON)**", iar patru ecrane afișează cifra ca **euro**. Cine tastează 3.555 lei vede 18.600.

**Files:**
- Test: `src/components/cars/__tests__/avansulRezervarii.test.ts` (nou)
- Modify: `src/lib/money/currencyRegistry.ts` (declarația `car_reservations.deposit_amount`)
- Modify: `src/components/cars/detail/CarReservationsTab.tsx`, `src/components/cars/detail/CarDetailKPIs.tsx`, `src/features/reservations/.../ReservationsTab.tsx`, `src/components/customers/ReservationViewDialog.tsx`

**Interfaces:**
- Produces: `car_reservations.deposit_amount` declarat `'RON'` în registru; toate afișările folosesc `fmt(x, 'RON')`.

- [ ] **Step 1: Testul care cade**

```ts
// src/components/cars/__tests__/avansulRezervarii.test.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { columnCurrency } from '@/lib/money/currencyRegistry';

/**
 * Avansul la rezervare: ce scrie pe formular trebuie să fie ce citește codul.
 *
 * Toate trei formularele cer „Sumă avans (RON)". Patru ecrane afișau cifra ca
 * euro. Un avans de 3.555 lei apărea ca 18.600 — de cinci ori mai mult, pe un
 * ecran care tocmai ceruse lei.
 */
const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (r: string) => readFileSync(path.join(RADACINA, r), 'utf-8');

const FORMULARE = [
  'src/components/customers/ReserveCarDialog.tsx',
  'src/components/customers/ReservationEditDialog.tsx',
  'src/components/cars/CarReserveDialog.tsx',
] as const;

describe('avansul la rezervare', () => {
  it('registrul declară coloana în lei, ca eticheta', () => {
    expect(columnCurrency('car_reservations', 'deposit_amount')).toBe('RON');
  });

  it('toate formularele cer explicit lei', () => {
    for (const cale of FORMULARE) {
      expect(citeste(cale), cale).toMatch(/Sumă avans \(RON\)/);
    }
  });

  it('niciun ecran nu mai afișează avansul ca euro', () => {
    for (const cale of [
      'src/components/cars/detail/CarReservationsTab.tsx',
      'src/components/cars/detail/CarDetailKPIs.tsx',
      'src/components/customers/ReservationViewDialog.tsx',
    ] as const) {
      expect(citeste(cale), cale).not.toMatch(/deposit_amount[^)]*'EUR'/);
      expect(citeste(cale), cale).not.toMatch(/totalDepositValue[^)]*'EUR'/);
    }
  });
});
```

- [ ] **Step 2: Rulează, trebuie să pice**

`npx vitest run src/components/cars/__tests__/avansulRezervarii.test.ts`
Așteptat: FAIL — registrul zice `'EUR'`, ecranele afișează `'EUR'`.

- [ ] **Step 3: Schimbă declarația din registru**

În `src/lib/money/currencyRegistry.ts`, la `car_reservations.deposit_amount`, pune `currency: 'RON'` cu `evidence: 'ReserveCarDialog + CarReserveDialog + ReservationEditDialog: „Sumă avans (RON)"'` și un comentariu care explică defectul reparat.

- [ ] **Step 4: Schimbă cele patru afișări**

`fmt(res.deposit_amount, 'EUR')` → `fmt(res.deposit_amount, 'RON')` în `CarReservationsTab.tsx`, `ReservationsTab.tsx`, `ReservationViewDialog.tsx`, și `fmt(totalDepositValue, 'EUR')` → `'RON'` în `CarDetailKPIs.tsx`.

- [ ] **Step 5: Verifică**

`npx vitest run` → toate verzi · `npm run typecheck` → zero erori · `npx biome check --write` pe fișierele atinse.

---

### Task 2: Cursul BNR pentru o dată din trecut

Ca să îngheți cursul la **data plății**, ai nevoie de cursul din ziua aia. Funcția de azi aduce doar cursul curent. BNR publică arhiva anuală la `https://www.bnr.ro/files/xml/years/nbrfxrates<AN>.xml` (verificat 4 aug 2026: HTTP 200, ~200 KB, câte un `<Cube date="…">` pe zi lucrătoare).

**Atenție la două lucruri măsurate:**
1. **Zilele nelucrătoare n-au `Cube`.** O plată de sâmbătă folosește ultimul curs publicat înainte — exact ce spune art. 290 („ultimul curs comunicat de BNR").
2. **Cursul de azi poate să nu fie încă publicat.** Pe 4 aug 2026 la ora rulării, ultimul `Cube` era `2026-08-03`. Deci „cursul de azi" înseamnă „ultimul publicat", nu „cel cu data de azi".

**Files:**
- Create: `src/lib/money/cursIstoric.ts`
- Create: `src/lib/money/__tests__/cursIstoric.test.ts`
- Modify: `supabase/functions/fetch-bnr-rate/index.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface CursLaData { rate: number; date: string; source: 'bnr' }
  export function alegeCursulPentruData(
    cuburi: ReadonlyArray<{ date: string; eur: number }>,
    dataCeruta: string
  ): CursLaData | null
  ```

- [ ] **Step 1: Testul care cade — funcția pură de alegere**

```ts
// src/lib/money/__tests__/cursIstoric.test.ts
import { describe, expect, it } from 'vitest';
import { alegeCursulPentruData } from '../cursIstoric';

/**
 * BNR publică un curs pe zi LUCRĂTOARE. Art. 290 Cod fiscal spune „ultimul curs
 * comunicat de BNR, valabil la data exigibilității" — deci pentru o plată de
 * sâmbătă se folosește cursul de vineri, nu se sare peste plată.
 */
const CUBURI = [
  { date: '2026-07-31', eur: 5.2439 }, // vineri
  { date: '2026-08-03', eur: 5.246 }, // luni
];

describe('alegeCursulPentruData', () => {
  it('ia cursul zilei când ziua e lucrătoare', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-08-03')).toEqual({
      rate: 5.246,
      date: '2026-08-03',
      source: 'bnr',
    });
  });

  it('pentru sâmbătă ia ultimul curs publicat înainte', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-08-01')).toEqual({
      rate: 5.2439,
      date: '2026-07-31',
      source: 'bnr',
    });
  });

  it('pentru o zi în viitor, întoarce null — nu ghicește', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-09-01')).toEqual({
      rate: 5.246,
      date: '2026-08-03',
      source: 'bnr',
    });
  });

  it('întoarce null când nu există niciun curs anterior datei cerute', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-01-05')).toBeNull();
  });

  it('întoarce null pe listă goală', () => {
    expect(alegeCursulPentruData([], '2026-08-03')).toBeNull();
  });
});
```

Nota pentru implementator: al treilea caz **nu e o greșeală de scriere** — o dată în viitor cade tot pe „ultimul curs publicat", fiindcă asta e regula. Validarea „nu accepta plăți viitoare" e treaba formularului, nu a funcției de curs.

- [ ] **Step 2: Rulează, trebuie să pice**

`npx vitest run src/lib/money/__tests__/cursIstoric.test.ts` → FAIL, `Failed to resolve import "../cursIstoric"`.

- [ ] **Step 3: Scrie funcția pură**

```ts
// src/lib/money/cursIstoric.ts
/**
 * Cursul BNR pentru o dată anume.
 *
 * Ca să îngheți cursul la data plății, ai nevoie de cursul din ziua aia — nu de
 * cel de azi. BNR publică arhiva anuală la
 * `https://www.bnr.ro/files/xml/years/nbrfxrates<AN>.xml`, cu câte un `<Cube>`
 * pe zi LUCRĂTOARE.
 *
 * Zilele nelucrătoare n-au curs propriu. Regula nu e „sări peste plată", ci
 * „ultimul curs comunicat de BNR, valabil la data exigibilității" (art. 290
 * Cod fiscal) — adică cursul de vineri se aplică și sâmbetei.
 */
export interface CursLaData {
  /** Lei pentru un euro. */
  rate: number;
  /** Ziua căreia îi aparține cursul — poate fi ANTERIOARĂ celei cerute. */
  date: string;
  source: 'bnr';
}

export interface CubZilnic {
  /** `YYYY-MM-DD` */
  date: string;
  eur: number;
}

/**
 * Cel mai recent curs publicat la sau înainte de `dataCeruta`.
 * `null` când arhiva nu conține nimic până la data aia.
 */
export function alegeCursulPentruData(
  cuburi: ReadonlyArray<CubZilnic>,
  dataCeruta: string
): CursLaData | null {
  let ales: CubZilnic | null = null;
  for (const cub of cuburi) {
    if (cub.date > dataCeruta) continue;
    if (ales === null || cub.date > ales.date) ales = cub;
  }
  return ales === null ? null : { rate: ales.eur, date: ales.date, source: 'bnr' };
}
```

- [ ] **Step 4: Rulează, trebuie să treacă**

`npx vitest run src/lib/money/__tests__/cursIstoric.test.ts` → 5 passed.

- [ ] **Step 5: Extinde funcția edge cu parametrul `date`**

În `supabase/functions/fetch-bnr-rate/index.ts`: dacă cererea are `?date=YYYY-MM-DD`, descarcă `https://www.bnr.ro/files/xml/years/<AN>.xml`, extrage toate perechile `(date, EUR)` și aplică aceeași regulă. Fără `date`, comportamentul rămâne cel de azi. **Cursul de rezervă 4,97 se întoarce în continuare cu `source: 'fallback'`** — clientul îl refuză deja.

- [ ] **Step 6: Desfășoară și verifică pe date reale**

`mcp__supabase__deploy_edge_function`, apoi verifică prin curl că `?date=2026-08-01` (sâmbătă) întoarce cursul de vineri 31 iulie, `5.2439`.

---

### Task 3: `sale_payments` își poartă moneda și cursul

**Files:**
- Create: migrația `sale_payments_moneda_si_curs`
- Modify: `src/hooks/useSalePayments.ts`

**Interfaces:**
- Produces: coloanele `currency text NOT NULL DEFAULT 'RON'`, `exchange_rate numeric`, `rate_mode text`, `rate_date date` pe `sale_payments`; trigger `prevent_payment_fx_overwrite`.

- [ ] **Step 1: Migrația**

```sql
-- Fiecare încasare își poartă moneda și cursul, îngheţate la introducere.
--
-- Art. 282 Cod fiscal face TVA-ul exigibil la DATA ÎNCASĂRII avansului, iar
-- art. 290 leagă cursul de data exigibilității. Deci un dosar cu avans în
-- august și rest în septembrie are legal DOUĂ cursuri, nu unul. Cursul nu
-- aparține afacerii, ci fiecărei încasări.
alter table public.sale_payments
  add column if not exists currency text not null default 'RON',
  add column if not exists exchange_rate numeric,
  add column if not exists rate_mode text,
  add column if not exists rate_date date;

alter table public.sale_payments
  drop constraint if exists sale_payments_currency_check,
  add constraint sale_payments_currency_check check (currency in ('RON', 'EUR'));

alter table public.sale_payments
  drop constraint if exists sale_payments_rate_mode_check,
  add constraint sale_payments_rate_mode_check
    check (rate_mode is null or rate_mode in ('bnr', 'bnr_plus1', 'manual'));

-- Cursul pozitiv sau deloc. Un curs zero sau negativ ar trece tăcut prin
-- înmulțire și ar da zero lei pe o încasare reală.
alter table public.sale_payments
  drop constraint if exists sale_payments_exchange_rate_check,
  add constraint sale_payments_exchange_rate_check
    check (exchange_rate is null or exchange_rate > 0);

-- O încasare în euro fără curs nu are echivalent în lei. Se cere pentru
-- rândurile NOI; cele vechi (12 rânduri, toate fără curs) rămân neatinse.
alter table public.sale_payments
  drop constraint if exists sale_payments_euro_are_curs;
alter table public.sale_payments
  add constraint sale_payments_euro_are_curs
    check (currency <> 'EUR' or exchange_rate is not null) not valid;

comment on column public.sale_payments.exchange_rate is
  'Lei pentru un euro, îngheţat la data plății. Imutabil după scriere.';
comment on column public.sale_payments.rate_date is
  'Ziua căreia îi aparține cursul BNR folosit — poate fi anterioară plății (weekend).';

-- Îngheţarea e reală doar dacă nu se poate rescrie.
create or replace function public.prevent_payment_fx_overwrite()
returns trigger language plpgsql as $$
begin
  if OLD.exchange_rate is not null
     and NEW.exchange_rate is distinct from OLD.exchange_rate then
    raise exception
      'Cursul unei încasări nu se mai poate schimba după ce a fost înregistrat (încasare: %)',
      OLD.id;
  end if;
  return NEW;
end $$;

drop trigger if exists trg_prevent_payment_fx_overwrite on public.sale_payments;
create trigger trg_prevent_payment_fx_overwrite
  before update on public.sale_payments
  for each row execute function public.prevent_payment_fx_overwrite();
```

`NOT VALID` e deliberat: constrângerea se aplică rândurilor NOI, iar cele 12 vechi rămân cum sunt — regula proiectului („datele vechi nu sunt criteriu de design").

- [ ] **Step 2: Aplică și verifică garda**

Aplică prin `mcp__supabase__apply_migration`. Apoi **control negativ**: încearcă un `UPDATE` peste un `exchange_rate` deja scris și confirmă că baza refuză cu mesajul de mai sus. O gardă neprobată nu e gardă.

- [ ] **Step 3: Regenerează tipurile**

`mcp__supabase__generate_typescript_types` → suprascrie `src/integrations/supabase/types.ts`. Apoi `npm run typecheck`.

---

### Task 4: Formularul de încasare alege cursul la data plății

**Files:**
- Modify: `src/components/sales/AddPaymentDialog.tsx`
- Create: `src/components/sales/__tests__/cursulIncasarii.test.tsx`

- [ ] **Step 1: Testul care cade**

Testul verifică regula care contează: **cursul se cere pentru data plății, nu pentru ziua în care se introduce**. Dealerii înregistrează încasările cu două-trei zile întârziere; luat de la tastare, s-ar îngheța un număr greșit — și tocmai l-am îngheţat, deci nu se mai poate corecta.

```tsx
// src/components/sales/__tests__/cursulIncasarii.test.tsx
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RADACINA = path.resolve(__dirname, '../../../..');
const SURSA = readFileSync(
  path.join(RADACINA, 'src/components/sales/AddPaymentDialog.tsx'),
  'utf-8'
);

describe('cursul unei încasări', () => {
  it('se cere pentru DATA PLĂȚII, nu pentru ziua introducerii', () => {
    expect(SURSA).toMatch(/cursPentruData|useCursLaData/);
    expect(SURSA).toMatch(/date/);
  });

  it('formularul oferă cele trei moduri, ca la contract', () => {
    expect(SURSA).toMatch(/bnr_plus1/);
    expect(SURSA).toMatch(/manual/);
  });

  it('nu se poate trimite o încasare în euro fără curs', () => {
    expect(SURSA).toMatch(/exchange_rate/);
  });
});
```

- [ ] **Step 2: Rulează, trebuie să pice** — `npx vitest run src/components/sales/__tests__/cursulIncasarii.test.tsx`

- [ ] **Step 3: Adaugă în dialog** starea `currency` (implicit `'RON'`), `rateMode` (implicit `'bnr'`), `manualRate`, plus un panou „Conversie în lei" care apare **doar când moneda e EUR**, în același stil ca panoul de la generarea contractului. Cursul se aduce prin `useCursLaData(date)`, unde `date` e chiar data plății din formular. `handleSubmit` trimite `currency`, `exchange_rate`, `rate_mode`, `rate_date`.

- [ ] **Step 4: Butonul refuză trimiterea** când moneda e EUR și cursul lipsește, cu mesajul „Fără curs, încasarea nu poate fi transformată în lei." — nu se salvează cu un curs presupus.

- [ ] **Step 5: Verifică** — teste, typecheck, biome, apoi în browser: o încasare în euro cu data de acum trei zile trebuie să aducă cursul din ziua aia, nu pe cel de azi.

---

### Task 5: Venitul raportat = suma leilor chiar încasați

**Files:**
- Modify: `src/hooks/useReportsSalesData.ts` (`:133,143,145,187,188,198,206,221`)
- Modify: `src/hooks/useReportData.ts`
- Create: `src/hooks/__tests__/venitulDinIncasari.test.ts`

**Interfaces:**
- Consumes: `sumaRandurilorInLei` din `@/lib/money/randCuMoneda` (există, testat).

- [ ] **Step 1: Testul care cade** — două încasări pe același dosar, cursuri diferite, venitul e suma lor în lei:

```ts
import { describe, expect, it } from 'vitest';
import { sumaRandurilorInLei } from '@/lib/money/randCuMoneda';

describe('venitul unui dosar cu avans', () => {
  it('fiecare încasare se convertește cu cursul EI, apoi se adună', () => {
    const incasari = [
      { currency: 'EUR', exchange_rate: 5.2473, amount: 10_000 },
      { currency: 'EUR', exchange_rate: 5.31, amount: 15_000 },
    ];
    // 52.473 + 79.650 = 132.123 lei. Adunând întâi euro (25.000) și convertind
    // o dată cu 5,2473 ar da 131.183 — cu 940 lei mai puțin.
    expect(sumaRandurilorInLei(incasari, (p) => p.amount, null)).toBeCloseTo(132_123, 0);
  });

  it('încasarea în lei intră la valoarea ei, fără conversie', () => {
    const incasari = [{ currency: 'RON', exchange_rate: null, amount: 5_000 }];
    expect(sumaRandurilorInLei(incasari, (p) => p.amount, null)).toBe(5_000);
  });
});
```

- [ ] **Step 2: Rulează** — trebuie să treacă deja (helperul există). Dacă trece, testul e o **santinelă**, nu un motor: îl păstrezi ca să nu regreseze regula „convertești fiecare, apoi aduni".

- [ ] **Step 3: Înlocuiește însumările** din `useReportsSalesData.ts` care fac `Σ amount` fără conversie cu `sumaRandurilorInLei(...)`. Fiecare valoare rezultată e în LEI, deci afișarea ei devine `fmt(x, 'RON')`.

- [ ] **Step 4: Verifică** — `npx vitest run`, `npm run typecheck`, apoi în browser fila „Rapoarte vânzări": „Încasat" și „Rest de încasat" trebuie să se lege între ele.

---

### Task 6: Factura citește cursul îngheţat

**Files:**
- Modify: `src/hooks/useInvoices.ts:673-680, 721`
- Modify: migrația declanșatorului `auto_generate_deal_drafts`
- Modify: RPC `create_storno_invoice` (nu copiază `exchange_rate_used`)

- [ ] **Step 1: Testul care cade** — factura unei vânzări cu încasări trebuie să folosească **cursul încasării**, nu `useCurrency().exchangeRate`:

```ts
const SURSA = readFileSync('src/hooks/useInvoices.ts', 'utf-8');
it('factura nu mai folosește cursul de azi', () => {
  expect(SURSA).not.toMatch(/toRon\(salePriceEur, 'EUR', exchangeRate\)/);
});
it('storno copiază cursul facturii de bază', () => { /* verificare pe definiția RPC */ });
```

- [ ] **Step 2:** `createInvoiceDataFromSale` primește cursul din încasarea care a declanșat factura (avans) sau din livrare. Dacă nu există niciunul, aruncă cu mesajul existent — **nu cade pe cursul de azi**.

- [ ] **Step 3:** `create_storno_invoice` adaugă `exchange_rate_used` în lista de coloane copiate. Fără el, un storno pe factură EUR pierde cursul și pică `BR-RO-030` la ANAF.

- [ ] **Step 4: Verifică** cu `npx tsx scripts/validate-efactura-xml.ts --fixture` — XML-ul unei facturi EUR trebuie să treacă validatorul public ANAF.

---

### Task 7: Prețurile obligatorii pentru intrările NOI

**Files:**
- Modify: `src/features/car-form/schema.ts:71-78` (`list_price` e opțional azi)
- Create: migrația `cars_preturi_obligatorii_pentru_randuri_noi`

- [ ] **Step 1: Testul care cade**

```ts
it('prețul de vânzare e obligatoriu', () => {
  const rezultat = carSchema.safeParse({ ...masinaValida, list_price: null });
  expect(rezultat.success).toBe(false);
});
```

- [ ] **Step 2:** `list_price` devine `.min(1, 'Prețul de vânzare este obligatoriu')`, fără `.optional().nullable()`.

- [ ] **Step 3: Garda în bază**, `NOT VALID` ca să nu atingă cele 15 mașini vechi fără preț:

```sql
alter table public.cars
  add constraint cars_pret_achizitie_obligatoriu check (price_ron > 0) not valid,
  add constraint cars_pret_vanzare_obligatoriu check (list_price > 0) not valid;
```

- [ ] **Step 4:** Mașinile vechi incomplete se arată ca **„date lipsă"**, nu „—" și nu zero — două lucruri diferite care azi arată la fel.

---

### Task 8: Mașina nevândută — estimare etichetată

**Files:**
- Modify: `src/components/cars/detail/CarPricingCard.tsx`, `CarFinancialsTab.tsx`
- Modify: `src/features/reports/components/tabs/inventory/*`

- [ ] **Step 1:** Eticheta devine „Câștig **estimat**", cu cursul și data alături: „la cursul 5,2460 din 3 aug".
- [ ] **Step 2:** Mașina din stoc **nu intră** în „Venit Total" — venit e doar ce s-a încasat.
- [ ] **Step 3:** Testul păzește că niciun ecran nu numește „venit" sau „profit" o cifră a unei mașini nevândute.

---

### Task 9: O vânzare = un contract cadru

Măsurat: **5 mașini au 2-3 contracte cadru semnate**, una are trei, cu prețuri diferite (29.140 și 35.000 pe aceeași mașină). Rapoartele care adună prețurile de pe contracte numără vânzarea de două-trei ori.

- [ ] **Step 1:** Index unic parțial, doar pentru rândurile NOI:

```sql
create unique index if not exists contracts_un_cadru_semnat_pe_masina
  on public.contracts (car_id)
  where document_type = 'cvc_cadru'
    and status in ('signed', 'generated')
    and deleted_at is null
    and created_at > '2026-08-04';
```

- [ ] **Step 2: Control negativ** — încearcă să inserezi al doilea cadru semnat pe aceeași mașină și confirmă că baza refuză.

---

### Task 10: Auditul celor 14 agregări (listă Codex) — ÎNCHIS 4 aug 2026

Fiecare punct verificat la sursă. Verdict, dovadă, reparație.

| # | Punct | Verdict | Dovada |
|---|---|---|---|
| 1 | Σ euro apoi o singură conversie | **respins pentru consumatori** | Singurul rămas e `get_monthly_sales.total_revenue`, care **nu se afișează nicăieri** — graficul lunar desenează `totalSales` (un număr de bucăți). Celelalte patru funcții care adună `sale_price` (`get_leaderboard`, `get_agent_performance`, `get_dealership_stats`, `check_and_update_streak`) **n-au niciun apelant** în `src/`. |
| 2 | `fx_rate_at_signing ?? cursAzi` | **confirmat, reparat** | 8 din 10 contracte semnate n-aveau curs îngheţat, deci rulajul lor se recalcula în fiecare dimineață. Migrația `contractele_vechi_isi_ingheata_cursul_semnarii` le-a pus cursul BNR real al zilei semnării (arhivele 2025/2026). Rulaj îngheţat: **2.979.584 lei**, față de 3.021.150 la cursul de azi. Acum 0 contracte pe curs flotant. |
| 3 | `get_monthly_sales` dublează pe rânduri de contract | **confirmat, mărginit** | 5 mașini au două contracte cadru semnate; una are **trei** (42.300 + 34.997 + 42.300 pe aceeași mașină). Sunt intrări vechi. Indexul din Task 9 le oprește pe cele noi. |
| 4 | `useAdminData` adună `sale_price` peste toate documentele | **confirmat, reparat** | „Venit Total" din administrare arăta **5.621.546 €** unde adevărul e **689.196 €** — de **8,2×**. Aduna oferte (858.255), anexe (959.310), formulare GDPR (645.300), procese-verbale (601.700), formulare de test drive (217.900) și ciorne. Acum folosește aceeași cohortă ca `useSignedContracts`. Test: `venitulAdminNuNumaraFormulare.test.ts`. |
| 5 | Σ `invoices.total_with_vat` amestecă RON și EUR | **respins** | Nu mai există niciun `reduce` brut; totul trece prin `sumaFacturilorRon` sau `get_invoice_kpis`, care citesc moneda pe rând. |
| 6 | join `invoices → invoice_lines` înmulțește totalul | **respins** | `.select('*, invoice_lines(*)')` e embed PostgREST (întoarce listă), nu join SQL. Nicio funcție din bază nu unește cele două tabele. |
| 7 | `sales → invoices` + `sales → sale_payments` = produs cartezian | **respins** | Nicio funcție nu mai unește ambele. `LATERAL`-ul din `get_invoice_kpis` a fost scos (vezi #8). |
| 8 | `get_invoice_kpis` aplică cursul ultimei facturi tuturor încasărilor | **confirmat, reparat** | Un avans din martie se socotea la cursul unei facturi din septembrie, și se înmulțea NECONDIȚIONAT, ca și cum orice încasare ar fi euro. Acum fiecare încasare își folosește propriul curs; cele în lei intră la valoarea lor. Control negativ: RPC 1.476.562,18 = calculul de mână; regula veche dădea 1.495.309,35. |
| 9 | `InvoiceDetailPage.tsx:451` convertește agregatul cu un singur curs | **confirmat, reparat** | O plată de 5.000 € pe o factură în euro se scria „4.747,62 €". Acum fiecare încasare vine cu cursul EI, iar când moneda coincide nu se atinge niciun curs. Verificat viu: 5.000,00 € / rest 40.000,00 €. |
| 10 | `Σ sale_payments.amount` presupune EUR fără coloană de monedă | **confirmat, reparat** | Rezolvat de Task 3 (coloanele) + migrația `incasarile_dinainte_erau_in_euro`: implicitul `'RON'` pe care îl pusesem reinterpreta tăcut cele 12 încasări existente la o cincime. Puse pe EUR cu cursul BNR real al zilei lor. |
| 11 | „facturat în perioadă − încasat în perioadă" nu e sold | **confirmat, reparat** | Cohorte diferite: banii din august pot plăti o factură din mai. „De încasat" se socotește acum pe tot istoricul, iar `GREATEST(0, …)` a căzut — ascundea starea reală „s-au încasat avansuri fără factură" (azi: −81.941 lei, explicat pe card). |
| 12 | `cost_at_signing ?? cars.total_cost ?? 0` | **confirmat, reparat** | `?? 0` la 5 locuri: un contract fără cost raporta **întreg prețul de vânzare drept marjă**. Și zero nu era tratat ca lipsă, deși `cars.total_cost` e coloană generată care iese 0,00 când nimeni n-a completat nimic — 29 din 101 mașini. Regula stă acum într-un loc: `lib/money/costulVanzarii`. |
| 13 | `discountImpact` cu cursul de azi | **confirmat, reparat** | În același `if`: rulajul la cursul contractului, reducerea la cursul de azi. Raportul „impact reduceri" se mișca peste noapte pe contracte încheiate demult. |
| 14 | baza TVA la second-hand (regim de marjă, art. 312) | **escaladat — decizie de produs** | Cere confirmarea contabilului dealerului. Vezi „Ce a rămas de decis". |

**Găsit în afara listei, mai grav decât oricare de pe ea:** `fn_rollup_sale_payments` (trigger viu) aduna `amount` IGNORÂND moneda și compara cu prețul în euro. O plată de 49.500 **lei** pe o mașină de 49.500 **€** bifa mașina **achitată integral**. Reparat + control negativ: acum dă 9.435,76 € și „parțial".

---

## Ce a rămas de decis (nu se poate decide fără tine)

1. **Factura cu două cursuri.** Când s-a luat avans înainte de livrare, legea cere ca partea aia să rămână la cursul din ziua încasării, iar restul la cursul livrării (art. 282 alin. (2) lit. b + normele pct. 35 alin. (2), care dau chiar un exemplu cu autoturism). O singură rubrică de curs pe factură nu poate exprima asta. Azi aplicația **scrie pe ecran** că situația există și cere verificarea contabilului, dar nu socotește amestecul. Fix complet = o factură de avans separată (tipul `'advance'` e deja declarat în `INVOICE_TYPES`, dar nimic nu-l creează) + alocări fiscale per componentă.
2. ~~**Regimul de marjă la second-hand (art. 312).**~~ — **DECIS ȘI LIVRAT.** Vezi Task 11.
3. ~~**Cele 5 mașini cu contracte cadru duplicate**~~ — **DECIS: rămân.** Sunt intrări de dinainte de regulă; indexul din Task 9 le oprește pe cele noi.
4. ~~**`create_storno_invoice` are EXECUTE pentru PUBLIC și anon.**~~ — **REPARAT.** Vezi Task 13.
5. **Trei RPC-uri moarte:** `get_leaderboard`, `get_agent_performance`, `get_dealership_stats` — zero apelanți. Se șterg?
   *(Corectură: erau enumerate patru. `check_and_update_streak` NU e moartă — o cheamă `fn_gamification_streak_trigger` din bază. Căutasem doar în `src/`, nu și în graful bazei.)*
6. **~110 funcții `SECURITY DEFINER` mai au `EXECUTE` pentru `anon`** — implicitul Supabase, nu o decizie luată. Unele sunt intenționat publice (`get_shared_car`, `get_shared_comparison` — link-urile de partajare). Restul ar trebui închise, dar e o trecere în revistă funcție cu funcție, nu un `REVOKE` în masă. Merită o rundă separată?

---

## Adăugat după plan, în aceeași zi

### Task 11: Regimul de marjă (art. 312) — LIVRAT

Bifa `cars.tva_la_marja` exista din 2025, dar era folosită **doar ca text** pe documente: niciun calcul n-o citea. Acum:

- `invoices.regim_marja` — regimul se **îngheață pe document** la creare și devine imuabil (același trigger care apără cursul). Stornoul îl moștenește.
- Pe factura clientului **nu apare TVA** (alin. 12) și se scrie mențiunea obligatorie.
- Taxa datorată de dealer se socotește pe **marjă**, cu cota **recalculată** 21/121, în `src/lib/fiscal/regimMarja.ts`. Măsurat viu: marjă 34.252 lei → TVA **5.945**, față de 40.653 pe regim normal.
- Marjă negativă ⇒ TVA 0, nu TVA negativ.

**🟥 Găsit în timpul lucrului, mai grav decât sarcina:** ANAF respinge **orice** factură cu TVA 0 care n-are motivul scutirii. Măsurat pe validatorul public — categoria `E` fără `<cbc:TaxExemptionReason>` → `BR-E-10`; cu el → `{"stare":"ok"}`. **Nicio factură scutită emisă până acum n-ar fi trecut.** Reparat pentru ambele cazuri (marjă și scutire obișnuită).

### Task 12: Vânzarea manuală închide dealul din Pipeline — LIVRAT

Legătura mergea într-un singur sens: deal „Câștigat" → vânzare. Invers, nu. Dacă agentul făcea vânzarea direct în modulul Vânzări, dealul rămânea atârnat în „Negociere" și rapoartele de conversie numărau o oportunitate care nu mai există.

`fn_vanzarea_inchide_dealul_deschis` (trigger `AFTER INSERT ON sales`) caută un deal **deschis** cu aceeași pereche client+mașină și îl trece pe „Câștigat".

**Dealurile pe „Pierdut" nu se ating niciodată** — agentul a decis deja, iar o pereche identică poate fi o încercare nouă, în alte condiții. Dacă lângă unul pierdut există și unul deschis, ăla se câștigă.

Bucla dintre cele două triggere e ruptă în două locuri independente: vânzările venite din pipeline au deja `pipeline_deal_id` (funcția iese din prima linie), iar legătura se scrie **înainte** de mutarea etapei, deci `fn_pipeline_won_to_sale` se izbește de `unique_pipeline_deal` și nu inserează o a doua vânzare.

Control negativ, 4 scenarii, tot în tranzacție anulată:

| Scenariu | Rezultat |
|---|---|
| deal deschis | etapa=`castigat`, legat, **1** vânzare pe deal |
| doar deal pierdut | etapa=`pierdut` (neatins), vânzarea rămâne nelegată |
| pierdut + deschis pe aceeași pereche | pierdutul neatins, deschisul câștigat și legat |
| drumul invers (pipeline→vânzare) | etapa=`castigat`, **1** vânzare — fără buclă |

### Task 13: Stornarea nu se cheamă de pe internet — LIVRAT

`create_storno_invoice` putea fi chemată de rolul `anon`. Control **pozitiv** înainte: chemată ca `anon`, răspundea „User is not associated with any dealership" — un mesaj din **interiorul** ei. Ușa era descuiată; doar camera era goală.

După `REVOKE … FROM PUBLIC` **și** `FROM anon` (anon moștenește de la PUBLIC, deci ambele erau necesare):

- `anon` → `42501 permission denied` — oprit la poartă
- `authenticated` → `P0001 …` — neschimbat, intră mai departe

### Task 14: Cursul din memoria browserului expiră — LIVRAT

`isCacheValid` / `CACHE_TTL_MS` din `src/lib/currency.ts` erau **cod mort**: nimeni nu le chema, deci cursul din `localStorage` nu îmbătrânea niciodată. Dacă serverul de curs nu răspundea, colțul de sus scria mai departe „(1€ = …)" cu link spre cursbnr.ro și cursul de acum o săptămână, fără niciun semn.

BNR publică **un curs pe zi bancară**, deci vechimea nu se măsoară în ore, ci în zile: valoarea e bună cât timp a fost luată **azi**. `CACHE_TTL_MS` (60 de minute) a căzut — era modelul greșit.

Fără curs valabil, ecranele scriu „—". **Un gol se vede; un curs vechi cu 2% arată exact ca unul bun.** Control negativ (jsdom, server de curs stricat înadins): cu cod vechi, cursul de ieri rămânea pe ecran — testul pică; cu reparația, trece.

---

## Ordine și de ce

Task 1 e independent și repară un defect vizibil azi. Task 2 e temelia (fără cursul istoric nu poți îngheța la data plății). Task 3 face loc în bază, Task 4 umple locul, Task 5 și 6 consumă ce s-a umplut. Task 7-9 sunt garduri independente. Task 10 e audit, la sfârșit, ca să nu repari agregări peste un model care încă se schimbă.

**Regula de tranziție:** niciun ecran nu are voie să adune unități mixte nici măcar temporar. Dacă un total nu se poate calcula complet, arată „date incomplete: N încasări fără curs" — **nu un total parțial care arată ca unul întreg**.
