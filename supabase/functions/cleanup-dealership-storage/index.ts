import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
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

interface PendingUserDeletion {
  id: string;
  user_id: string;
  dealership_id: string;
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

    // Allow either webhook secret or service role key
    if (authHeader !== `Bearer ${webhookSecret}`) {
      // Check if it's a service role key call
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (authHeader !== `Bearer ${supabaseServiceKey}`) {
        console.error('Unauthorized webhook call');
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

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

    // List all files in the dealership folder
    const _folderPath = `${dealershipId}/`;

    let totalDeleted = 0;
    const errors: string[] = [];

    // Recursively list and delete all files under a folder
    async function cleanFolder(folderPath: string) {
      try {
        const { data: items, error: listError } = await adminClient.storage
          .from('dealership_assets')
          .list(folderPath);

        if (listError) {
          console.error(`Error listing ${folderPath}:`, listError);
          errors.push(`List error in ${folderPath}: ${listError.message}`);
          return;
        }

        if (!items || items.length === 0) return;

        const filePaths: string[] = [];
        for (const item of items) {
          if (item.name === '.emptyFolderPlaceholder') continue;

          // If item has no metadata.mimetype, it's likely a folder — recurse
          if (!item.metadata?.mimetype) {
            await cleanFolder(`${folderPath}/${item.name}`);
          } else {
            filePaths.push(`${folderPath}/${item.name}`);
          }
        }

        // Delete files in batches of 100
        for (let i = 0; i < filePaths.length; i += 100) {
          const batch = filePaths.slice(i, i + 100);
          const { error: deleteError } = await adminClient.storage
            .from('dealership_assets')
            .remove(batch);

          if (deleteError) {
            console.error(`Error deleting batch in ${folderPath}:`, deleteError);
            errors.push(`Delete error in ${folderPath}: ${deleteError.message}`);
          } else {
            totalDeleted += batch.length;
          }
        }
      } catch (err) {
        console.error(`Unexpected error processing ${folderPath}:`, err);
        errors.push(`Unexpected error in ${folderPath}: ${err}`);
      }
    }

    // Recursively clean all files under the dealership folder
    await cleanFolder(dealershipId);

    console.log(
      `Storage cleanup complete. Deleted ${totalDeleted} files. Errors: ${errors.length}`
    );

    // ========== DELETE USERS FROM AUTH ==========
    let deletedUsers = 0;
    const userErrors: string[] = [];

    try {
      // Query pending_user_deletions table for users to delete
      const { data: pendingDeletions, error: queryError } = await adminClient
        .from('pending_user_deletions')
        .select('id, user_id')
        .eq('dealership_id', dealershipId);

      if (queryError) {
        console.error('Error querying pending_user_deletions:', queryError);
        userErrors.push(`Query error: ${queryError.message}`);
      } else if (pendingDeletions && pendingDeletions.length > 0) {
        console.log(`Found ${pendingDeletions.length} users to delete`);

        for (const pending of pendingDeletions) {
          try {
            // Check if user belongs to another dealership before deleting
            const { data: otherProfiles } = await adminClient
              .from('profiles')
              .select('id')
              .eq('id', pending.user_id)
              .neq('dealership_id', dealershipId)
              .limit(1);

            if (otherProfiles && otherProfiles.length > 0) {
              console.log(
                `User ${pending.user_id} belongs to other dealerships — skipping auth deletion`
              );
              // Only remove the queue entry, don't delete the user
              await adminClient.from('pending_user_deletions').delete().eq('id', pending.id);
              continue;
            }

            // Delete user from auth.users
            const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(
              pending.user_id
            );

            if (deleteUserError) {
              console.error(`Error deleting user ${pending.user_id}:`, deleteUserError);
              userErrors.push(`Delete user ${pending.user_id}: ${deleteUserError.message}`);
              // Don't remove queue entry on failure — allow retry
              continue;
            }

            deletedUsers++;
            console.log(`Deleted user: ${pending.user_id}`);

            // Only remove from queue AFTER successful deletion
            await adminClient.from('pending_user_deletions').delete().eq('id', pending.id);
          } catch (userErr) {
            console.error(`Unexpected error deleting user ${pending.user_id}:`, userErr);
            userErrors.push(`Unexpected error for user ${pending.user_id}: ${userErr}`);
          }
        }
      } else {
        console.log('No pending user deletions found');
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
