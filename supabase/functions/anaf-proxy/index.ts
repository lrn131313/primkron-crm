import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_PROD = 'https://api.anaf.ro/prod/FCTEL/rest';
const ANAF_TEST = 'https://api.anaf.ro/test/FCTEL/rest';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify auth
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    );
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action, cui, xml, indexIncarcare, idDescarcare, token, testMode } = body;
    const baseUrl = testMode ? ANAF_TEST : ANAF_PROD;

    let result: any;

    switch (action) {
      case 'upload': {
        const response = await fetch(`${baseUrl}/upload?standard=UBL&cif=${cui}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            Authorization: `Bearer ${token}`,
          },
          body: xml,
        });
        result = await response.json();
        break;
      }
      case 'status': {
        const response = await fetch(`${baseUrl}/stareMesaj?id_incarcare=${indexIncarcare}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        result = await response.json();
        break;
      }
      case 'download': {
        const response = await fetch(`${baseUrl}/descarcare?id=${idDescarcare}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const blob = await response.arrayBuffer();
        return new Response(blob, {
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="anaf_response_${idDescarcare}.zip"`,
          },
        });
      }
      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
