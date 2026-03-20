import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

// ============================================================================
// TYPES
// ============================================================================

export interface EtransportData {
  nr_vehicul: string; // transport vehicle plate number
  nr_remorca?: string; // trailer plate number
  loc_start_addr: string; // start address
  loc_start_city: string;
  loc_start_county: string;
  loc_end_addr: string; // end address
  loc_end_city: string;
  loc_end_county: string;
  data_transport: string; // transport date ISO
  greutate_bruta: number; // gross weight in kg
  scop_operatiune: string; // operation purpose code
  tip_operatiune: string; // operation type code
  cod_nc: string; // NC commodity code (8703 for vehicles)
  tara_org?: string; // origin country (default RO)
}

export const SCOP_OPERATIUNE_OPTIONS = [
  { value: '101', label: 'Comercializare (vânzare)' },
  { value: '201', label: 'Transport propriu' },
  { value: '301', label: 'Operațiuni în nume propriu' },
  { value: '401', label: 'Transfer depozit/punct de lucru' },
  { value: '501', label: 'Restituire' },
  { value: '601', label: 'Donație' },
  { value: '701', label: 'Altele' },
] as const;

export const TIP_OPERATIUNE_OPTIONS = [
  { value: '10', label: 'Intracomunitar' },
  { value: '20', label: 'Intern' },
  { value: '30', label: 'Import' },
  { value: '40', label: 'Export' },
] as const;

export const ETRANSPORT_STATUS_LABELS: Record<string, string> = {
  not_required: 'Nu necesită',
  draft: 'Ciornă',
  sent: 'Trimis',
  confirmed: 'Confirmat (UIT)',
  error: 'Eroare',
};

export const ETRANSPORT_STATUS_COLORS: Record<string, string> = {
  not_required: 'bg-gray-100 text-gray-600 border-gray-200',
  draft: 'bg-amber-100 text-amber-700 border-amber-200',
  sent: 'bg-blue-100 text-blue-700 border-blue-200',
  confirmed: 'bg-green-100 text-green-700 border-green-200',
  error: 'bg-red-100 text-red-700 border-red-200',
};

// ============================================================================
// HOOKS
// ============================================================================

/**
 * Save e-Transport data on a sale as draft (no ANAF submission).
 */
export function useSaveEtransportData() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ saleId, data }: { saleId: string; data: EtransportData }) => {
      const { error } = await supabase
        .from('sales')
        .update({
          etransport_data: data,
          etransport_status: 'draft',
        } as Record<string, unknown>)
        .eq('id', saleId)
        .eq('dealership_id', profile?.dealership_id);

      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sale() });
      queryClient.invalidateQueries({ queryKey: queryKeys.sales });
      if (profile?.dealership_id) {
        logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || '',
          actionType: 'etransport_draft',
          entityType: 'sale',
          entityId: variables.saleId,
          description: 'Declarație e-Transport salvată ca ciornă',
        });
      }
      toast.success('Date e-Transport salvate');
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la salvarea datelor e-Transport');
    },
  });
}

/**
 * Submit e-Transport declaration to ANAF via etransport-proxy Edge Function.
 * The Edge Function builds XML from sale's etransport_data and updates the sale record.
 */
export function useSendEtransportDeclaration() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ saleId }: { saleId: string }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data: response, error } = await supabase.functions.invoke('etransport-proxy', {
        body: {
          action: 'upload',
          saleId,
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      if (response?.error) throw new Error(response.error);

      return response;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sale() });
      queryClient.invalidateQueries({ queryKey: queryKeys.sales });

      if (profile?.dealership_id) {
        logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || '',
          actionType: data?.uit ? 'etransport_confirmed' : 'etransport_sent',
          entityType: 'sale',
          entityId: variables.saleId,
          description: data?.uit
            ? `Declarație e-Transport confirmată. UIT: ${data.uit}`
            : 'Declarație e-Transport trimisă la ANAF',
          metadata: { uit: data?.uit, upload_id: data?.upload_id },
        });
      }

      if (data?.uit) {
        toast.success(`Declarație e-Transport trimisă. UIT: ${data.uit}`);
      } else {
        toast.success('Declarație e-Transport trimisă la ANAF');
      }
    },
    onError: (error) => {
      console.error('e-Transport send error:', error);
      toast.error(error.message || 'Eroare la trimiterea declarației e-Transport');
    },
  });
}

/**
 * Check e-Transport declaration status via etransport-proxy Edge Function.
 * The Edge Function fetches status from ANAF and updates the sale record.
 */
export function useCheckEtransportStatus() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ saleId }: { saleId: string }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data: response, error } = await supabase.functions.invoke('etransport-proxy', {
        body: {
          action: 'status',
          saleId,
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      return response;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sale() });
      if (data?.uit && profile?.dealership_id) {
        logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || '',
          actionType: 'etransport_confirmed',
          entityType: 'sale',
          entityId: variables.saleId,
          description: `UIT primit de la ANAF: ${data.uit}`,
          metadata: { uit: data.uit },
        });
        toast.success(`UIT primit: ${data.uit}`);
      } else if (data?.error) {
        toast.error(`Eroare ANAF: ${data.error}`);
      } else {
        toast.info('Status verificat');
      }
    },
    onError: () => {
      toast.error('Eroare la verificarea statusului e-Transport');
    },
  });
}
