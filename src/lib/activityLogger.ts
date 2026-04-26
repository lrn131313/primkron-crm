import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

interface LogActivityParams {
  actionType: string;
  entityType: string;
  entityId?: string;
  customerId?: string;
  carId?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Log an activity via the server-side `log_activity` RPC.
 * Identity (dealership_id, user_id, user_name) is resolved
 * server-side from auth.uid() — unforgeable.
 *
 * Never throws — errors are only logged to console.
 */
export async function logActivity(params: LogActivityParams): Promise<void> {
  const { actionType, entityType, entityId, customerId, carId, description, metadata } = params;

  try {
    const { error } = await supabase.rpc('log_activity', {
      p_action_type: actionType,
      p_entity_type: entityType,
      p_entity_id: entityId || null,
      p_customer_id: customerId || null,
      p_car_id: carId || null,
      p_description: description || '',
      p_metadata: (metadata ?? null) as Json,
    });
    if (error) console.warn('[activityLogger] RPC failed:', error.message);
  } catch (err) {
    console.warn('[activityLogger] Network error:', err);
  }
}
