import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DeleteBlocker } from '../DeleteBlockersList';
import { CUVINTE_DE_PIEDICA, DeleteBlockersList } from '../DeleteBlockersList';

/**
 * 🟥 Ce se vedea
 *
 * Deschizi fişa unui client, apeşi „Şterge". Fereastra spune că nu e nimic în
 * cale. Apeşi butonul roşu şi primeşti o eroare de bază de date, brută:
 * `violates foreign key constraint "cars_sold_to_fkey"`. Fără nume de maşină,
 * fără link, fără ce să faci mai departe.
 *
 * Măsurat 22 aug 2026, în tranzacţie anulată: fereastra a răspuns `[]`,
 * ştergerea a fost oprită cu `23503`. Trei clienţi din 14 erau aşa.
 *
 * # De ce
 *
 * Piedica era reală, dar trăia DOAR în cheia străină. Funcţia care adună
 * piedicile ca să i le arate omului nu se uita niciodată la ea.
 *
 * # Şi partea care se poate repeta
 *
 * Baza scrie un cuvânt (`entity_type`) pentru fiecare fel de piedică. Ecranul
 * ţine o listă scrisă de mână cu cuvintele pe care le ştie. Când baza învaţă un
 * cuvânt nou şi ecranul nu, rândul nu se randează greşit — ecranul **crapă**
 * (`AGGREGATE_META[cuvânt]` e `undefined`, iar `.plural` pe `undefined` aruncă).
 *
 * Comparaţie: bucătăria trimite o farfurie cu un fel nou, iar chelnerul caută
 * denumirea în lista lui. N-o găseşte şi, în loc să spună „nu ştiu ce e",
 * scapă farfuria pe jos.
 *
 * Proba de mai jos citeşte MIGRĂRILE, nu o copie a lor.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');

describe('🟥 cuvintele bazei şi cele ale ecranului nu se despart', () => {
  const migrari = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  /** Ultima migrare care REscrie funcţia — celelalte sunt istorie. */
  const ultimaCare = (simbol: string): string | undefined =>
    migrari
      .filter((f) =>
        readFileSync(path.join(MIGRARI, f), 'utf8').match(
          new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i')
        )
      )
      .pop();

  const FUNCTII = [
    'get_customer_delete_blockers',
    'get_car_delete_blockers',
    'get_sale_delete_blockers',
    'get_invoice_delete_blockers',
    'get_service_order_delete_blockers',
    'get_lead_delete_blockers',
  ];

  it('fiecare cuvânt scris de bază e cunoscut de ecran', () => {
    const gasite = new Set<string>();
    for (const fn of FUNCTII) {
      const fisier = ultimaCare(fn);
      if (!fisier) continue;
      const sql = readFileSync(path.join(MIGRARI, fisier), 'utf8');
      /* Fiecare ramură de UNION începe cu cuvântul felului de piedică:
         `SELECT\n  'car'::text`. Comentariile se taie întâi — altfel paza se
         sperie de descrierea hoţului. */
      const curat = sql
        .split('\n')
        .map((r) => r.replace(/--.*$/, ''))
        .join('\n');
      for (const m of curat.matchAll(/SELECT\s+'([a-z_]+)'::text/gi)) {
        gasite.add(m[1]);
      }
    }
    expect(gasite.size).toBeGreaterThan(5);
    /* Lista se CITEŞTE din ecran, nu se rescrie aici — altfel proba s-ar uita
       în oglindă şi ar trece verde chiar când cele două s-au despărţit. */
    const necunoscute = [...gasite].filter((c) => !(CUVINTE_DE_PIEDICA as string[]).includes(c));
    expect(necunoscute).toEqual([]);
  });

  it('🟥 maşina vândută e printre cuvintele bazei', () => {
    /* Controlul negativ: scoate ramura `'car'::text` din migrare şi proba cade. */
    const fisier = ultimaCare('get_customer_delete_blockers') as string;
    const sql = readFileSync(path.join(MIGRARI, fisier), 'utf8');
    expect(sql).toMatch(/SELECT\s+'car'::text/i);
    expect(sql).toContain('ca5.sold_to = p_customer_id');
  });
});

describe('DeleteBlockersList randează maşina vândută', () => {
  const masina = (id: string): DeleteBlocker => ({
    entity_type: 'car',
    id,
    label: `Mașină vândută acestui client · Toyota RAV4 · D0312${id}`,
    route: `/masini/${id}`,
    hint: 'schimbă cumpărătorul din pagina mașinii întâi',
  });

  it('o singură maşină se arată pe numele ei, cu îndemn', () => {
    render(
      <DeleteBlockersList
        blockers={[masina('54')]}
        heading="Nu poți șterge clientul:"
        felParinte="client"
      />
    );
    expect(screen.getByText(/Toyota RAV4/)).toBeInTheDocument();
    expect(screen.getByText(/schimbă cumpărătorul/)).toBeInTheDocument();
  });

  it('🟥 două maşini se adună într-un rând, fără să crape ecranul', () => {
    /* Ăsta e rândul care crăpa: `AGGREGATE_META['car']` era `undefined`, iar
       `.plural` pe `undefined` aruncă. Cu O maşină nu se vedea — se intra pe
       ramura „una singură", care nu atinge harta. */
    render(
      <DeleteBlockersList
        blockers={[masina('54'), masina('55')]}
        heading="Nu poți șterge clientul:"
        felParinte="client"
      />
    );
    expect(screen.getByText(/2 mașini vândute/)).toBeInTheDocument();
  });
});

describe('🟥 cuvântul „activă" a rămas după ce regula s-a schimbat', () => {
  /**
   * ## Ce se vedea
   *
   * Fişa maşinii Ford Mustang Mach-E, buton „Şterge". Fereastra scria, printre
   * piedici: **„2 sarcini active"**. Măsurat în bază pe 22 aug 2026, aceleaşi
   * două sarcini: amândouă `completed`. Adică ecranul spunea „active" despre
   * două treburi terminate.
   *
   * ## De ce
   *
   * Până pe 22 aug, doar sarcinile deschise ţineau rândul pe loc. Ownerul a
   * schimbat regula: *„Nimic nu dispare, chiar dacă e finalizată sau anulată.
   * NU poţi face asta, nu e logic să ştergi că rămâne tasku în aer chiar dacă e
   * finalizat."* Baza s-a mutat — `get_car_delete_blockers` nu mai filtrează pe
   * `status` şi scrie „· închisă" pe cele terminate. Cuvântul de pe ecran a
   * rămas în urmă.
   *
   * Comparaţie: ai mutat magazinul peste drum şi ai uitat firma veche pe
   * clădirea goală. Nu e o minciună inventată — e un adevăr expirat.
   *
   * ## De ce contează
   *
   * Rândul adunat („2 sarcini") e singurul loc unde dealerul vede CÂTE sunt.
   * Dacă scrie „active", omul caută în Task-uri filtrul „active", nu găseşte
   * nimic, şi crede că fereastra minte — sau că sarcinile au dispărut.
   */
  const sarcina = (id: string, inchisa: boolean): DeleteBlocker => ({
    entity_type: 'task',
    id,
    label: `Sarcină · test${inchisa ? ' · închisă' : ''}`,
    route: `/sarcini/${id}`,
    hint: 'șterge sarcina întâi — altfel rămâne arătând spre o mașină care nu mai există',
  });

  it('două sarcini ÎNCHISE nu se adună sub cuvântul „active"', () => {
    /* Controlul negativ: pune la loc `plural: 'sarcini active'` în
       `AGGREGATE_META` şi proba cade. */
    render(
      <DeleteBlockersList
        blockers={[sarcina('1', true), sarcina('2', true)]}
        heading="Nu poți șterge această mașină. Există:"
        felParinte="masina"
      />
    );
    expect(screen.getByText('2 sarcini')).toBeInTheDocument();
    expect(screen.queryByText(/sarcini active/)).not.toBeInTheDocument();
  });

  it('rezervarea RĂMÂNE „activă" — acolo baza chiar filtrează', () => {
    /* `get_car_delete_blockers` are `r.released_at IS NULL` pe rezervări. Deci
       cuvântul e adevărat şi nu se atinge. Fără proba asta, „curăţenia" ar
       şterge şi un cuvânt corect. */
    const rezervare = (id: string): DeleteBlocker => ({
      entity_type: 'reservation',
      id,
      label: 'Rezervare activă · Cristina Popa',
      route: `/clienti/${id}`,
      hint: 'eliberează rezervarea din pagina mașinii întâi',
    });
    render(
      <DeleteBlockersList
        blockers={[rezervare('1'), rezervare('2')]}
        heading="Nu poți șterge această mașină. Există:"
        felParinte="masina"
      />
    );
    expect(screen.getByText('2 rezervări active')).toBeInTheDocument();
  });
});

describe('🟥 rândul adunat spunea „clientul" despre orice', () => {
  /**
   * ## Ce se vedea
   *
   * Fişa maşinii Ford Mustang Mach-E, buton „Şterge". Sub rândul adunat scria:
   * **„caută clientul «Ford Mustang Mach-E (2024)» în modulul Task-uri"**.
   * Maşina era numită client.
   *
   * ## De ce
   *
   * Îndemnul era o propoziţie scrisă de mână, cu substantivul lipit în ea:
   * `caută clientul „${parentLabel}"`. Componenta e folosită de ŞASE ferestre
   * (client, maşină, vânzare, factură, comandă de service, lead) — dar ştia
   * numele părintelui, nu FELUL lui. Prima fereastră scrisă a fost cea a
   * clientului, şi cuvântul ei a rămas pentru toate.
   *
   * Comparaţie: un formular tipărit unde scrie deja „Domnul ____". Merge până
   * apare prima doamnă.
   *
   * ## Ce face acum
   *
   * Felul părintelui se dă ca dată, nu ca text — `felParinte="masina"` — iar
   * cuvintele stau într-o singură listă. Prop-ul e OBLIGATORIU: dacă mâine
   * apare a şaptea fereastră, `tsc` o opreşte până spune ce fel de părinte are.
   *
   * ## De ce contează
   *
   * Îndemnul e singura instrucţiune de acolo. Dacă spune „caută clientul"
   * pentru o maşină, dealerul caută în modulul greşit şi crede că fereastra
   * arată o piedică inexistentă.
   */
  const sarcina = (id: string): DeleteBlocker => ({
    entity_type: 'task',
    id,
    label: 'Sarcină · test',
    route: `/sarcini/${id}`,
    hint: null,
  });

  it.each([
    ['masina', 'Ford Mustang Mach-E (2024)', 'caută mașina „Ford Mustang Mach-E (2024)"'],
    ['client', 'Gabriela Munteanu', 'caută clientul „Gabriela Munteanu"'],
    ['vanzare', 'PKR-2026-0002', 'caută vânzarea „PKR-2026-0002"'],
  ] as const)('%s → îndemnul foloseşte cuvântul potrivit', (fel, nume, asteptat) => {
    /* Controlul negativ: pune la loc `caută clientul` fix în componentă şi
       primele două rânduri se ceartă între ele — unul cade obligatoriu. */
    render(
      <DeleteBlockersList
        blockers={[sarcina('1'), sarcina('2')]}
        heading="Nu poți șterge:"
        parentLabel={nume}
        felParinte={fel}
      />
    );
    expect(
      screen.getByText(new RegExp(asteptat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    ).toBeInTheDocument();
  });

  it('când toate piedicile duc în acelaşi loc, pagina e a părintelui potrivit', () => {
    const acelasiLoc = (id: string): DeleteBlocker => ({
      entity_type: 'task',
      id,
      label: 'Sarcină · test',
      route: '/masini/3b4ec307#sarcini',
      hint: null,
    });
    render(
      <DeleteBlockersList
        blockers={[acelasiLoc('1'), acelasiLoc('2')]}
        heading="Nu poți șterge:"
        parentLabel="Ford Mustang Mach-E (2024)"
        felParinte="masina"
      />
    );
    expect(screen.getByText('vezi-le pe pagina mașinii')).toBeInTheDocument();
  });
});

describe('toate cele şase ferestre spun ce fel de părinte au', () => {
  /* Fără proba asta, o fereastră nouă ar putea primi felul greşit prin
     copy-paste şi nimeni n-ar observa — exact aşa a apărut „clientul" pe
     maşină. `tsc` obligă să EXISTE prop-ul; proba asta verifică VALOAREA. */
  const RADACINA = path.resolve(__dirname, '../../..');
  it.each([
    ['components/customers/DeleteCustomerDialog.tsx', 'client'],
    ['components/cars/DeleteCarDialog.tsx', 'masina'],
    ['components/sales/DeleteSaleDialog.tsx', 'vanzare'],
    ['components/invoices/DeleteInvoiceDialog.tsx', 'factura'],
    ['components/service/DeleteServiceOrderDialog.tsx', 'comanda_service'],
    ['components/pipeline/DeleteLeadDialog.tsx', 'lead'],
  ])('%s → %s', (rel, fel) => {
    const sursa = readFileSync(path.join(RADACINA, rel), 'utf8');
    expect(sursa).toContain(`felParinte="${fel}"`);
  });
});
