import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AdminSearchDealer {
  id: string;
  company_name: string;
  cui: string;
  email: string;
}

export interface AdminSearchUser {
  id: string;
  full_name: string;
  email: string;
  dealership_id: string | null;
  dealership_name: string | null;
}

export interface AdminSearchPage {
  label: string;
  path: string;
}

export interface AdminSearchAuditEntry {
  id: string;
  description: string;
  entity_type: string;
  created_at: string;
  dealership_name: string | null;
}

export interface AdminSearchResults {
  dealers: AdminSearchDealer[];
  users: AdminSearchUser[];
  pages: AdminSearchPage[];
  auditLog: AdminSearchAuditEntry[];
}

export function useAdminSearch(query: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: ['admin-search', trimmed],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_search', { p_query: trimmed });
      if (error) throw error;
      return data as unknown as AdminSearchResults;
    },
    enabled: trimmed.length > 0,
    staleTime: 30_000,
  });
}
