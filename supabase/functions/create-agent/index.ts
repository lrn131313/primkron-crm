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

interface CreateAgentRequest {
  email: string;
  first_name: string;
  last_name: string;
  phone?: string;
  position?: string;
  dealership_id: string;
  origin: string;
  role?: 'agent';
}

/**
 * 🟥 Butonul „Adaugă Agent" era MORT de cinci luni.
 *
 * Fișierul avea DOUĂ liste de adrese permise, scrise de mână, în același
 * fișier, la 30 de rânduri distanță:
 *   · `ALLOWED_ORIGINS` (sus) — cu `app.primkron.ro` și `admin.primkron.ro`
 *   · `allowedHosts` (aici)   — DOAR `primkron.ro` și `www.primkron.ro`
 *
 * Aplicația trimite `window.location.origin`, adică `https://app.primkron.ro`.
 * Prima listă îl lăsa să vorbească (CORS), a doua îl refuza: 400 „Origine
 * nepermisă". Deci butonul răspundea politicos și nu făcea nimic.
 *
 * MĂSURAT: ultima invitație de agent reușită e din 14 martie 2026. Verificarea
 * asta a intrat pe 16 martie (`ad81b734`, „resolve 20 audit issues — CRITICAL
 * security"). De atunci, ZERO. Probat și acum, cu o sesiune adevărată de
 * patron: 400 „Origine nepermisă".
 *
 * Comparație: ai pus la intrare două liste de invitați și ai uitat să treci
 * gazda pe a doua.
 *
 * Reparația nu adaugă o a treia listă: o citește pe cea care exista deja.
 * `ALLOWED_ORIGINS` e acum singurul loc unde scrie cine are voie — dacă mâine
 * apare un subdomeniu nou, se trece o dată, nu de două ori.
 */
function isAllowedOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    // Orice localhost, pe orice port — dezvoltarea nu se ține minte pe de rost.
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      return true;
    }
    return ALLOWED_ORIGINS.includes(url.origin);
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Validate authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Create Supabase client with user's token for validation
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // Validate JWT and get user claims
    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await userClient.auth.getUser(token);

    if (claimsError || !claimsData?.user) {
      console.error('Auth error:', claimsError);
      return new Response(JSON.stringify({ error: 'Token invalid' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const callerId = claimsData.user.id;

    // Create admin client for privileged operations
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Check if caller is an owner or saas_admin (user may have multiple roles)
    const { data: callerRoles, error: roleError } = await adminClient
      .from('user_roles')
      .select('role')
      .eq('user_id', callerId);

    if (roleError || !callerRoles || callerRoles.length === 0) {
      console.error('Role fetch error:', roleError);
      return new Response(JSON.stringify({ error: 'Nu s-a putut verifica rolul' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const callerRoleNames = callerRoles.map((r) => r.role);
    const callerRole = {
      role: callerRoleNames.includes('owner')
        ? 'owner'
        : callerRoleNames.includes('saas_admin')
          ? 'saas_admin'
          : callerRoleNames[0],
    };

    if (callerRole.role !== 'owner' && callerRole.role !== 'saas_admin') {
      return new Response(JSON.stringify({ error: 'Doar proprietarii pot adăuga agenți' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Parse request body
    const body: CreateAgentRequest = await req.json();
    const { email, first_name, last_name, phone, position, dealership_id, origin } = body;
    const role = 'agent';

    // Validate required fields
    if (!email || !first_name || !last_name || !dealership_id) {
      return new Response(
        JSON.stringify({ error: 'Email, prenume, nume și dealership_id sunt obligatorii' }),
        { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    // Validate origin against whitelist
    if (!origin || !isAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ error: 'Origine nepermisă' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get caller's dealership_id for validation (saas_admin may not have one)
    const { data: callerProfile, error: profileError } = await adminClient
      .from('profiles')
      .select('dealership_id')
      .eq('id', callerId)
      .single();

    if (profileError) {
      console.error('Profile fetch error:', profileError);
      return new Response(JSON.stringify({ error: 'Nu s-a găsit profilul utilizatorului' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Ensure owner is creating agent for their own dealership
    if (callerRole.role === 'owner') {
      if (!callerProfile?.dealership_id) {
        return new Response(JSON.stringify({ error: 'Nu s-a găsit dealership-ul' }), {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }
      if (callerProfile.dealership_id !== dealership_id) {
        return new Response(
          JSON.stringify({ error: 'Nu poți crea agenți pentru alt dealership' }),
          { status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
      }
    }
    // saas_admin uses dealership_id from the request body (target dealership)

    // Mai încape un agent pe planul firmei? Întrebăm BAZA, nu socotim aici.
    //
    // Verificarea se face ÎNAINTE de invitație dinadins. Poarta adevărată e un
    // declanșator pe `user_roles`, dar el se aprinde abia la ultimul pas — după
    // ce contul de autentificare a fost deja creat și fișa scrisă. Atunci am
    // rămâne cu un cont de șters și cu mesajul greșit pe ecran („Eroare la
    // atribuirea rolului"), în loc de motivul adevărat.
    //
    // Fraza vine din bază (`locurile_mele`/`mai_incape_un_agent`), ca omul să
    // citească același text și aici, și pe butonul din Setări → Echipă.
    const { data: deCe, error: locError } = await adminClient.rpc('mai_incape_un_agent', {
      p_dealership_id: dealership_id,
    });

    if (locError) {
      console.error('Seat check failed:', locError);
      return new Response(JSON.stringify({ error: 'Nu s-au putut verifica locurile de agent' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    if (deCe) {
      return new Response(JSON.stringify({ error: deCe }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    console.log(`Inviting ${role} for dealership:`, dealership_id);

    // Invite the user by email (sends invitation link automatically)
    const { data: newUser, error: createError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      {
        data: {
          first_name,
          last_name,
          full_name: `${first_name} ${last_name}`.trim(),
          phone,
          position,
        },
        // Ruta e `/resetare-parola`. Cu adresa veche, engleză, agentul nou
        // ateriza pe 404 și NU-și putea seta parola deloc.
        redirectTo: `${origin}/resetare-parola`,
      }
    );

    if (createError) {
      console.error('User invite error:', createError);

      // Handle specific errors
      if (
        createError.message.includes('already registered') ||
        createError.message.includes('already been registered')
      ) {
        return new Response(JSON.stringify({ error: 'Acest email este deja înregistrat' }), {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({ error: `Eroare la invitarea utilizatorului: ${createError.message}` }),
        { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    const newUserId = newUser.user.id;
    console.log('User invited with ID:', newUserId);

    // Create profile using upsert with strict validation
    console.log('Creating profile for user:', newUserId, 'in dealership:', dealership_id);

    const { data: profile, error: upsertProfileError } = await adminClient
      .from('profiles')
      .upsert({
        id: newUserId,
        email,
        first_name,
        last_name,
        dealership_id,
        phone: phone || null,
        position: position || null,
        created_by: callerId,
        is_active: true,
      })
      .select()
      .single();

    if (upsertProfileError || !profile) {
      console.error('Profile creation failed:', upsertProfileError);
      // Cleanup: delete the user we just created
      console.log('Cleaning up user:', newUserId);
      await adminClient.auth.admin.deleteUser(newUserId);
      return new Response(
        JSON.stringify({ error: 'Nu s-a putut crea profilul agentului. Încearcă din nou.' }),
        { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    console.log('Profile created successfully:', profile.id);

    // Assign agent role
    const { error: roleAssignError } = await adminClient.from('user_roles').insert({
      user_id: newUserId,
      role,
    });

    if (roleAssignError) {
      console.error('Role assignment error:', roleAssignError);
      // Try to clean up the user if role assignment fails
      // (`profiles.id` are FK cu ON DELETE CASCADE spre `auth.users`, deci
      // dispare și fișa — nu rămâne nimic în urmă.)
      await adminClient.auth.admin.deleteUser(newUserId);

      // 23514 = poarta locurilor din bază a refuzat, și a scris ea motivul, în
      // românește. Se dă mai departe așa cum e.
      //
      // Verificarea de mai sus (înainte de invitație) prinde cazul obișnuit.
      // Aici ajungem doar la cursa în care doi patroni apasă în aceeași clipă
      // pe ultimul loc: amândoi trec de verificare, dar baza îl lasă pe unul
      // singur. Al doilea trebuie să afle DE CE, nu „eroare la atribuirea
      // rolului".
      const dePoarta = roleAssignError.code === '23514';
      return new Response(
        JSON.stringify({
          error: dePoarta ? roleAssignError.message : `Eroare la atribuirea rolului de ${role}`,
        }),
        {
          status: dePoarta ? 400 : 500,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

    console.log(`${role} invited successfully:`, newUserId);

    // Log activity
    const { error: logError } = await adminClient.from('activity_log').insert({
      dealership_id,
      user_id: callerId,
      user_name:
        (await adminClient.from('profiles').select('full_name').eq('id', callerId).single()).data
          ?.full_name || 'Unknown',
      action_type: 'agent_created',
      entity_type: 'profiles',
      entity_id: newUserId,
      description: `Invitație trimisă către ${first_name} ${last_name} (${email})`,
      metadata: {
        operation: 'INSERT',
        agent_email: email,
        agent_name: `${first_name} ${last_name}`,
        invite_sent: true,
      },
    });

    if (logError) {
      console.warn(
        `[create-agent] Activity log insert failed for agent_created (entity=${newUserId}):`,
        logError.message || logError
      );
      // Don't fail the request if logging fails
    }

    return new Response(
      JSON.stringify({
        success: true,
        user_id: newUserId,
        message: 'Invitație trimisă cu succes',
      }),
      { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(JSON.stringify({ error: 'Eroare internă a serverului' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
