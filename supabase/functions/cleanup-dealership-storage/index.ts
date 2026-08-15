import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
  };
}

interface WebhookPayload {
  type: 'DELETE';
  table: 'dealerships';
  record: null;
  old_record: {
    id: string;
    name: string;
  };
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Validate webhook secret — MUST be configured
    const webhookSecret = Deno.env.get('WEBHOOK_SECRET');
    if (!webhookSecret) {
      console.error('WEBHOOK_SECRET not configured — refusing to process request');
      return new Response(
        JSON.stringify({ error: 'Server misconfigured: WEBHOOK_SECRET not set' }),
        { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    const authHeader = req.headers.get('Authorization');

    /* 🟥 Poarta compara CHEIA LITERĂ CU LITERĂ, nu dreptul.
     *
     * Ce se vedea: ştergeai o firmă, rândurile ei plecau, fişierele ei —
     * pozele maşinilor, actele scanate — rămâneau pe server pentru totdeauna.
     * Măsurat pe 16 aug 2026: 4 dosare orfane, 25 de fişiere.
     *
     * De ce: Supabase are acum DOUĂ generaţii de chei de server, amândouă
     * bune (vezi feedback_doua_generatii_de_chei_supabase). Platforma bagă în
     * funcţie una, iar cel care sună are alta. Un `!==` între ele dă 401,
     * chiar dacă amândouă deschid absolut tot.
     *
     * Comparaţie: portarul cerea să-i arăţi EXACT legitimaţia albastră.
     * Ai venit cu cea verde, emisă de aceeaşi firmă, valabilă — şi te-a
     * întors din uşă. Acum se uită la ce SCRIE pe ea, nu la ce culoare are.
     *
     * ⚠️ Ăsta e sigur DOAR fiindcă funcţia are `verify_jwt` PORNIT: poarta
     * Supabase verifică semnătura jetonului ÎNAINTE să ajungă aici, deci ce
     * scrie înăuntru nu poate fi inventat de cine sună. Dacă `verify_jwt` se
     * stinge vreodată, verificarea asta devine o hârtie pe care şi-o scrie
     * singur oricine. `deploy_edge_function` îl porneşte implicit dacă îl
     * omiţi — nu-l trece pe `false` aici.
     *
     * Cheia `anon` trece de poarta Supabase, dar are `role: "anon"`, deci
     * cade la verificarea de mai jos. Asta e tot rostul ei.
     */
    function areDreptDeServer(antet: string | null): boolean {
      const jeton = antet?.startsWith('Bearer ') ? antet.slice(7) : null;
      if (!jeton) return false;

      // Secretul comun: un şir simplu, nu un jeton — se compară întreg.
      if (jeton === webhookSecret) return true;
      if (jeton === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return true;

      // Altfel: ce scrie în jeton. Semnătura e deja verificată de poartă.
      const parti = jeton.split('.');
      if (parti.length !== 3) return false;
      try {
        const continut = JSON.parse(
          atob(
            parti[1]
              .replace(/-/g, '+')
              .replace(/_/g, '/')
              .padEnd(parti[1].length + ((4 - (parti[1].length % 4)) % 4), '=')
          )
        );
        return continut?.role === 'service_role';
      } catch {
        return false;
      }
    }

    if (!areDreptDeServer(authHeader)) {
      console.error('Unauthorized webhook call');
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    /* Fără semnul mirării (`!`) care spune „crede-mă că există". Dacă lipsesc,
       spunem asta răspicat, nu ne prefacem că avem un şir gol — o ştergere
       care „a mers" cu o adresă goală ar lăsa fişierele pe loc, tăcut. */
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('SUPABASE_URL sau SUPABASE_SERVICE_ROLE_KEY lipsesc din configuraţie');
      return new Response(
        JSON.stringify({ error: 'Server misconfigured: SUPABASE_URL/SERVICE_ROLE_KEY not set' }),
        { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    // Create admin client for storage operations
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Parse webhook payload
    const payload: WebhookPayload = await req.json();

    console.log('Received webhook payload:', JSON.stringify(payload));

    // Validate payload
    if (payload.type !== 'DELETE' || payload.table !== 'dealerships') {
      console.log('Ignoring non-delete or non-dealership event');
      return new Response(JSON.stringify({ success: true, message: 'Event ignored' }), {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const dealershipId = payload.old_record?.id;
    if (!dealershipId) {
      console.error('No dealership ID in payload');
      return new Response(JSON.stringify({ error: 'Missing dealership ID' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    console.log(`Cleaning up storage for dealership: ${dealershipId}`);

    let totalDeleted = 0;
    const errors: string[] = [];

    /* 🟥 Lista depozitelor NU se mai scrie de mână.
     *
     * Aici scria `dealership_assets` şi atât — un singur depozit. Firma are
     * fişiere în mai multe: pozele maşinilor, actele, şabloanele, arhivele.
     * Deci chiar dacă poarta ar fi lăsat cererea să intre, ştergerea ar fi
     * golit un raft dintr-un depozit cu multe rafturi.
     *
     * Aceeaşi greşeală ca listele de câmpuri scrise de mână: merge azi, iar
     * mâine cineva adaugă un depozit nou şi nimeni nu-şi aminteşte de locul
     * ăsta. Vezi feedback_hand_written_field_lists_drift.
     *
     * Acum întrebăm BAZA: `ce_fisiere_are_firma` se uită în catalogul de
     * fişiere şi întoarce tot ce începe cu numărul firmei, din ORICE depozit
     * (mai puţin cele comune, `primkron-assets` şi `arhive-dealeri`). E exact
     * sursa pe care o foloseşte şi ştergerea automată la 90 de zile — un
     * singur adevăr pentru amândouă drumurile.
     *
     * ⚠️ Funcţia nu se uită deloc în masa firmelor, doar la calea fişierului.
     * De asta merge şi AICI, unde rândul firmei tocmai a fost şters.
     */
    const { data: fisiere, error: eroareListare } = await adminClient.rpc('ce_fisiere_are_firma', {
      p_dealership_id: dealershipId,
    });

    if (eroareListare) {
      console.error('Nu pot afla ce fişiere are firma:', eroareListare);
      errors.push(`List error: ${eroareListare.message}`);
    }

    // Grupate pe depozit: ştergerea se cere depozit cu depozit.
    const peDepozite = new Map<string, string[]>();
    for (const f of (fisiere ?? []) as { depozit: string; cale: string }[]) {
      const lista = peDepozite.get(f.depozit) ?? [];
      lista.push(f.cale);
      peDepozite.set(f.depozit, lista);
    }

    for (const [depozit, cai] of peDepozite) {
      // Câte 100 odată — limita cererii de ştergere.
      for (let i = 0; i < cai.length; i += 100) {
        const transa = cai.slice(i, i + 100);
        const { error: eroareStergere } = await adminClient.storage.from(depozit).remove(transa);

        if (eroareStergere) {
          console.error(`Eroare la ştergere în ${depozit}:`, eroareStergere);
          errors.push(`Delete error in ${depozit}: ${eroareStergere.message}`);
        } else {
          totalDeleted += transa.length;
        }
      }
    }

    console.log(
      `Storage cleanup complete. Deleted ${totalDeleted} files. Errors: ${errors.length}`
    );

    // ========== DELETE USERS FROM AUTH ==========
    let deletedUsers = 0;
    const userErrors: string[] = [];

    try {
      // Find all users linked to this dealership via user_roles
      const { data: dealershipUsers, error: queryError } = await adminClient
        .from('user_roles')
        .select('user_id')
        .eq('dealership_id', dealershipId);

      if (queryError) {
        console.error('Error querying user_roles:', queryError);
        userErrors.push(`Query error: ${queryError.message}`);
      } else if (dealershipUsers && dealershipUsers.length > 0) {
        console.log(`Found ${dealershipUsers.length} users linked to dealership`);

        for (const entry of dealershipUsers) {
          try {
            // Check if user belongs to another dealership before deleting
            const { data: otherRoles } = await adminClient
              .from('user_roles')
              .select('id')
              .eq('user_id', entry.user_id)
              .neq('dealership_id', dealershipId)
              .limit(1);

            if (otherRoles && otherRoles.length > 0) {
              console.log(
                `User ${entry.user_id} belongs to other dealerships — skipping auth deletion`
              );
              continue;
            }

            // Delete user from auth.users (cascades profiles, user_roles, etc.)
            const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(
              entry.user_id
            );

            if (deleteUserError) {
              console.error(`Error deleting user ${entry.user_id}:`, deleteUserError);
              userErrors.push(`Delete user ${entry.user_id}: ${deleteUserError.message}`);
              continue;
            }

            deletedUsers++;
            console.log(`Deleted auth user: ${entry.user_id}`);
          } catch (userErr) {
            console.error(`Unexpected error deleting user ${entry.user_id}:`, userErr);
            userErrors.push(`Unexpected error for user ${entry.user_id}: ${userErr}`);
          }
        }
      } else {
        console.log('No users found for this dealership');
      }
    } catch (err) {
      console.error('Error in user deletion process:', err);
      userErrors.push(`User deletion process error: ${err}`);
    }

    console.log(`Cleanup complete. Files: ${totalDeleted}, Users: ${deletedUsers}`);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Cleanup complete for dealership ${dealershipId}`,
        deletedFiles: totalDeleted,
        deletedUsers: deletedUsers,
        errors: errors.length > 0 ? errors : undefined,
        userErrors: userErrors.length > 0 ? userErrors : undefined,
      }),
      { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: String(error) }),
      { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  }
});
