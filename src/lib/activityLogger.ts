import { supabase } from '@/integrations/supabase/client';

interface LogActivityParams {
  dealershipId: string;
  userId: string;
  userName: string;
  actionType: string;
  entityType: string;
  entityId?: string;
  customerId?: string;
  carId?: string;
  description: string;
  metadata?: Record<string, unknown>;
}

/**
 * Insert into activity_log. Returns a Promise so callers can
 * await it before invalidating queries. Never throws — errors
 * are only logged to console.
 *
 * LIMITATION: dealershipId, userId, and userName are passed from
 * the client and are therefore forgeable. A malicious user could
 * craft fake audit entries. For tamper-proof logging, move the
 * insert to a server-side RPC that reads identity from auth.uid().
 */
export async function logActivity(params: LogActivityParams): Promise<void> {
  const {
    dealershipId,
    userId,
    userName,
    actionType,
    entityType,
    entityId,
    customerId,
    carId,
    description,
    metadata,
  } = params;

  // Validate required identity fields before inserting
  if (!dealershipId?.trim() || !userId?.trim() || !userName?.trim()) {
    console.warn('[activityLogger] Skipping insert — missing required identity field(s)', {
      dealershipId, userId, userName,
    });
    return;
  }

  try {
    const { error } = await supabase
      .from('activity_log')
      .insert({
        dealership_id: dealershipId,
        user_id: userId,
        user_name: userName,
        action_type: actionType,
        entity_type: entityType,
        entity_id: entityId || null,
        customer_id: customerId || null,
        car_id: carId || null,
        description,
        metadata: metadata || null,
      });
    if (error) console.warn('[activityLogger] Insert failed:', error.message);
  } catch (err) {
    console.warn('[activityLogger] Network error:', err);
  }
}
