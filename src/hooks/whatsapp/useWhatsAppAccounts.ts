import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { WhatsAppAccountRow, WhatsAppPhoneNumberRow } from '@/types/whatsapp';

export interface WhatsAppAccountWithNumbers extends WhatsAppAccountRow {
  phone_numbers: WhatsAppPhoneNumberRow[];
}

export const useWhatsAppAccounts = () => {
  const { dealershipId } = useAuth();

  return useQuery({
    queryKey: queryKeys.whatsappAccounts(dealershipId ?? undefined),
    queryFn: async (): Promise<WhatsAppAccountWithNumbers[]> => {
      if (!dealershipId) return [];

      const { data, error } = await supabase
        .from('whatsapp_accounts')
        .select('*, phone_numbers:whatsapp_phone_numbers(*)')
        .eq('dealership_id', dealershipId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return (data ?? []) as WhatsAppAccountWithNumbers[];
    },
    enabled: Boolean(dealershipId),
  });
};

/**
 * Returns phone numbers the current user has access to (admin = all in dealership;
 * agent = access matrix or default_assigned). RLS handles the filter.
 */
export const useWhatsAppPhoneNumbers = () => {
  const { dealershipId } = useAuth();

  return useQuery({
    queryKey: queryKeys.whatsappPhoneNumbers(dealershipId ?? undefined),
    queryFn: async (): Promise<WhatsAppPhoneNumberRow[]> => {
      if (!dealershipId) return [];

      const { data, error } = await supabase
        .from('whatsapp_phone_numbers')
        .select('*')
        .order('created_at', { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(dealershipId),
  });
};
