import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export interface AuthenticatedUser {
  id: string;
  dealership_id: string;
  full_name: string;
}

/**
 * Validates JWT and returns user profile with dealership_id.
 * Uses the user's JWT so RLS is enforced on subsequent queries.
 */
export async function authenticateRequest(authHeader: string | undefined) {
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AuthError('Token lipsă sau invalid.', 401);
  }

  const token = authHeader.replace('Bearer ', '');
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser(token);
  if (authError || !user) {
    throw new AuthError('Nu ești autentificat.', 401);
  }

  // Fetch profile with dealership_id (RLS enforced)
  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('id, dealership_id, full_name')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.dealership_id) {
    throw new AuthError('Profilul nu a fost găsit.', 403);
  }

  return {
    user: profile as AuthenticatedUser,
    userClient,
  };
}

/**
 * Service role client — ONLY for Storage upload and record updates.
 * Never use for data reads.
 *
 * DOC-S17 — disable session persistence + auto-refresh; the service
 * key is stateless and these features make no sense in serverless.
 */
export function getServiceClient() {
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode: number
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
