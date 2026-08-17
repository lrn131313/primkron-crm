import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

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
  /** `null` cât timp factura n-a fost citită din arhivă — NU se presupune RON. */
  currency: string | null;
  status: 'new' | 'downloaded' | 'processed' | 'ignored' | 'error';
  /** De ce n-a putut fi citită factura. Însoţeşte `status = 'error'`. */
  import_error: string | null;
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

        // Match sender_cui to customers via cui
        const senderCuis = [
          ...new Set(invoices.filter((i) => i.sender_cui).map((i) => i.sender_cui as string)),
        ];

        const customerMap: Record<string, MatchedCustomer> = {};
        if (senderCuis.length > 0) {
          // Batch .in() queries to avoid PostgREST URL length limits (~1000 items)
          const BATCH_SIZE = 200;
          for (let i = 0; i < senderCuis.length; i += BATCH_SIZE) {
            const batch = senderCuis.slice(i, i + BATCH_SIZE);
            const { data: customersByCui } = await supabase
              .from('customers')
              .select('id, first_name, last_name, company_name, customer_type, cui')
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
      aratEroarea(error, 'Eroare la actualizarea statusului');
    },
  });

  // 🟥 Aici stătea `deleteReceived` — o mutaţie pe care n-o chema NICIUN ecran,
  // cu `.delete().eq('id', id)` fără filtru pe firmă. O uşă fără clanţă pe
  // dinăuntru, dar deschisă pe dinafară.
  //
  // Factura primită nu se şterge: pe ea stă deducerea de TVA. Baza o refuză de
  // acum (`trg_factura_primita_nu_se_sterge`), iar omul are `updateStatus` cu
  // starea „Ignorat" pentru ce nu-l interesează — rândul rămâne în evidenţă, dar
  // iese din lucru.

  return { receivedInvoices, isLoading, error, updateStatus };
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
      aratEroarea(error, 'Eroare la sincronizarea cu SPV');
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

      // Token-ul SPV NU mai trece prin browser: `anaf-proxy` şi-l ia singur din
      // setările dealership-ului apelantului, pe care le citeşte cu service_role.
      // Înainte se citea aici şi se trimitea înapoi în corpul cererii — iar
      // politica de SELECT pe `dealership_settings` e pentru toţi membrii
      // dealerului, nu doar pentru proprietar.
      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'download',
          idDescarcare: anafMessageId,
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
      aratEroarea(error, 'Eroare la descărcarea facturii');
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
