// Ștergerea datelor la 90 de zile — treaba care chiar șterge.
//
// Ultima parte a specificației. Tot ce avertizează și protejează există deja:
// numărătoarea, anunțul din Setări, cele cinci mesaje, arhiva. Asta e piesa
// care nu se mai poate lua înapoi, așa că are trei porți, nu una.
//
// ## Poarta 1 — comutatorul din bază
//
// `system_settings.stergerea_datelor_activa` pornește pe `false`. Fără el,
// funcția merge în GOL: socotește tot, spune ce AR șterge, nu atinge nimic.
// Comutatorul stă în BAZĂ, nu într-o variabilă de mediu, tocmai ca să poată fi
// stins de oriunde, instantaneu, fără o nouă publicare.
//
// ## Poarta 2 — rularea în gol
//
// `?proba=1` forțează mersul în gol oricui. Așa se citește raportul înainte să
// se aprindă comutatorul.
//
// ## Poarta 3 — condițiile pe firmă
//
// `cine_se_sterge_azi()` întoarce TOATE firmele de peste 90 de zile, fiecare cu
// motivele care o opresc. Nu se șterge decât cu `poate = true`, adică:
//   · 90 de zile împlinite
//   · arhiva e GATA (nu „în lucru", nu „eșuat")
//   · avertismentele de la ziua 83 ȘI 89 au plecat
//   · firma are un patron cu adresă de e-mail (cine n-a putut fi avertizat nu
//     se șterge)
//
// ## Ordinea, și de ce contează (rescrisă 13 aug 2026)
//
// 1. se strâng CIFRELE și listele (conturi, CĂILE fișierelor) — toate se
//    citesc din rânduri, deci după ștergere n-ar mai fi de unde;
// 2. se șterg RÂNDURILE, într-o singură tranzacție (`sterge_datele_firmei`).
//    Dacă rămâne ceva, baza dă TOTUL înapoi și ne oprim aici: firma e
//    neatinsă, dovezile procesului trăiesc, mâine se reîncearcă singur;
// 3. abia acum se golesc depozitele și se șterg bucățile arhivei;
// 4. se șterg conturile agenților — patronul rămâne, ca lead;
// 5. se scrie urma (`stergeri_firme`), care supraviețuiește firmei;
// 6. abia acum pleacă mesajul „datele s-au șters" — fiindcă abia acum e
//    adevărat.
//
// 🟥 Pașii 2 și 3 erau INVERS. Dacă ștergerea rândurilor eșua, firma rămânea
// în picioare — dar fără nicio poză și fără arhiva pe care tocmai i-o
// promisesem. Iar rândurile șterse pe jumătate luau cu ele dovezile
// avertismentelor, așa că poarta 3 nu mai alegea firma NICIODATĂ.
//
// ## Secrete necesare (Supabase function secrets)
//   CRON_SECRET     — ca treaba de noapte să se poată legitima
//   RESEND_API_KEY  — pentru mesajul de ziua 90
//   RESEND_FROM     — expeditorul

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import { cateRanduri, html, mesajulDeZiua90 } from './stergere.ts';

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

/**
 * Clientul de server, făcut într-un singur loc.
 *
 * 🟥 Tipul se ia din FUNCȚIA ASTA, nu din `ReturnType<typeof createClient>`.
 * A doua formă descrie clientul generic, negândit încă la niciun proiect, iar
 * cel real (născut cu url + cheie) e alt tip — așa că fiecare ajutor care
 * primea `admin` se plângea. Erau două plângeri de felul ăsta în fișier
 * dinainte; splitul de la 13 aug le-ar fi făcut trei.
 *
 * Comparație: cheia de la mașină nu se potrivește cu „o cheie" în general.
 */
function facClientulDeServer(url: string, cheie: string) {
  return createClient(url, cheie, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

type Client = ReturnType<typeof facClientulDeServer>;

interface Firma {
  dealership_id: string;
  ciclu_din: string;
  zile: number;
  cui: string | null;
  denumire: string | null;
  owner_user_id: string | null;
  owner_email: string | null;
  arhiva: { parti: { cale: string }[]; marime: number; fisiere: number };
  poate: boolean;
  opreliste: string[];
}

/**
 * Așază căile fișierelor pe depozite, ca să se poată șterge grămadă cu grămadă.
 *
 * 🟥 Lista din care se face vine de la pasul 1, adică DINAINTE de ștergerea
 * rândurilor — și asta nu e o preferință. Căile sunt SCRISE ÎN RÂNDURI (poza
 * mașinii, actul semnat, factura în PDF). Rândurile plecate înseamnă căi
 * pierdute, iar fișierele rămân pe disc pentru totdeauna, fără ca cineva să
 * mai știe ale cui erau.
 *
 * Comparație: cheile de la depozite stau într-un caiet. Nu arzi caietul înainte
 * să golești depozitele.
 */
function peDepozite(lista: { depozit: string; cale: string }[]): Map<string, string[]> {
  const peDepozit = new Map<string, string[]>();
  for (const f of lista) {
    if (!peDepozit.has(f.depozit)) peDepozit.set(f.depozit, []);
    peDepozit.get(f.depozit)?.push(f.cale);
  }
  return peDepozit;
}

/** Șterge fișierele deja enumerate. Întoarce câte au plecat. */
async function stergeFisierele(admin: Client, peDepozit: Map<string, string[]>): Promise<number> {
  let sterse = 0;
  for (const [depozit, cai] of peDepozit) {
    // Depozitul primește căile în tranșe: o listă foarte lungă într-o singură
    // cerere se retează tăcut, și am crede că am șters tot.
    for (let i = 0; i < cai.length; i += 100) {
      const transa = cai.slice(i, i + 100);
      const { error: eroare } = await admin.storage.from(depozit).remove(transa);
      if (eroare) throw new Error(`Depozitul „${depozit}": ${eroare.message}`);
      sterse += transa.length;
    }
  }
  return sterse;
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

  const admin = facClientulDeServer(supabaseUrl, serviceKey);

  const url = new URL(req.url);

  // ── Cine are voie să pornească ─────────────────────────────────────────
  const authHeader = req.headers.get('Authorization');
  const cronSecret = Deno.env.get('CRON_SECRET');
  const esteCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;
  let cerutDe: string | null = null;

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
    cerutDe = claims.user.id;
  }

  // ── Poarta 1: comutatorul din bază ─────────────────────────────────────
  //
  // 🟥 Aici NU există „un om poate cere să scrie", cum e la arhivă. Arhiva
  // face un fișier în plus; asta desface o firmă. Singurul lucru care aprinde
  // ștergerea e comutatorul din bază, hotărât o dată, în scris.
  const { data: comutator } = await admin
    .from('system_settings')
    .select('value')
    .eq('key', 'stergerea_datelor_activa')
    .maybeSingle();
  const aprins = comutator?.value === true;
  const inGol = url.searchParams.get('proba') === '1' || !aprins;

  // ── Poarta 3: condițiile pe firmă ──────────────────────────────────────
  const { data: firme, error: eroareFirme } = await admin.rpc('cine_se_sterge_azi');
  if (eroareFirme) {
    return new Response(JSON.stringify({ error: eroareFirme.message }), { status: 500, headers });
  }

  const raport: Record<string, unknown>[] = [];
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM') ?? 'PrimKron <contact@primkron.ro>';

  for (const f of (firme ?? []) as Firma[]) {
    if (!f.poate) {
      raport.push({
        firma: f.denumire,
        cui: f.cui,
        ziua: f.zile,
        stare: 'oprit',
        opreliste: f.opreliste,
      });
      continue;
    }

    // ── 1. Cifrele, ÎNAINTE. După ștergere n-ar mai fi de unde. ──────────
    const { data: mese } = await admin.rpc('ce_date_are_firma', {
      p_dealership_id: f.dealership_id,
    });
    const { data: fisiere } = await admin.rpc('ce_fisiere_are_firma', {
      p_dealership_id: f.dealership_id,
    });
    const { data: conturi } = await admin.rpc('conturile_firmei', {
      p_dealership_id: f.dealership_id,
    });

    const listaMese = (mese ?? []) as { masa: string; randuri: number }[];
    const listaFisiere = (fisiere ?? []) as { depozit: string; cale: string }[];
    const listaConturi = (conturi ?? []) as {
      user_id: string;
      email: string;
      rol: string;
      ramane: boolean;
    }[];
    const dePlecat = listaConturi.filter((c) => !c.ramane);

    if (inGol) {
      raport.push({
        firma: f.denumire,
        cui: f.cui,
        ziua: f.zile,
        stare: 'in_gol',
        mese: listaMese.length,
        randuri: listaMese.reduce((s, m) => s + Number(m.randuri), 0),
        pe_mese: Object.fromEntries(listaMese.map((m) => [m.masa, Number(m.randuri)])),
        fisiere: listaFisiere.length,
        bucati_arhiva: f.arhiva?.parti?.length ?? 0,
        conturi_de_sters: dePlecat.map((c) => c.email),
        cont_pastrat: listaConturi.find((c) => c.ramane)?.email ?? null,
      });
      continue;
    }

    try {
      /* ── 2. Unde stau fișierele. NU se șterg încă ──────────────────────
       *
       * 🟥 Ordinea asta e miezul reparației din 13 aug 2026.
       *
       * Înainte, fișierele plecau ÎNTÂI. Dacă ștergerea rândurilor eșua după
       * aceea, firma rămânea în picioare — dar fără nicio poză, fără niciun
       * act semnat, fără arhiva pe care tocmai i-o promisesem. Iar caietul cu
       * căile (rândurile) mai era acolo, așa că nici măcar nu se vedea ce
       * lipsește.
       *
       * Acum: se citește caietul, se rup rândurile, ȘI ABIA APOI se golesc
       * depozitele. Dacă rândurile nu se lasă rupte, nu s-a atins nimic. */
      const fisiereDeSters = peDepozite(listaFisiere);
      const caiArhiva = (f.arhiva?.parti ?? []).map((p) => p.cale).filter(Boolean);

      // ── 3. Rândurile, într-o singură tranzacție ───────────────────────
      const { data: rezultat, error: eroareStergere } = await admin.rpc('sterge_datele_firmei', {
        p_dealership_id: f.dealership_id,
        p_in_gol: false,
      });
      if (eroareStergere) throw new Error(eroareStergere.message);

      const rez = rezultat as {
        izbutit: boolean;
        /** `true` = baza a dat totul înapoi; firma e NEATINSĂ. */
        dat_inapoi?: boolean;
        randuri: Record<string, number>;
        ramase: Record<string, number>;
        pasi: number;
      };

      if (!rez.izbutit) {
        /* Firma e întreagă, și asta e vestea bună: baza dă totul înapoi când
           rămâne ceva (vezi `sterge_datele_firmei`). Dovezile procesului —
           avertismentele de la zilele 83 și 89, starea arhivei — sunt la locul
           lor, deci poarta „cine se șterge azi?" o va găsi și mâine. Fișierele
           n-au fost atinse: nici măcar nu le-am cerut ștergerea. */
        await admin.from('stergeri_firme').insert({
          dealership_id: f.dealership_id,
          cui: f.cui,
          denumire: f.denumire,
          owner_user_id: f.owner_user_id,
          owner_email: f.owner_email,
          inactiv_din: f.ciclu_din,
          zile: f.zile,
          randuri: rez.randuri,
          fisiere: 0,
          conturi: [],
          arhiva: f.arhiva,
          in_gol: false,
          izbutit: false,
          ramase: rez.ramase,
          cerut_de: cerutDe,
        });
        raport.push({
          firma: f.denumire,
          ziua: f.zile,
          stare: 'nereusit',
          // Ce vrea să știe omul care citește raportul: am stricat ceva?
          firma_neatinsa: rez.dat_inapoi === true,
          ramase: rez.ramase,
          pasi: rez.pasi,
        });
        continue;
      }

      // ── 4. Acum se golesc depozitele: rândurile chiar au plecat ───────
      const fisiereSterse = await stergeFisierele(admin, fisiereDeSters);
      if (caiArhiva.length > 0) {
        await admin.storage.from('arhive-dealeri').remove(caiArhiva);
      }

      // ── 5. Conturile agenților. Patronul rămâne, ca lead. ─────────────
      const conturiSterse: string[] = [];
      const conturiRamase: string[] = [];
      for (const c of dePlecat) {
        const { error } = await admin.auth.admin.deleteUser(c.user_id);
        if (error) conturiRamase.push(`${c.email}: ${error.message}`);
        else conturiSterse.push(c.email);
      }

      // ── 6. Urma, care supraviețuiește firmei ─────────────────────────
      const { data: urma } = await admin
        .from('stergeri_firme')
        .insert({
          dealership_id: f.dealership_id,
          cui: f.cui,
          denumire: f.denumire,
          owner_user_id: f.owner_user_id,
          owner_email: f.owner_email,
          inactiv_din: f.ciclu_din,
          zile: f.zile,
          randuri: rez.randuri,
          fisiere: fisiereSterse,
          conturi: { sterse: conturiSterse, nesterse: conturiRamase },
          arhiva: f.arhiva,
          in_gol: false,
          izbutit: true,
          ramase: {},
          cerut_de: cerutDe,
        })
        .select('id')
        .maybeSingle();

      // ── 7. Abia acum mesajul, fiindcă abia acum e adevărat ───────────
      let mesaj = 'nu s-a trimis';
      if (f.owner_email && resendKey) {
        const m = mesajulDeZiua90({
          denumire: f.denumire,
          cui: f.cui,
          emailPatron: f.owner_email,
          randuri: cateRanduri(rez.randuri),
          mese: Object.keys(rez.randuri).length,
          fisiere: fisiereSterse,
          conturiSterse: conturiSterse.length,
        });
        const raspuns = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from,
            to: [f.owner_email],
            subject: m.subiect,
            html: html(m),
          }),
        });
        mesaj = raspuns.ok
          ? (((await raspuns.json()) as { id?: string }).id ?? 'trimis')
          : `Resend ${raspuns.status}: ${await raspuns.text()}`;
      } else if (!resendKey) {
        mesaj = 'RESEND_API_KEY lipsește';
      }

      if (urma?.id) {
        await admin.from('stergeri_firme').update({ mesaj_90: mesaj }).eq('id', urma.id);
      }

      raport.push({
        firma: f.denumire,
        cui: f.cui,
        ziua: f.zile,
        stare: 'stearsa',
        mese: Object.keys(rez.randuri).length,
        randuri: cateRanduri(rez.randuri),
        fisiere: fisiereSterse,
        bucati_arhiva: caiArhiva.length,
        conturi_sterse: conturiSterse,
        conturi_nesterse: conturiRamase,
        cont_pastrat: listaConturi.find((c) => c.ramane)?.email ?? null,
        mesaj_90: mesaj,
        pasi: rez.pasi,
      });
    } catch (e) {
      raport.push({
        firma: f.denumire,
        ziua: f.zile,
        stare: 'esuat',
        motiv: (e as Error).message,
      });
    }
  }

  return new Response(
    JSON.stringify(
      { in_gol: inGol, comutator_aprins: aprins, de_privit: raport.length, raport },
      null,
      2
    ),
    { headers }
  );
});
