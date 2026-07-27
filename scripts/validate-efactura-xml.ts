/**
 * Trimite XML-ul generat de aplicație la validatorul PUBLIC al ANAF și
 * raportează exact ce spune ANAF despre el.
 *
 * ## De ce contează
 *
 * Până acum, „e conform" era o părere. Auditurile puteau enumera reguli
 * (BR-CO-09, BR-CL-20, …) dar nimeni nu rulase vreodată XML-ul printr-un
 * validator real, deci fiecare afirmație despre conformitate era speculație.
 *
 * Endpoint-ul de validare al ANAF NU cere autentificare — nici token, nici
 * certificat digital. Se poate rula chiar acum, pe orice factură din bază:
 *
 *   POST https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/FACT1
 *   Content-Type: text/plain
 *   corpul = XML-ul
 *   → {"stare":"ok"}  sau  {"stare":"nok","Messages":[{"message":"…"}]}
 *
 * (Încărcarea propriu-zisă — `upload` — cere OAuth cu certificat calificat
 * înregistrat în SPV. Validarea, nu.)
 *
 * ## Folosire
 *
 *   source .env.local && npx tsx scripts/validate-efactura-xml.ts
 *   … --invoice <uuid>     o singură factură
 *   (implicit)             toate facturile din bază care au linii
 *   … --dump               scrie XML-ul pe disc, lângă raport
 *   … --fixture            nu atinge baza: folosește o factură sintetică, completă
 *
 * `--fixture` e modul în care se verifică generatorul în sine, independent de
 * cât de incomplete sunt datele din bază.
 */

import { writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { generateInvoiceXml } from '../src/lib/efactura/generateInvoiceXml';
import { type InvoiceForXml, mapInvoiceToXmlData } from '../src/lib/efactura/mapInvoiceToXmlData';

const VALIDATOR = 'https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/FACT1';

interface RaspunsValidare {
  stare?: string;
  Messages?: Array<{ message: string }>;
  trace_id?: string;
}

async function valideazaLaAnaf(xml: string): Promise<RaspunsValidare> {
  const raspuns = await fetch(VALIDATOR, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: xml,
  });
  const text = await raspuns.text();
  try {
    return JSON.parse(text) as RaspunsValidare;
  } catch {
    return {
      stare: `necunoscut (http ${raspuns.status})`,
      Messages: [{ message: text.slice(0, 500) }],
    };
  }
}

/**
 * Factură sintetică COMPLETĂ — tot ce cere CIUS-RO, completat corect.
 * Serveşte la a separa două întrebări care altfel se amestecă:
 *   „generatorul e greșit?" vs „datele din bază sunt incomplete?"
 */
function facturaFixture(): { invoice: InvoiceForXml; eticheta: string } {
  return {
    eticheta: 'fixture-completa',
    invoice: {
      invoice_number: 'PKR-2026-000001',
      issue_date: '2026-07-27',
      due_date: '2026-08-26',
      currency: 'RON',
      invoice_type: 'standard',
      payment_method: 'transfer',
      payment_terms: 'Plata în 30 de zile de la emitere',
      notes: null,

      supplier_name: 'Test Dealership SRL',
      supplier_cui: 'RO12345674', // cifră de control validă
      supplier_reg_com: 'J40/1234/2020',
      supplier_address: 'Strada Exemplu 10',
      supplier_city: 'Sector 1',
      supplier_county: 'București',
      supplier_phone: '+40721000000',
      supplier_email: 'contact@example.ro',
      supplier_iban: 'RO49AAAA1B31007593840000',
      supplier_bank: 'Banca Exemplu',

      customer_name: 'Client Exemplu SRL',
      customer_cui: 'RO45123208', // cifră de control validă
      customer_cnp: null,
      customer_address: 'Bulevardul Clientului 5',
      customer_city: 'Cluj-Napoca',
      customer_county: 'Cluj',
      customer_phone: '+40722000000',
      customer_email: 'client@example.ro',

      total_without_vat: 82644.63,
      vat_total: 17355.37,
      total_with_vat: 100000.0,

      invoice_lines: [
        {
          line_no: 1,
          description: 'Autoturism Dacia Duster, an 2024',
          quantity: 1,
          unit_code: 'BUC',
          unit_price: 82644.63,
          vat_rate: 21,
          line_total: 82644.63,
          vat_amount: 17355.37,
          vin: 'UU1HSDCCG12345678',
        },
      ],
    },
  };
}

async function facturiDinBaza(argv: string[]) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Lipsesc VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Rulează: source .env.local && npx tsx …'
    );
  }
  const db = createClient(url, key);

  const idx = argv.indexOf('--invoice');
  const doarUna = idx >= 0 ? argv[idx + 1] : null;

  let q = db
    .from('invoices')
    .select('*, invoice_lines(*)')
    .is('deleted_at', null)
    .order('issue_date', { ascending: false });
  if (doarUna) q = q.eq('id', doarUna);

  const { data, error } = await q;
  if (error) throw error;

  const cuLinii = (data ?? []).filter(
    (f: { invoice_lines?: unknown[] }) => (f.invoice_lines?.length ?? 0) > 0
  );

  const dealershipIds = [
    ...new Set(cuLinii.map((f: { dealership_id: string }) => f.dealership_id)),
  ];
  const { data: dealers } = await db
    .from('dealerships')
    .select(
      'id, company_name, cui, reg_commerce, address, city, county, postal_code, phone, email, bank_accounts'
    )
    .in('id', dealershipIds);
  const dupaId = new Map((dealers ?? []).map((d: { id: string }) => [d.id, d]));

  return cuLinii.map((f) => ({
    eticheta: `${f.invoice_number?.slice(0, 24) ?? f.id} (${f.invoice_type}, ${f.currency})`,
    invoice: { ...f, invoice_lines: f.invoice_lines } as unknown as InvoiceForXml,
    dealership: dupaId.get(f.dealership_id) ?? null,
  }));
}

async function main() {
  const argv = process.argv.slice(2);
  const dump = argv.includes('--dump');

  const tinte = argv.includes('--fixture')
    ? [{ ...facturaFixture(), dealership: null }]
    : await facturiDinBaza(argv);

  if (tinte.length === 0) {
    console.log('Nicio factură cu linii. (14 din 16 facturi din bază n-au nicio linie.)');
    return;
  }

  console.log(`Validator ANAF: ${VALIDATOR}`);
  console.log(`Facturi de verificat: ${tinte.length}\n`);

  let ok = 0;
  const toateMesajele = new Map<string, number>();

  for (const t of tinte) {
    const xml = generateInvoiceXml(mapInvoiceToXmlData(t.invoice, t.dealership));
    if (dump) {
      const nume = `/tmp/efactura-${t.eticheta.replace(/[^\w.-]/g, '_')}.xml`;
      writeFileSync(nume, xml);
      console.log(`  xml → ${nume}`);
    }

    const r = await valideazaLaAnaf(xml);
    if (r.stare === 'ok') {
      ok++;
      console.log(`✅ ${t.eticheta}`);
    } else {
      console.log(`❌ ${t.eticheta}  [${r.stare}]`);
      for (const m of r.Messages ?? []) {
        console.log(`     · ${m.message}`);
        // Grupăm după forma regulii, ca să numărăm câte facturi lovesc aceeași problemă.
        const cheie = m.message.replace(/'[^']*'/g, "'…'").slice(0, 160);
        toateMesajele.set(cheie, (toateMesajele.get(cheie) ?? 0) + 1);
      }
    }
    // Politicos cu serviciul public: o cerere pe secundă.
    await new Promise((r) => setTimeout(r, 1000));
  }

  console.log(`\n─── Rezultat: ${ok}/${tinte.length} acceptate de validatorul ANAF ───`);
  if (toateMesajele.size > 0) {
    console.log('\nProbleme, după frecvență:');
    for (const [msg, n] of [...toateMesajele.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(n).padStart(3)}×  ${msg}`);
    }
  }
  process.exitCode = ok === tinte.length ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
