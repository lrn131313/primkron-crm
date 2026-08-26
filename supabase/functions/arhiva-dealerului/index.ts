// Arhiva dealerului — treaba care face pachetul.
//
// Rulează zilnic. Pentru fiecare firmă care a trecut de ziua 14 fără abonament
// şi are ceva de pierdut, strânge într-un ZIP tot ce a construit şi îl pune în
// contul patronului, de unde şi-l descarcă singur până în ziua 90.
//
// Textele, numele fişierelor şi tăierea în bucăţi stau în `arhiva.ts`, care
// n-are niciun import din Deno tocmai ca să poată fi probat de suita obişnuită
// (46 de teste). Aici rămâne mecanica: ce se citeşte, ce se urcă, ce se notează.
//
// ## Trei straturi
//
//   date/       un CSV de fiecare masă (se deschide în Excel)
//   date-json/  aceleaşi rânduri, curate, pentru cine le mută în alt program
//   fisiere/    tot ce a încărcat dealerul, din toate depozitele
//   documente/  contractele şi anexele, ca pagini de sine stătătoare, din
//               corpul ÎNGHEŢAT la semnare (`contracts.body_html`)
//   documente/facturi/  facturile, ca pagini de sine stătătoare, din POZA
//               îngheţată la emitere. Nu există niciun PDF de factură în
//               depozit — se face la cerere şi nu se păstrează.
//
// Mesele şi depozitele se enumeră din CATALOG (`ce_date_intra_in_arhiva`,
// `ce_fisiere_intra_in_arhiva`), nu din liste scrise de mână. Aşa un modul nou intră
// singur în arhivă — tiparul listelor de mână ne-a scăpat de şapte ori într-o
// săptămână.
//
// Enumerarea prinde şi mesele care aparţin firmei PRIN altcineva: liniile unei
// facturi n-au `dealership_id`, sunt ale firmei fiindcă factura e a ei.
//
// ## Comutatorul de lansare
//
// Fără `ARHIVE_ACTIVE=true` treaba AUTOMATĂ merge în GOL: socoteşte tot, spune
// ce AR face, dar nu urcă şi nu scrie nimic. Un om din staff poate cere
// explicit `?scrie=1` — acolo comutatorul n-are ce păzi, fiindcă nu se întâmplă
// nimic de la sine.
//
// ## Secrete necesare (Supabase function secrets)
//   ARHIVE_ACTIVE — „true" ca treaba de noapte să lucreze cu adevărat
//   CRON_SECRET   — ca treaba de noapte să se poată legitima

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { BlobWriter, TextReader, Uint8ArrayReader, ZipWriter } from 'jsr:@zip-js/zip-js@2.7.62';

import {
  caCsv,
  caleaBucatii,
  ceFisierEsteSigla,
  citesteMa,
  documentPrintabil,
  type FacturaDeTiparit,
  facturaPrintabila,
  felulImaginii,
  type Intrare,
  imparteInBucati,
  numeleBucatii,
  numeleDocumentului,
  numeleFacturii,
} from './arhiva.ts';

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
];

function corsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Content-Type': 'application/json',
  };
}

/** O intrare gata de pus în ZIP: numele în arhivă + conţinutul. */
interface IntrareCuContinut extends Intrare {
  text?: string;
  octeti?: Uint8Array;
}

const PAS_CITIRE = 500;

type Client = ReturnType<typeof createClient>;

/**
 * Rândurile unei mese, citite pe bucăţi ca să nu cadă la 20.000 de rânduri.
 *
 * 🟥 Se cer prin `randurile_firmei`, nu cu o citire după `dealership_id`.
 * Motivul e măsurat: liniile unei facturi n-au coloana aia — ele aparţin firmei
 * PRIN factură. Citirea veche sărea peste cinci mese şi 188 de rânduri, printre
 * care toate sumele de pe facturi.
 */
async function randurileMesei(
  admin: Client,
  masa: string,
  dealershipId: string
): Promise<Record<string, unknown>[]> {
  const toate: Record<string, unknown>[] = [];
  for (let de_la = 0; ; de_la += PAS_CITIRE) {
    const { data, error } = await admin.rpc('randurile_firmei', {
      p_masa: masa,
      p_dealership_id: dealershipId,
      p_de_la: de_la,
      p_cate: PAS_CITIRE,
    });
    if (error) throw new Error(`Masa „${masa}": ${error.message}`);
    const bucata = (data ?? []) as Record<string, unknown>[];
    if (bucata.length === 0) break;
    toate.push(...bucata);
    if (bucata.length < PAS_CITIRE) break;
  }
  return toate;
}

/** Strânge cele patru foldere ale arhivei. */
async function strangeIntrarile(
  admin: Client,
  firma: { dealership_id: string; ciclu_din: string; cui: string | null; denumire: string | null }
): Promise<{
  intrari: IntrareCuContinut[];
  mese: number;
  randuri: number;
  fisiere: number;
  documente: number;
  facturi: number;
  scapari: string[];
}> {
  const intrari: IntrareCuContinut[] = [];
  const scapari: string[] = [];
  let randuri = 0;

  // ── Stratul 1: datele ──────────────────────────────────────────────────
  // 🟥 `ce_date_intra_in_arhiva`, NU `ce_date_are_firma`. A doua e folosită şi
  // de ŞTERGEREA la 90 de zile: dacă filtram acolo, mesele scoase din arhivă
  // n-ar mai fi fost nici şterse. Arhiva are poarta ei; ştergerea le ia pe toate.
  const { data: mese, error: eroareMese } = await admin.rpc('ce_date_intra_in_arhiva', {
    p_dealership_id: firma.dealership_id,
  });
  if (eroareMese) throw new Error(`Nu s-au putut enumera mesele: ${eroareMese.message}`);

  for (const m of (mese ?? []) as { masa: string; randuri: number; legatura: string | null }[]) {
    let rand: Record<string, unknown>[];
    try {
      rand = await randurileMesei(admin, m.masa, firma.dealership_id);
    } catch (e) {
      // O masă necitită NU se trece cu vederea: arhiva ar părea completă.
      scapari.push(`Masa „${m.masa}" n-a putut fi citită: ${(e as Error).message}`);
      continue;
    }
    randuri += rand.length;

    const csv = caCsv(rand);
    intrari.push({ nume: `date/${m.masa}.csv`, marime: csv.length, text: csv });

    const json = JSON.stringify(rand, null, 2);
    intrari.push({ nume: `date-json/${m.masa}.json`, marime: json.length, text: json });
  }

  // ── Stratul 2: fişierele ───────────────────────────────────────────────
  const { data: fisiere, error: eroareFisiere } = await admin.rpc('ce_fisiere_intra_in_arhiva', {
    p_dealership_id: firma.dealership_id,
  });
  if (eroareFisiere) throw new Error(`Nu s-au putut enumera fişierele: ${eroareFisiere.message}`);

  const listaFisiere = (fisiere ?? []) as { depozit: string; cale: string; marime: number }[];
  // Octeţii rămân la îndemână: sigla de pe factură e unul dintre fişierele
  // astea, iar pagina de factură o pune ca `data:` — fără o a doua descărcare.
  const octetiiFisierelor = new Map<string, Uint8Array>();
  let luate = 0;
  for (const f of listaFisiere) {
    const { data, error } = await admin.storage.from(f.depozit).download(f.cale);
    if (error || !data) {
      scapari.push(`Fişierul „${f.depozit}/${f.cale}" n-a putut fi luat: ${error?.message ?? '?'}`);
      continue;
    }
    const octeti = new Uint8Array(await data.arrayBuffer());
    // Prefixul cu id-ul firmei se scoate: în arhiva LUI n-are ce căuta.
    const subCale = f.cale.startsWith(`${firma.dealership_id}/`)
      ? f.cale.slice(firma.dealership_id.length + 1)
      : f.cale;
    intrari.push({ nume: `fisiere/${f.depozit}/${subCale}`, marime: octeti.length, octeti });
    octetiiFisierelor.set(`${f.depozit}/${f.cale}`, octeti);
    luate += 1;
  }

  // ── Stratul 3: documentele tipăribile ──────────────────────────────────
  const { data: docuri, error: eroareDocuri } = await admin
    .from('contracts')
    .select(
      'id, document_number, contract_number, document_type, contract_type, created_at, body_html'
    )
    .eq('dealership_id', firma.dealership_id)
    .is('deleted_at', null);
  if (eroareDocuri) throw new Error(`Nu s-au putut citi documentele: ${eroareDocuri.message}`);

  const folosite = new Set<string>();
  let documente = 0;
  for (const d of (docuri ?? []) as Record<string, string | null>[]) {
    if (!d.body_html) continue;
    const doc = {
      numar: d.document_number ?? d.contract_number,
      tip: d.document_type ?? d.contract_type,
      data: d.created_at ? d.created_at.slice(0, 10) : null,
      corp_html: d.body_html,
    };
    let nume = numeleDocumentului(doc, d.id as string);
    // Două documente cu acelaşi număr s-ar suprascrie tăcut în ZIP.
    if (folosite.has(nume)) nume = `${nume.slice(0, -5)} (${(d.id as string).slice(0, 8)}).html`;
    folosite.add(nume);

    const html = documentPrintabil(doc);
    intrari.push({ nume: `documente/${nume}`, marime: html.length, text: html });
    documente += 1;
  }

  const faraCorp = ((docuri ?? []) as Record<string, unknown>[]).length - documente;
  if (faraCorp > 0) {
    scapari.push(
      `${faraCorp} document(e) n-au text salvat şi nu au copie tipăribilă; datele lor sunt în „date/contracts.csv".`
    );
  }

  // ── Stratul 4: facturile tipăribile ────────────────────────────────────
  //
  // 🟥 Fără stratul ăsta, dealerul care pleacă primea facturile DOAR ca rânduri
  // de CSV. Măsurat 21 aug 2026: în tot depozitul nu e niciun PDF de factură —
  // se face la cerere, pe alt server, cu sesiune de om, şi nu se păstrează.
  // Adică exact documentul pentru care „CITESTE-MA.txt" invocă Legea 82/1991
  // art. 25 lipsea din arhivă.
  const facturiBrute: FacturaDeTiparit[] = [];
  for (let de_la = 0; ; de_la += PAS_CITIRE) {
    const { data, error } = await admin
      .from('invoices')
      .select(
        `id, invoice_number, invoice_type, issue_date, due_date, currency, regim_marja, notes,
         total_without_vat, vat_total, total_with_vat, anaf_index_incarcare,
         supplier_name, supplier_reg_com, supplier_cui, supplier_address, supplier_city,
         supplier_county, supplier_iban, supplier_bank_accounts, supplier_phone, supplier_email,
         supplier_capital_social, supplier_logo_url,
         customer_name, customer_cui, customer_cnp, customer_address, customer_county,
         customer_email, customer_phone,
         invoice_lines(line_no, description, unit_code, quantity, unit_price, vat_rate,
                       line_total, vat_amount, vin)`
      )
      .eq('dealership_id', firma.dealership_id)
      .is('deleted_at', null)
      .order('issue_date', { ascending: true })
      .range(de_la, de_la + PAS_CITIRE - 1);
    if (error) throw new Error(`Nu s-au putut citi facturile: ${error.message}`);
    const bucata = (data ?? []) as unknown as Array<
      Record<string, unknown> & { invoice_lines?: unknown }
    >;
    if (bucata.length === 0) break;
    for (const f of bucata) {
      const { invoice_lines, ...restul } = f;
      facturiBrute.push({
        ...(restul as unknown as FacturaDeTiparit),
        linii: (invoice_lines ?? []) as FacturaDeTiparit['linii'],
      });
    }
    if (bucata.length < PAS_CITIRE) break;
  }

  const numeFolosite = new Set<string>();
  let facturi = 0;
  for (const f of facturiBrute) {
    const cheiaSiglei = ceFisierEsteSigla(f.supplier_logo_url, [...octetiiFisierelor.keys()]);
    const octetiiSiglei = cheiaSiglei ? octetiiFisierelor.get(cheiaSiglei) : undefined;
    const sigla =
      cheiaSiglei && octetiiSiglei
        ? `data:${felulImaginii(cheiaSiglei)};base64,${caBase64(octetiiSiglei)}`
        : null;

    let nume = numeleFacturii(f);
    // Două storno-uri fără număr s-ar suprascrie tăcut în ZIP.
    if (numeFolosite.has(nume)) nume = `${nume.slice(0, -5)} (${f.id.slice(0, 8)}).html`;
    numeFolosite.add(nume);

    const html = facturaPrintabila(f, sigla);
    intrari.push({ nume: `documente/facturi/${nume}`, marime: html.length, text: html });
    facturi += 1;
  }

  return {
    intrari,
    mese: ((mese ?? []) as unknown[]).length,
    randuri,
    fisiere: luate,
    documente,
    facturi,
    scapari,
  };
}

/**
 * Octeţi → base64, pe bucăţi.
 *
 * `btoa(String.fromCharCode(...octeti))` cade cu „Maximum call stack size
 * exceeded" pe orice siglă mai mare de câteva zeci de kilobaiţi: fiecare octet
 * ajunge un argument separat.
 */
function caBase64(octeti: Uint8Array): string {
  let binar = '';
  for (let i = 0; i < octeti.length; i += 8192) {
    binar += String.fromCharCode(...octeti.subarray(i, i + 8192));
  }
  return btoa(binar);
}

/** Face un ZIP din intrări. */
async function faZip(intrari: IntrareCuContinut[]): Promise<Uint8Array> {
  const writer = new ZipWriter(new BlobWriter('application/zip'));
  for (const i of intrari) {
    if (i.text !== undefined) {
      await writer.add(i.nume, new TextReader(i.text));
    } else if (i.octeti) {
      await writer.add(i.nume, new Uint8ArrayReader(i.octeti));
    }
  }
  const blob = await writer.close();
  return new Uint8Array(await blob.arrayBuffer());
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return new Response(
      JSON.stringify({ error: 'Lipsesc SUPABASE_URL sau SUPABASE_SERVICE_ROLE_KEY din mediu.' }),
      { status: 500, headers }
    );
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const url = new URL(req.url);

  // ── Cine are voie să pornească ─────────────────────────────────────────
  //
  // 🟥 Nu comparăm jetonul cu cheia de server: cea injectată în funcţiile de
  // margine e din generaţia nouă (`sb_secret_…`), cea din seif e JWT. Aceeaşi
  // identitate în două formate — o comparaţie de şiruri le vede diferite.
  const authHeader = req.headers.get('Authorization');
  const cronSecret = Deno.env.get('CRON_SECRET');
  const esteCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;
  let esteAdmin = false;

  if (!esteCron) {
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Lipsește autorizarea' }), {
        status: 401,
        headers,
      });
    }
    const { data: claims } = await admin.auth.getUser(authHeader.replace('Bearer ', '').trim());
    if (!claims?.user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), { status: 401, headers });
    }
    const { data: roluri } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', claims.user.id);
    if (!roluri?.some((r: { role: string }) => r.role === 'saas_admin')) {
      return new Response(JSON.stringify({ error: 'Acces interzis' }), { status: 403, headers });
    }
    esteAdmin = true;
  }

  // ── Ce se scrie şi ce nu ───────────────────────────────────────────────
  //
  // Comutatorul `ARHIVE_ACTIVE` păzeşte treaba AUTOMATĂ. Un om din staff care
  // cere explicit `?scrie=1` a hotărât el să scrie — acolo comutatorul n-are ce
  // păzi, fiindcă nu se întâmplă nimic de la sine.
  //
  // 🟥 `scrie=1` merge DOAR cu sesiune de om. Treaba de noapte, care intră cu
  // `x-cron-secret`, nu poate ocoli comutatorul nici dacă i s-ar pune parametrul
  // în URL — altfel comutatorul n-ar mai fi un comutator.
  //
  // `?proba=1` forţează mersul în gol oricui, ca să se poată vedea ce AR ieşi.
  const aprins = Deno.env.get('ARHIVE_ACTIVE') === 'true';
  const scrieAcum = esteAdmin && url.searchParams.get('scrie') === '1';
  const inGol = url.searchParams.get('proba') === '1' || (!aprins && !scrieAcum);

  const raport: Record<string, unknown>[] = [];
  const stranse: Record<string, unknown>[] = [];

  // ── Întâi strângem arhivele care nu mai au ciclu ───────────────────────
  //
  // Cineva a plătit ⇒ numărătoarea s-a oprit ⇒ arhiva nu mai are ciclu.
  // Din contul lui a dispărut deja (regula e în `arhiva_mea`); aici dispar
  // şi fişierele.
  const { data: deSters } = await admin.rpc('arhive_de_sters');
  for (const a of (deSters ?? []) as {
    id: string;
    denumire: string;
    parti: { cale: string }[];
    de_ce: string;
  }[]) {
    const cai = (a.parti ?? []).map((p) => p.cale).filter(Boolean);
    if (!inGol) {
      if (cai.length > 0) await admin.storage.from('arhive-dealeri').remove(cai);
      await admin.from('arhive_dealeri').delete().eq('id', a.id);
    }
    stranse.push({ firma: a.denumire, bucati: cai.length, de_ce: a.de_ce });
  }

  // ── Apoi facem arhivele care lipsesc ───────────────────────────────────
  const { data: firme, error: eroareFirme } = await admin.rpc('cine_are_nevoie_de_arhiva');
  if (eroareFirme) {
    return new Response(JSON.stringify({ error: eroareFirme.message }), { status: 500, headers });
  }

  for (const firma of (firme ?? []) as {
    dealership_id: string;
    ciclu_din: string;
    zile: number;
    cui: string | null;
    denumire: string | null;
    owner_user_id: string | null;
    owner_email: string | null;
    reluare: boolean;
  }[]) {
    try {
      const strans = await strangeIntrarile(admin, firma);
      const bucati = imparteInBucati(strans.intrari);

      // „CITESTE-MA.txt" se pune în PRIMA bucată, dar ştie câte sunt cu totul —
      // altfel omul dezarhivează partea 1 şi crede că aia e toată arhiva.
      const citeste = citesteMa({
        denumire: firma.denumire,
        cui: firma.cui,
        ciclu: firma.ciclu_din,
        mese: strans.mese,
        randuri: strans.randuri,
        fisiere: strans.fisiere,
        documente: strans.documente,
        facturi: strans.facturi,
        bucati: Math.max(bucati.length, 1),
        lipsuri: strans.scapari,
      });
      if (bucati.length === 0) bucati.push([]);
      bucati[0].unshift({ nume: 'CITESTE-MA.txt', marime: citeste.length, text: citeste });

      const parti: { cale: string; nume: string; marime: number; fisiere: number }[] = [];
      let marimeTotala = 0;

      for (let i = 0; i < bucati.length; i++) {
        const cale = caleaBucatii(firma.dealership_id, firma.ciclu_din, i + 1);
        const nume = numeleBucatii(
          firma.cui,
          firma.denumire,
          firma.ciclu_din,
          i + 1,
          bucati.length
        );

        let marime = 0;
        if (!inGol) {
          const zip = await faZip(bucati[i]);
          marime = zip.length;
          const { error } = await admin.storage
            .from('arhive-dealeri')
            .upload(cale, zip, { contentType: 'application/zip', upsert: true });
          if (error) throw new Error(`Bucata ${i + 1} n-a putut fi urcată: ${error.message}`);
        } else {
          marime = bucati[i].reduce((s, x) => s + x.marime, 0);
        }
        marimeTotala += marime;
        parti.push({ cale, nume, marime, fisiere: bucati[i].length });
      }

      if (!inGol) {
        const { error } = await admin.from('arhive_dealeri').upsert(
          {
            dealership_id: firma.dealership_id,
            ciclu_din: firma.ciclu_din,
            cui: firma.cui,
            denumire: firma.denumire,
            owner_user_id: firma.owner_user_id,
            owner_email: firma.owner_email,
            stare: 'gata',
            parti,
            marime: marimeTotala,
            numar_fisiere: strans.fisiere,
            numar_mese: strans.mese,
            motiv_esec: null,
            gata_la: new Date().toISOString(),
          },
          { onConflict: 'dealership_id,ciclu_din' }
        );
        if (error) throw new Error(`Arhiva s-a făcut, dar nu s-a putut nota: ${error.message}`);
      }

      raport.push({
        firma: firma.denumire,
        cui: firma.cui,
        ziua: firma.zile,
        stare: inGol ? 'in_gol' : 'gata',
        reluare: firma.reluare,
        mese: strans.mese,
        randuri: strans.randuri,
        fisiere: strans.fisiere,
        documente: strans.documente,
        facturi: strans.facturi,
        bucati: parti.length,
        marime: marimeTotala,
        scapari: strans.scapari,
      });
    } catch (e) {
      const motiv = (e as Error).message;
      if (!inGol) {
        await admin.from('arhive_dealeri').upsert(
          {
            dealership_id: firma.dealership_id,
            ciclu_din: firma.ciclu_din,
            cui: firma.cui,
            denumire: firma.denumire,
            owner_user_id: firma.owner_user_id,
            owner_email: firma.owner_email,
            stare: 'esuat',
            motiv_esec: motiv,
          },
          { onConflict: 'dealership_id,ciclu_din' }
        );
      }
      // Starea „esuat" ţine ştergerea pe loc: se şterge DOAR pe „gata".
      raport.push({ firma: firma.denumire, ziua: firma.zile, stare: 'esuat', motiv });
    }
  }

  return new Response(
    JSON.stringify(
      {
        in_gol: inGol,
        comutator_aprins: aprins,
        cerut_de_om: scrieAcum,
        de_facut: raport.length,
        raport,
        stranse,
      },
      null,
      2
    ),
    { headers }
  );
});
