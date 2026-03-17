import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

// ============================================================================
// TYPES
// ============================================================================

export interface MatchedCustomer {
  id: string;
  name: string;
}

export interface ReceivedInvoice {
  id: string;
  dealership_id: string;
  anaf_message_id: string;
  anaf_upload_index: string | null;
  message_type: string;
  message_details: string | null;
  sender_cui: string | null;
  receiver_cui: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  total_without_vat: number | null;
  vat_total: number | null;
  total_with_vat: number | null;
  currency: string;
  status: 'new' | 'downloaded' | 'processed' | 'ignored' | 'error';
  xml_storage_path: string | null;
  anaf_created_at: string | null;
  downloaded_at: string | null;
  processed_at: string | null;
  created_at: string;
  updated_at: string;
  matched_customer: MatchedCustomer | null;
}

export const RECEIVED_STATUS_LABELS: Record<string, string> = {
  new: 'Nou',
  downloaded: 'Descărcat',
  processed: 'Procesat',
  ignored: 'Ignorat',
  error: 'Eroare',
};

export const RECEIVED_STATUS_COLORS: Record<string, string> = {
  new: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  downloaded:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  processed:
    'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  ignored:
    'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700',
  error:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
};

export const MESSAGE_TYPE_LABELS: Record<string, string> = {
  'FACTURA PRIMITA': 'Factură primită',
  'FACTURA TRIMISA': 'Factură trimisă',
  'ERORI FACTURA': 'Erori factură',
  'MESAJ CUMPARATOR PRIMIT': 'Mesaj cumpărător primit',
  'MESAJ CUMPARATOR TRANSMIS': 'Mesaj cumpărător transmis',
};

// ============================================================================
// HOOKS
// ============================================================================

export function useReceivedInvoices() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: receivedInvoices = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['received-invoices', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];
      try {
        const { data, error } = await supabase
          .from('received_invoices')
          .select('*')
          .eq('dealership_id', profile.dealership_id)
          .order('anaf_created_at', { ascending: false });
        // Table may not exist yet (migration not applied)
        if (error) return [];
        const invoices = (data || []) as Omit<ReceivedInvoice, 'matched_customer'>[];

        // Match sender_cui to customers via cnp_cui
        const senderCuis = [
          ...new Set(invoices.filter((i) => i.sender_cui).map((i) => i.sender_cui as string)),
        ];

        const customerMap: Record<string, MatchedCustomer> = {};
        if (senderCuis.length > 0) {
          // Batch .in() queries to avoid PostgREST URL length limits (~1000 items)
          const BATCH_SIZE = 200;
          for (let i = 0; i < senderCuis.length; i += BATCH_SIZE) {
            const batch = senderCuis.slice(i, i + BATCH_SIZE);
            // Match on new `cui` column first, then fall back to legacy `cnp_cui`
            const { data: customersByCui } = await supabase
              .from('customers')
              .select('id, first_name, last_name, company_name, customer_type, cnp_cui, cui')
              .eq('dealership_id', profile.dealership_id)
              .in('cui', batch);

            for (const c of customersByCui || []) {
              if (c.cui) {
                const name =
                  c.customer_type === 'business'
                    ? c.company_name || `${c.first_name} ${c.last_name}`
                    : `${c.first_name} ${c.last_name}`;
                customerMap[c.cui] = { id: c.id, name: name.trim() };
              }
            }

            // Also match on legacy cnp_cui for customers not yet migrated
            const unmatchedCuis = batch.filter((cui) => !customerMap[cui]);
            if (unmatchedCuis.length > 0) {
              const { data: customersByLegacy } = await supabase
                .from('customers')
                .select('id, first_name, last_name, company_name, customer_type, cnp_cui')
                .eq('dealership_id', profile.dealership_id)
                .in('cnp_cui', unmatchedCuis);

              for (const c of customersByLegacy || []) {
                if (c.cnp_cui && !customerMap[c.cnp_cui]) {
                  const name =
                    c.customer_type === 'business'
                      ? c.company_name || `${c.first_name} ${c.last_name}`
                      : `${c.first_name} ${c.last_name}`;
                  customerMap[c.cnp_cui] = { id: c.id, name: name.trim() };
                }
              }
            }
          }
        }

        return invoices.map((inv) => ({
          ...inv,
          matched_customer: inv.sender_cui ? customerMap[inv.sender_cui] || null : null,
        })) as ReceivedInvoice[];
      } catch {
        return [];
      }
    },
    enabled: !!profile?.dealership_id,
    retry: false,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ReceivedInvoice['status'] }) => {
      const updateData: Record<string, unknown> = { status };
      if (status === 'processed') updateData.processed_at = new Date().toISOString();
      if (status === 'downloaded') updateData.downloaded_at = new Date().toISOString();

      const { error } = await supabase.from('received_invoices').update(updateData).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.receivedInvoices });
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la actualizarea statusului');
    },
  });

  const deleteReceived = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('received_invoices').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.receivedInvoices });
      toast.success('Factură primită ștearsă');
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la ștergere');
    },
  });

  return { receivedInvoices, isLoading, error, updateStatus, deleteReceived };
}

// ============================================================================
// SPV Inbox Sync
// ============================================================================

export function useSyncSpvInbox() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ zile = 30 }: { zile?: number } = {}) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'sync_inbox',
          dealershipId: profile.dealership_id,
          zile,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      return data as { success: boolean; results: Array<{ synced: number; errors: string[] }> };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.receivedInvoices });
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });

      const totalSynced = data?.results?.reduce((sum, r) => sum + r.synced, 0) ?? 0;
      const totalErrors = data?.results?.reduce((sum, r) => sum + r.errors.length, 0) ?? 0;

      if (totalSynced > 0) {
        toast.success(`${totalSynced} facturi sincronizate din SPV`);
      } else if (totalErrors > 0) {
        toast.warning('Sincronizare cu erori. Verifică conexiunea ANAF.');
      } else {
        toast.info('Nu sunt facturi noi în SPV');
      }
    },
    onError: (error) => {
      console.error('SPV sync error:', error);
      toast.error('Eroare la sincronizarea cu SPV');
    },
  });
}

// ============================================================================
// Download received invoice ZIP from ANAF
// ============================================================================

export function useDownloadReceivedInvoice() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      messageId,
      anafMessageId,
    }: {
      messageId: string;
      anafMessageId: string;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      // Get SPV settings for token
      const { data: settings } = await supabase
        .from('dealership_settings')
        .select('spv_token, spv_test_mode')
        .eq('dealership_id', profile.dealership_id)
        .single();

      if (!settings?.spv_token) throw new Error('Token SPV neconfigurat');

      // Download ZIP via proxy
      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'download',
          idDescarcare: anafMessageId,
          token: settings.spv_token,
          testMode: settings.spv_test_mode ?? true,
        },
      });

      if (error) throw error;

      // Trigger browser download
      const blob = new Blob([data], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `factura_primita_${anafMessageId}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      // Update status to downloaded
      await supabase
        .from('received_invoices')
        .update({ status: 'downloaded', downloaded_at: new Date().toISOString() })
        .eq('id', messageId);

      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.receivedInvoices });
      toast.success('Factură descărcată');
    },
    onError: (error) => {
      console.error('Download error:', error);
      toast.error('Eroare la descărcarea facturii');
    },
  });
}

// ============================================================================
// SPV Last Sync Info
// ============================================================================

export function useSpvSyncInfo() {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['spv-sync-info', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return null;
      try {
        const { data, error } = await supabase
          .from('dealership_settings')
          .select('spv_last_synced_at, spv_last_sync_count')
          .eq('dealership_id', profile.dealership_id)
          .single();
        // Columns may not exist yet (migration not applied)
        if (error) return null;
        return data as { spv_last_synced_at: string | null; spv_last_sync_count: number } | null;
      } catch {
        return null;
      }
    },
    enabled: !!profile?.dealership_id,
    retry: false,
  });
}
