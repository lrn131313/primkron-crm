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
// XML Generator (e-Transport specific XML, NOT UBL)
// ============================================================================

function generateEtransportXml(
  data: EtransportData,
  sale: { sale_price: number; car_make?: string; car_model?: string; car_vin?: string },
  supplier: { cui: string; name: string }
): string {
  const tara = escapeXml(data.tara_org || 'RO');
  return `<?xml version="1.0" encoding="UTF-8"?>
<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2">
  <decl codBirouVamal="" codOperatiune="${escapeXml(data.tip_operatiune)}" scopOperatiune="${escapeXml(data.scop_operatiune)}">
    <notifTraseu>
      <vehiculRutier nr="${escapeXml(data.nr_vehicul)}"${data.nr_remorca ? ` nrRemorca="${escapeXml(data.nr_remorca)}"` : ''} taraOrg="${tara}" />
      <locStartTraseu>
        <adresa>${escapeXml(data.loc_start_addr)}</adresa>
        <localitate>${escapeXml(data.loc_start_city)}</localitate>
        <judet>${escapeXml(data.loc_start_county)}</judet>
        <tara>${tara}</tara>
      </locStartTraseu>
      <locFinalTraseu>
        <adresa>${escapeXml(data.loc_end_addr)}</adresa>
        <localitate>${escapeXml(data.loc_end_city)}</localitate>
        <judet>${escapeXml(data.loc_end_county)}</judet>
        <tara>${tara}</tara>
      </locFinalTraseu>
      <dataTransport>${escapeXml(data.data_transport.split('T')[0])}</dataTransport>
    </notifTraseu>
    <parteneri>
      <furnizor cif="${escapeXml(supplier.cui)}" denumire="${escapeXml(supplier.name)}" />
    </parteneri>
    <bunuriTransportate>
      <bun codNC="${escapeXml(data.cod_nc)}" denumireMarfa="${escapeXml(`${sale.car_make || ''} ${sale.car_model || ''}`.trim() || 'Autoturism')}" greutateBruta="${data.greutate_bruta}" valoare="${sale.sale_price}"${sale.car_vin ? ` codIdentificare="${escapeXml(sale.car_vin)}"` : ''} />
    </bunuriTransportate>
  </decl>
</eTransport>`;
}

function escapeXml(s: string | null | undefined): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ============================================================================
// HOOKS
// ============================================================================

/**
 * Save e-Transport data on a sale and optionally generate + send XML.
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
 * Generate e-Transport XML, send to ANAF, and update sale.
 */
export function useSendEtransportDeclaration() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      saleId,
      data,
      sale,
      supplier,
    }: {
      saleId: string;
      data: EtransportData;
      sale: { sale_price: number; car_make?: string; car_model?: string; car_vin?: string };
      supplier: { cui: string; name: string };
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const xml = generateEtransportXml(data, sale, supplier);

      // Send to ANAF via proxy
      const { data: response, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'etransport_upload',
          cui: supplier.cui,
          xml,
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      if (response?.error) throw new Error(response.error);

      // Update sale with response
      const updateData: Record<string, unknown> = {
        etransport_status: 'sent',
        etransport_sent_at: new Date().toISOString(),
        etransport_data: data,
      };

      // ANAF returns index_incarcare on success
      if (response?.index_incarcare) {
        updateData.etransport_upload_id = String(response.index_incarcare);
      }
      // If UIT is returned immediately
      if (response?.UIT) {
        updateData.etransport_uit = response.UIT;
        updateData.etransport_status = 'confirmed';
      }

      const { error: updateErr } = await supabase
        .from('sales')
        .update(updateData)
        .eq('id', saleId)
        .eq('dealership_id', profile.dealership_id);

      if (updateErr) throw updateErr;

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
          actionType: data?.UIT ? 'etransport_confirmed' : 'etransport_sent',
          entityType: 'sale',
          entityId: variables.saleId,
          description: data?.UIT
            ? `Declarație e-Transport confirmată. UIT: ${data.UIT}`
            : 'Declarație e-Transport trimisă la ANAF',
          metadata: { uit: data?.UIT, upload_id: data?.index_incarcare },
        });
      }

      if (data?.UIT) {
        toast.success(`Declarație e-Transport trimisă. UIT: ${data.UIT}`);
      } else {
        toast.success('Declarație e-Transport trimisă la ANAF');
      }
    },
    onError: (error) => {
      console.error('e-Transport send error:', error);
      toast.error('Eroare la trimiterea declarației e-Transport');
    },
  });
}

/**
 * Check e-Transport declaration status and update UIT code.
 */
export function useCheckEtransportStatus() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ saleId, uploadId }: { saleId: string; uploadId: string }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data: response, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'etransport_status',
          indexIncarcare: uploadId,
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;

      const updateData: Record<string, unknown> = {};

      if (response?.UIT) {
        updateData.etransport_uit = response.UIT;
        updateData.etransport_status = 'confirmed';
      } else if (response?.stare === 'nok' || response?.Errors) {
        updateData.etransport_status = 'error';
        updateData.etransport_error =
          response?.Errors?.[0]?.errorMessage || 'Declarație respinsă de ANAF';
      }

      if (Object.keys(updateData).length > 0) {
        const { error: updateErr } = await supabase
          .from('sales')
          .update(updateData)
          .eq('id', saleId)
          .eq('dealership_id', profile.dealership_id);
        if (updateErr) throw updateErr;
      }

      return response;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sale() });
      if (data?.UIT && profile?.dealership_id) {
        logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || '',
          actionType: 'etransport_confirmed',
          entityType: 'sale',
          entityId: variables.saleId,
          description: `UIT primit de la ANAF: ${data.UIT}`,
          metadata: { uit: data.UIT },
        });
        toast.success(`UIT primit: ${data.UIT}`);
      } else {
        toast.info('Status verificat');
      }
    },
    onError: () => {
      toast.error('Eroare la verificarea statusului e-Transport');
    },
  });
}
