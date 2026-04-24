import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { WhatsAppTemplateRow } from '@/types/whatsapp';

/**
 * Fetch templates for a given WhatsApp account.
 * Defaults to approved-only; pass `includeAll` for admin audit views.
 */
export const useWhatsAppTemplates = (accountId: string | null, includeAll = false) => {
  return useQuery({
    queryKey: [
      ...queryKeys.whatsappTemplates(accountId ?? undefined),
      includeAll ? 'all' : 'approved',
    ],
    queryFn: async (): Promise<WhatsAppTemplateRow[]> => {
      if (!accountId) return [];
      let query = supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('account_id', accountId)
        .order('name', { ascending: true });
      if (!includeAll) query = query.eq('status', 'approved');
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(accountId),
    staleTime: 60_000,
  });
};
