import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { logAdminAudit } from '@/hooks/useAdminData';
import type { SupportAttachmentMeta } from '@/hooks/useSupportTickets';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface AdminSupportTicket {
  id: string;
  dealership_id: string;
  company_name: string | null;
  created_by: string | null;
  created_by_email: string | null;
  created_by_name: string | null;
  subject: string;
  category: string;
  message: string;
  attachments: SupportAttachmentMeta[];
  status: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

const SELECT_COLS =
  'id, dealership_id, created_by, created_by_email, created_by_name, subject, category, message, attachments, status, created_at, updated_at, resolved_at, dealerships ( company_name )';

type RawRow = Omit<AdminSupportTicket, 'company_name' | 'attachments'> & {
  attachments: unknown;
  dealerships: { company_name: string | null } | null;
};

function mapRow(r: RawRow): AdminSupportTicket {
  const { dealerships, attachments, ...rest } = r;
  return {
    ...rest,
    company_name: dealerships?.company_name ?? null,
    // jsonb column; we control the write shape via submit_support_ticket.
    attachments: (attachments ?? []) as SupportAttachmentMeta[],
  };
}

/** All support tickets across every dealership (saas_admin only, enforced by RLS). */
export function useAdminSupportTickets() {
  return useQuery({
    queryKey: queryKeys.adminSupportTickets,
    queryFn: async (): Promise<AdminSupportTicket[]> => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select(SELECT_COLS)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => mapRow(r as unknown as RawRow));
    },
    staleTime: 30_000,
  });
}

export function useAdminSupportTicket(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.adminSupportTicket(id),
    queryFn: async (): Promise<AdminSupportTicket> => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select(SELECT_COLS)
        .eq('id', id ?? '')
        .single();
      if (error) throw error;
      return mapRow(data as unknown as RawRow);
    },
    enabled: !!id,
  });
}

/** Change a ticket's status via the admin RPC; logs an audit entry + refreshes caches. */
export function useSetSupportStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ticketId, status }: { ticketId: string; status: string }) => {
      const { error } = await supabase.rpc('admin_set_support_status', {
        p_ticket_id: ticketId,
        p_status: status,
      });
      if (error) throw error;
      await logAdminAudit({
        action: 'set_support_status',
        entity_type: 'support_ticket',
        entity_id: ticketId,
        details: { status },
      });
    },
    // No success toast here: DetailPageHeader fires it once the promise resolves
    // (INV-50 — avoid double-toast). We still surface the exact error on failure;
    // DetailPageHeader swallows the rejection and relies on this message.
    onSuccess: (_data, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminSupportTickets });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminSupportTicket(ticketId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminStats });
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : 'Nu s-a putut actualiza statusul.');
    },
  });
}

/** Resolve signed URLs for a ticket's private attachments (1h TTL). */
export async function signSupportAttachments(
  attachments: SupportAttachmentMeta[]
): Promise<Array<SupportAttachmentMeta & { url: string | null }>> {
  if (attachments.length === 0) return [];
  const { data } = await supabase.storage.from('support-attachments').createSignedUrls(
    attachments.map((a) => a.path),
    3600
  );
  return attachments.map((a, i) => ({ ...a, url: data?.[i]?.signedUrl ?? null }));
}
