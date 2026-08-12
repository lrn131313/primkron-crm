// Mesajele către dealerii fără abonament — treaba zilnică.
//
// Citeşte din bază CINE merită azi un mesaj (`cui_ii_scriem_azi`), îl trimite
// prin Resend şi notează în registru ce a plecat. Nu ţine nicio coadă de
// programări: starea bazei decide, în fiecare zi. Dacă omul plăteşte pe ziua
// 40, numărătoarea lui dispare şi mesajul de la 60 n-are cui pleca — fără să
// ştergem noi nimic.
//
// Textele stau în `mesaje.ts`, care n-are niciun import din Deno tocmai ca să
// poată fi probat de suita obişnuită (31 de teste). Aici rămâne doar
// mecanica: cine are voie să pornească, ce se trimite, ce se notează.
//
// ## Comutatorul de lansare
//
// Fără `MESAJE_INACTIVITATE_ACTIVE=true` funcţia merge în GOL: calculează tot,
// întoarce ce ar fi trimis, dar nu trimite şi nu scrie nimic. E întrerupătorul
// de lumină pe care îl ţii stins până eşti sigur că becul e bun.
//
// ## Ziua 90 NU se trimite de aici
//
// Mesajul de ziua 90 spune „datele s-au şters". Îl trimite cine chiar le
// şterge, nu un calendar — altfel am anunţa o ştergere care nu s-a întâmplat.
// Până când partea de ştergere există, ziua 90 e raportată şi lăsată în pace.
//
// ## Secrete necesare (Supabase function secrets)
//   RESEND_API_KEY                 — cheia Resend
//   RESEND_FROM                    — expeditorul; implicit „PrimKron <contact@primkron.ro>"
//   MESAJE_INACTIVITATE_ACTIVE     — „true" ca să trimită cu adevărat
//   CRON_SECRET                    — ca treaba de noapte să se poată legitima
//   SITE_BASE_URL                  — implicit https://primkron.ro
//
// ⚠️ Adresa de întoarcere a linkului magic trebuie să fie în lista permisă din
// Supabase → Authentication → URL Configuration. Altfel linkul duce la o
// pagină de eroare, nu la plată.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import { compuneMesajul, html, intoarcerea, type RandDeScris } from './mesaje.ts';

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

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });

  // Supabase le injectează singur. Dacă lipsesc, ceva e rupt în publicare — se
  // spune pe faţă, nu se merge mai departe cu un `undefined` deghizat în text.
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

  // ── Cine are voie să pornească treaba ──────────────────────────────────
  //
  // Două feluri de apelant, şi doar două:
  //   · treaba de noapte — cu `x-cron-secret`;
  //   · un om din staff Primkron, cu sesiunea lui.
  //
  // Un dealer logat nu trece: are token valid, dar nu e saas_admin.
  //
  // 🟥 Nu comparăm jetonul primit cu `SUPABASE_SERVICE_ROLE_KEY`, deşi ar fi
  // părut cea mai simplă cale. Măsurat pe 12 aug 2026: cheia injectată în
  // funcţie e din generaţia NOUĂ (`sb_secret_…`, 41 de caractere), iar cea
  // folosită de treburile de noapte e cea veche, JWT, de 219. Sunt aceeaşi
  // identitate în două formate — o comparaţie de şiruri le vede diferite.
  // Un secret propriu nu depinde de generaţie.
  const authHeader = req.headers.get('Authorization');
  const jetonul = authHeader?.replace('Bearer ', '').trim() ?? '';
  const cronSecret = Deno.env.get('CRON_SECRET');

  const esteCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;

  if (!esteCron) {
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Lipsește autorizarea' }), {
        status: 401,
        headers,
      });
    }
    const { data: claims } = await admin.auth.getUser(jetonul);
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
  }

  // ── Comutatorul de lansare şi rularea în gol ───────────────────────────
  const aprins = Deno.env.get('MESAJE_INACTIVITATE_ACTIVE') === 'true';
  const inGol = url.searchParams.get('proba') === '1' || !aprins;

  const { data: randuri, error: eroareLista } = await admin.rpc('cui_ii_scriem_azi');
  if (eroareLista) {
    return new Response(JSON.stringify({ error: eroareLista.message }), { status: 500, headers });
  }

  const { data: faraPatron } = await admin.rpc('firme_fara_patron');

  const lista = (randuri ?? []) as RandDeScris[];
  const raport: Array<Record<string, unknown>> = [];

  const resendKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM') ?? 'PrimKron <contact@primkron.ro>';
  const siteUrl = Deno.env.get('SITE_BASE_URL') ?? 'https://primkron.ro';

  if (!inGol && !resendKey) {
    return new Response(
      JSON.stringify({ error: 'RESEND_API_KEY lipseşte — nu se poate trimite nimic.' }),
      { status: 503, headers }
    );
  }

  for (const r of lista) {
    const mesaj = compuneMesajul(r);
    if (!mesaj) {
      // Ziua 90: o raportăm ca să se vadă, dar n-o notăm ca trimisă. Când
      // partea de ştergere există, ea o va trimite şi o va nota.
      raport.push({
        firma: r.nume_firma,
        ziua: r.ziua,
        stare: 'lasat_pentru_stergere',
        motiv: 'Mesajul de ziua 90 se trimite de partea care şterge, nu de aici.',
      });
      continue;
    }

    const destinatie = intoarcerea(r.plan_code, siteUrl);
    let link = destinatie;

    if (!inGol) {
      // Linkul magic face contul corect o CONSECINŢĂ, nu o verificare: `/plata`
      // se uită la cine e logat în browser, nu la cine a primit mesajul.
      const { data: legatura, error: eroareLink } = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email: r.email_patron,
        options: { redirectTo: destinatie },
      });
      if (eroareLink || !legatura?.properties?.action_link) {
        raport.push({
          firma: r.nume_firma,
          ziua: r.ziua,
          stare: 'esuat',
          motiv: `Nu s-a putut face linkul de conectare: ${eroareLink?.message ?? 'necunoscut'}`,
        });
        continue;
      }
      link = legatura.properties.action_link;
    }

    if (inGol) {
      raport.push({
        firma: r.nume_firma,
        catre: r.email_patron,
        ziua: r.ziua,
        sarite: r.sarite,
        subiect: mesaj.subiect,
        contractual: mesaj.contractual,
        stare: 'in_gol',
      });
      continue;
    }

    const raspuns = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [r.email_patron],
        subject: mesaj.subiect,
        html: html(mesaj, link),
      }),
    });

    if (!raspuns.ok) {
      raport.push({
        firma: r.nume_firma,
        ziua: r.ziua,
        stare: 'esuat',
        motiv: `Resend a răspuns ${raspuns.status}: ${await raspuns.text()}`,
      });
      continue;
    }

    const trimis = (await raspuns.json()) as { id?: string };

    // Se notează DUPĂ trimitere. Dacă trimiterea cade, mâine se reîncearcă —
    // mai bine un mesaj întârziat decât unul pierdut fără urmă.
    const { error: eroareNotare } = await admin.rpc('noteaza_mesajul_de_inactivitate', {
      p_dealership_id: r.dealership_id,
      p_ciclu_din: r.ciclu_din,
      p_ziua: r.ziua,
      p_catre: r.email_patron,
      p_resend_id: trimis.id ?? null,
      p_sarite: r.sarite,
    });

    raport.push({
      firma: r.nume_firma,
      catre: r.email_patron,
      ziua: r.ziua,
      sarite: r.sarite,
      stare: eroareNotare ? 'trimis_dar_nenotat' : 'trimis',
      resend_id: trimis.id ?? null,
      ...(eroareNotare ? { motiv: eroareNotare.message } : {}),
    });
  }

  return new Response(
    JSON.stringify(
      {
        in_gol: inGol,
        comutator_aprins: aprins,
        de_scris: lista.length,
        raport,
        // Firme care numără spre ştergere dar n-au nicio adresă de patron: nu
        // pot fi avertizate, deci n-au voie să fie şterse în tăcere.
        firme_fara_patron: faraPatron ?? [],
      },
      null,
      2
    ),
    { headers }
  );
});
