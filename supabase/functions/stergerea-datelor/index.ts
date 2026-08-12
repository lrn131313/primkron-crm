// Ştergerea datelor la 90 de zile — treaba care chiar şterge.
//
// Ultima parte a specificaţiei. Tot ce avertizează şi protejează există deja:
// numărătoarea, anunţul din Setări, cele cinci mesaje, arhiva. Asta e piesa
// care nu se mai poate lua înapoi, aşa că are trei porţi, nu una.
//
// ## Poarta 1 — comutatorul din bază
//
// `system_settings.stergerea_datelor_activa` porneşte pe `false`. Fără el,
// funcţia merge în GOL: socoteşte tot, spune ce AR şterge, nu atinge nimic.
// Comutatorul stă în BAZĂ, nu într-o variabilă de mediu, tocmai ca să poată fi
// stins de oriunde, instantaneu, fără o nouă publicare.
//
// ## Poarta 2 — rularea în gol
//
// `?proba=1` forţează mersul în gol oricui. Aşa se citeşte raportul înainte să
// se aprindă comutatorul.
//
// ## Poarta 3 — condiţiile pe firmă
//
// `cine_se_sterge_azi()` întoarce TOATE firmele de peste 90 de zile, fiecare cu
// motivele care o opresc. Nu se şterge decât cu `poate = true`, adică:
//   · 90 de zile împlinite
//   · arhiva e GATA (nu „în lucru", nu „eşuat")
//   · avertismentele de la ziua 83 ŞI 89 au plecat
//   · firma are un patron cu adresă de e-mail (cine n-a putut fi avertizat nu
//     se şterge)
//
// ## Ordinea, şi de ce contează
//
// 1. se strâng CIFRELE şi listele (fişiere, conturi) — după ştergere n-ar mai
//    fi de unde;
// 2. se şterg fişierele din depozite;
// 3. se şterg bucăţile arhivei;
// 4. se şterg RÂNDURILE, într-o singură tranzacţie (`sterge_datele_firmei`);
//    dacă rămâne ceva, firma NU se şterge şi ne oprim aici;
// 5. se şterg conturile agenţilor — patronul rămâne, ca lead;
// 6. se scrie urma (`stergeri_firme`), care supravieţuieşte firmei;
// 7. abia acum pleacă mesajul „datele s-au şters" — fiindcă abia acum e
//    adevărat.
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

type Client = ReturnType<typeof createClient>;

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

/** Şterge fişierele firmei din toate depozitele. Întoarce câte au plecat. */
async function stergeFisierele(admin: Client, dealershipId: string): Promise<number> {
  const { data, error } = await admin.rpc('ce_fisiere_are_firma', {
    p_dealership_id: dealershipId,
  });
  if (error) throw new Error(`Nu s-au putut enumera fişierele: ${error.message}`);

  const peDepozit = new Map<string, string[]>();
  for (const f of (data ?? []) as { depozit: string; cale: string }[]) {
    if (!peDepozit.has(f.depozit)) peDepozit.set(f.depozit, []);
    peDepozit.get(f.depozit)?.push(f.cale);
  }

  let sterse = 0;
  for (const [depozit, cai] of peDepozit) {
    // Depozitul primeşte căile în tranşe: o listă foarte lungă într-o singură
    // cerere se retează tăcut, şi am crede că am şters tot.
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

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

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
  // face un fişier în plus; asta desface o firmă. Singurul lucru care aprinde
  // ştergerea e comutatorul din bază, hotărât o dată, în scris.
  const { data: comutator } = await admin
    .from('system_settings')
    .select('value')
    .eq('key', 'stergerea_datelor_activa')
    .maybeSingle();
  const aprins = comutator?.value === true;
  const inGol = url.searchParams.get('proba') === '1' || !aprins;

  // ── Poarta 3: condiţiile pe firmă ──────────────────────────────────────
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

    // ── 1. Cifrele, ÎNAINTE. După ştergere n-ar mai fi de unde. ──────────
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
    const listaFisiere = (fisiere ?? []) as unknown[];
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
      // ── 2. Fişierele din depozite ─────────────────────────────────────
      const fisiereSterse = await stergeFisierele(admin, f.dealership_id);

      // ── 3. Bucăţile arhivei ───────────────────────────────────────────
      const caiArhiva = (f.arhiva?.parti ?? []).map((p) => p.cale).filter(Boolean);
      if (caiArhiva.length > 0) {
        await admin.storage.from('arhive-dealeri').remove(caiArhiva);
      }

      // ── 4. Rândurile, într-o singură tranzacţie ───────────────────────
      const { data: rezultat, error: eroareStergere } = await admin.rpc('sterge_datele_firmei', {
        p_dealership_id: f.dealership_id,
        p_in_gol: false,
      });
      if (eroareStergere) throw new Error(eroareStergere.message);

      const rez = rezultat as {
        izbutit: boolean;
        randuri: Record<string, number>;
        ramase: Record<string, number>;
        pasi: number;
      };

      if (!rez.izbutit) {
        // Firma a rămas în picioare. Mai bine aşa decât pe jumătate ştearsă.
        await admin.from('stergeri_firme').insert({
          dealership_id: f.dealership_id,
          cui: f.cui,
          denumire: f.denumire,
          owner_user_id: f.owner_user_id,
          owner_email: f.owner_email,
          inactiv_din: f.ciclu_din,
          zile: f.zile,
          randuri: rez.randuri,
          fisiere: fisiereSterse,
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
          ramase: rez.ramase,
          pasi: rez.pasi,
        });
        continue;
      }

      // ── 5. Conturile agenţilor. Patronul rămâne, ca lead. ─────────────
      const conturiSterse: string[] = [];
      const conturiRamase: string[] = [];
      for (const c of dePlecat) {
        const { error } = await admin.auth.admin.deleteUser(c.user_id);
        if (error) conturiRamase.push(`${c.email}: ${error.message}`);
        else conturiSterse.push(c.email);
      }

      // ── 6. Urma, care supravieţuieşte firmei ─────────────────────────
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
        mesaj = 'RESEND_API_KEY lipseşte';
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
