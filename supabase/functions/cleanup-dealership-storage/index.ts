import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Validate webhook secret — MUST be configured
    const webhookSecret = Deno.env.get('WEBHOOK_SECRET');
    if (!webhookSecret) {
      console.error('WEBHOOK_SECRET not configured — refusing to process request');
      return new Response(
        JSON.stringify({ error: 'Server misconfigured: WEBHOOK_SECRET not set' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const authHeader = req.headers.get('Authorization');

    // Allow either webhook secret or service role key
    if (authHeader !== `Bearer ${webhookSecret}`) {
      // Check if it's a service role key call
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (authHeader !== `Bearer ${supabaseServiceKey}`) {
        console.error('Unauthorized webhook call');
        return new Response(
          JSON.stringify({ error: 'Unauthorized' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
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
      return new Response(
        JSON.stringify({ success: true, message: 'Event ignored' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const dealershipId = payload.old_record?.id;
    if (!dealershipId) {
      console.error('No dealership ID in payload');
      return new Response(
        JSON.stringify({ error: 'Missing dealership ID' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Cleaning up storage for dealership: ${dealershipId}`);

    // List all files in the dealership folder
    const folderPath = `${dealershipId}/`;

    // First, list files in the main dealership folder and subfolders
    const foldersToClean = [
      `${dealershipId}/`,           // Root dealership folder
      `${dealershipId}/avatars/`,   // User avatars
      `${dealershipId}/cars/`,      // Car images
      `${dealershipId}/documents/`, // Documents
      `${dealershipId}/logos/`,     // Dealership logos
    ];

    let totalDeleted = 0;
    const errors: string[] = [];

    for (const folder of foldersToClean) {
      try {
        // List files in folder
        const { data: files, error: listError } = await adminClient.storage
          .from('dealership_assets')
          .list(folder.slice(0, -1)); // Remove trailing slash for list()

        if (listError) {
          console.error(`Error listing files in ${folder}:`, listError);
          errors.push(`List error in ${folder}: ${listError.message}`);
          continue;
        }

        if (!files || files.length === 0) {
          console.log(`No files found in ${folder}`);
          continue;
        }

        // Filter out empty folder placeholders and build file paths
        const filePaths = files
          .filter(file => file.name !== '.emptyFolderPlaceholder')
          .map(file => `${folder}${file.name}`);

        if (filePaths.length === 0) {
          continue;
        }

        console.log(`Deleting ${filePaths.length} files from ${folder}`);

        // Delete files in batches of 100
        for (let i = 0; i < filePaths.length; i += 100) {
          const batch = filePaths.slice(i, i + 100);
          const { error: deleteError } = await adminClient.storage
            .from('dealership_assets')
            .remove(batch);

          if (deleteError) {
            console.error(`Error deleting batch in ${folder}:`, deleteError);
            errors.push(`Delete error in ${folder}: ${deleteError.message}`);
          } else {
            totalDeleted += batch.length;
          }
        }
      } catch (err) {
        console.error(`Unexpected error processing ${folder}:`, err);
        errors.push(`Unexpected error in ${folder}: ${err}`);
      }
    }

    console.log(`Storage cleanup complete. Deleted ${totalDeleted} files. Errors: ${errors.length}`);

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
            // Delete user from auth.users
            const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(pending.user_id);

            if (deleteUserError) {
              console.error(`Error deleting user ${pending.user_id}:`, deleteUserError);
              userErrors.push(`Delete user ${pending.user_id}: ${deleteUserError.message}`);
            } else {
              deletedUsers++;
              console.log(`Deleted user: ${pending.user_id}`);
            }

            // Remove from pending_user_deletions table
            await adminClient
              .from('pending_user_deletions')
              .delete()
              .eq('id', pending.id);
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
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: String(error) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
