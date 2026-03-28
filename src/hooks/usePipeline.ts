import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

export const PIPELINE_STAGES = [
  { value: 'nou', label: 'Nou', color: 'slate', probability: 10 },
  { value: 'contactat', label: 'Contactat', color: 'blue', probability: 25 },
  { value: 'interesat', label: 'Interesat', color: 'cyan', probability: 40 },
  { value: 'oferta_trimisa', label: 'Ofertă trimisă', color: 'yellow', probability: 60 },
  { value: 'negociere', label: 'Negociere', color: 'amber', probability: 80 },
  { value: 'castigat', label: 'Câștigat', color: 'green', probability: 100 },
  { value: 'pierdut', label: 'Pierdut', color: 'red', probability: 0 },
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number]['value'];

export const LEAD_SOURCES = [
  { value: 'website', label: 'Website' },
  { value: 'showroom', label: 'Showroom' },
  { value: 'referral', label: 'Recomandare' },
  { value: 'social_media', label: 'Social Media' },
  { value: 'phone', label: 'Telefon' },
  { value: 'other', label: 'Altele' },
] as const;

export const DEAL_PRIORITIES = [
  { value: 'low', label: 'Scăzută', color: 'gray' },
  { value: 'medium', label: 'Medie', color: 'yellow' },
  { value: 'high', label: 'Ridicată', color: 'red' },
] as const;

export interface PipelineFilters {
  search?: string;
  stage?: string[];
  assignedTo?: string[];
  showClosed?: boolean;
  source?: string[];
  priority?: string[];
  dateFrom?: string;
  dateTo?: string;
}

export interface PipelineDeal {
  id: string;
  deal_name: string;
  stage: string | null;
  expected_price: number | null;
  probability_percentage: number | null;
  closed_date: string | null;
  loss_reason: string | null;
  notes: string | null;
  source: string | null;
  priority: string | null;
  stage_changed_at: string | null;
  customer_id: string;
  car_id: string | null;
  assigned_to: string;
  dealership_id: string;
  follow_up_date: string | null;
  created_at: string | null;
  updated_at: string | null;
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
    email: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    list_price: number;
  } | null;
  assigned: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  sale: { id: string } | null;
}

export interface DealFormData {
  deal_name: string;
  customer_id: string;
  car_id?: string | null;
  assigned_to: string;
  stage: string;
  expected_price?: number | null;
  probability_percentage?: number | null;
  notes?: string | null;
  loss_reason?: string | null;
  source?: string | null;
  priority?: string | null;
  follow_up_date?: string | null;
}

export const usePipeline = (filters: PipelineFilters = {}) => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const {
    data: deals = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['pipeline', dealershipId, filters],
    queryFn: async () => {
      if (!dealershipId) return [];

      let query = supabase
        .from('sales_pipeline')
        .select(`
          *,
          customer:customers!inner(id, first_name, last_name, company_name, customer_type, phone, email, deleted_at),
          car:cars(id, make, model, year, list_price),
          assigned:profiles(id, full_name, avatar_url),
          sale:sales!sales_pipeline_deal_id_fkey(id)
        `)
        .eq('dealership_id', dealershipId)
        .is('customer.deleted_at', null)
        .order('updated_at', { ascending: false, nullsFirst: false });

      // Search is applied client-side for diacritic-insensitive matching

      if (filters.stage && filters.stage.length > 0) {
        query = query.in('stage', filters.stage);
      }

      if (filters.assignedTo && filters.assignedTo.length > 0) {
        query = query.in('assigned_to', filters.assignedTo);
      }

      if (filters.source && filters.source.length > 0) {
        query = query.in('source', filters.source);
      }

      if (filters.priority && filters.priority.length > 0) {
        query = query.in('priority', filters.priority);
      }

      if (filters.dateFrom) {
        query = query.gte('created_at', filters.dateFrom);
      }

      if (filters.dateTo) {
        query = query.lte('created_at', `${filters.dateTo}T23:59:59`);
      }

      if (!filters.showClosed) {
        query = query.not('stage', 'in', '("castigat","pierdut")');
      }

      const { data, error } = await query;

      if (error) throw error;
      let result = data as PipelineDeal[];

      if (filters.search?.trim()) {
        const normalize = (s: string) =>
          s
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
        const term = normalize(filters.search.trim());
        result = result.filter((d: any) => {
          const fields = [
            d.deal_name,
            d.customer?.first_name,
            d.customer?.last_name,
            d.customer?.company_name,
          ].filter(Boolean) as string[];
          return fields.some((f) => normalize(f).includes(term));
        });
      }

      return result;
    },
    enabled: !!dealershipId,
  });

  const addDeal = useMutation({
    mutationFn: async (dealData: DealFormData) => {
      if (!dealershipId) {
        throw new Error('Nu s-a putut determina dealership-ul');
      }

      const { data, error } = await supabase
        .from('sales_pipeline')
        .insert({
          ...dealData,
          dealership_id: dealershipId,
          stage_changed_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: async (data) => {
      if (dealershipId && profile?.id) {
        await logActivity({
          dealershipId,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'deal_created',
          entityType: 'sales_pipeline',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: `Deal creat: ${data.deal_name}`,
        });
        // Also insert note into deal_notes table so it appears in the Notițe tab
        if (data.notes?.trim()) {
          const { error: noteError } = await supabase.from('deal_notes').insert({
            deal_id: data.id,
            dealership_id: dealershipId,
            created_by: profile.id,
            content: data.notes.trim(),
          });
          if (noteError) {
            console.error('Failed to insert deal note:', noteError);
            toast.error('Eroare la salvarea notelor');
          } else {
            queryClient.invalidateQueries({ queryKey: ['deal-notes', data.id] });
          }
        }
      }
      // Lead status forward-only: new/contacted → interested
      if (data.customer_id) {
        await supabase
          .from('customers')
          .update({ lead_status: 'interested' })
          .eq('id', data.customer_id)
          .in('lead_status', ['new', 'contacted']);
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: ['customer'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog() });
      queryClient.invalidateQueries({ queryKey: ['deal-activity-log', data.id] });
      toast.success('Deal-ul a fost creat cu succes.');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const updateDeal = useMutation({
    mutationFn: async ({
      id,
      updated_at: passedUpdatedAt,
      ...dealData
    }: DealFormData & { id: string; updated_at?: string | null }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fetch current deal for stage transition logic + optimistic locking
      const { data: currentDeal } = await supabase
        .from('sales_pipeline')
        .select('stage, closed_date, updated_at')
        .eq('id', id)
        .single();

      const lockUpdatedAt = passedUpdatedAt || currentDeal?.updated_at;

      // Apply stage transition logic when stage is being changed
      if (dealData.stage) {
        const stageInfo = PIPELINE_STAGES.find((s) => s.value === dealData.stage);
        const isClosed = dealData.stage === 'castigat' || dealData.stage === 'pierdut';

        dealData.probability_percentage = stageInfo?.probability ?? dealData.probability_percentage;

        if (currentDeal && currentDeal.stage !== dealData.stage) {
          const updatePayload = dealData as Record<string, unknown>;
          updatePayload.stage_changed_at = new Date().toISOString();

          if (isClosed) {
            updatePayload.closed_date = new Date().toISOString().split('T')[0];
          } else if (currentDeal.closed_date) {
            updatePayload.closed_date = null;
          }
        }
      }

      let query = supabase
        .from('sales_pipeline')
        .update(dealData)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (lockUpdatedAt) {
        query = query.eq('updated_at', lockUpdatedAt);
      }

      const { data, error } = await query.select().single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error('Deal-ul a fost modificat de altcineva. Te rugăm să reîncarci pagina.');
        }
        throw error;
      }
      return data;
    },
    onSuccess: async (data) => {
      if (dealershipId && profile?.id) {
        await logActivity({
          dealershipId,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'deal_updated',
          entityType: 'sales_pipeline',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: `Deal actualizat: ${data.deal_name}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog() });
      queryClient.invalidateQueries({ queryKey: ['deal-activity-log', data.id] });
      toast.success('Modificările au fost salvate.');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const updateStage = useMutation({
    mutationFn: async ({
      id,
      stage,
      updated_at: passedUpdatedAt,
    }: {
      id: string;
      stage: string;
      updated_at?: string | null;
    }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fetch previous stage + updated_at for optimistic locking
      const { data: prevDeal } = await supabase
        .from('sales_pipeline')
        .select('stage, customer_id, car_id, updated_at')
        .eq('id', id)
        .single();

      const lockUpdatedAt = passedUpdatedAt || prevDeal?.updated_at;

      // Prevent moving a won deal back if it has a linked sale or signed contract
      if (prevDeal?.stage === 'castigat' && stage !== 'castigat' && stage !== 'pierdut') {
        // Check for linked sale
        const { data: linkedSale } = await supabase
          .from('sales')
          .select('id')
          .eq('pipeline_deal_id', id)
          .limit(1)
          .maybeSingle();

        if (linkedSale) {
          throw new Error(
            'Acest deal are o vânzare înregistrată. Ștergeți vânzarea înainte de a muta deal-ul înapoi.'
          );
        }

        // Check for signed contracts linked to the same customer + car
        if (prevDeal.customer_id) {
          let contractQuery = supabase
            .from('contracts')
            .select('id')
            .eq('customer_id', prevDeal.customer_id)
            .eq('dealership_id', dealershipId)
            .eq('status', 'signed')
            .limit(1);

          if (prevDeal.car_id) {
            contractQuery = contractQuery.eq('car_id', prevDeal.car_id);
          }

          const { data: signedContract } = await contractQuery.maybeSingle();

          if (signedContract) {
            throw new Error(
              'Acest deal are un contract semnat. Anulați contractul înainte de a muta deal-ul înapoi.'
            );
          }
        }
      }

      const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
      const isClosed = stage === 'castigat' || stage === 'pierdut';

      const updateData: Record<string, unknown> = {
        stage,
        probability_percentage: stageInfo?.probability ?? null,
        stage_changed_at: new Date().toISOString(),
      };

      if (isClosed) {
        updateData.closed_date = new Date().toISOString().split('T')[0];
      } else {
        updateData.closed_date = null;
        // Clear loss_reason and loss_details when reopening from 'pierdut'
        if (prevDeal?.stage === 'pierdut') {
          updateData.loss_reason = null;
          updateData.loss_details = null;
        }
      }

      let query = supabase
        .from('sales_pipeline')
        .update(updateData)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (lockUpdatedAt) {
        query = query.eq('updated_at', lockUpdatedAt);
      }

      const { data, error } = await query.select().single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error('Deal-ul a fost modificat de altcineva. Te rugăm să reîncarci pagina.');
        }
        throw error;
      }
      return { ...data, prevStage: prevDeal?.stage };
    },
    onSuccess: async (data) => {
      if (dealershipId && profile?.id) {
        const oldStage = data.prevStage || 'necunoscut';
        const newStage = data.stage || 'necunoscut';
        const oldLabel = PIPELINE_STAGES.find((s) => s.value === oldStage)?.label || oldStage;
        const newLabel = PIPELINE_STAGES.find((s) => s.value === newStage)?.label || newStage;
        await logActivity({
          dealershipId,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'deal_stage_changed',
          entityType: 'sales_pipeline',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: `Deal: ${oldLabel} → ${newLabel}`,
          metadata: { old_stage: oldStage, new_stage: newStage },
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog() });
      queryClient.invalidateQueries({ queryKey: ['deal-activity-log', data.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const deleteDeal = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fetch deal info before deletion for activity log
      const { data: dealData } = await supabase
        .from('sales_pipeline')
        .select('deal_name, customer_id, car_id')
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .maybeSingle();

      const { error } = await supabase
        .from('sales_pipeline')
        .delete()
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (error) throw error;
      return {
        id,
        dealName: dealData?.deal_name,
        customerId: dealData?.customer_id,
        carId: dealData?.car_id,
      };
    },
    onSuccess: async (result) => {
      if (dealershipId && profile?.id && result) {
        await logActivity({
          dealershipId,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'deal_deleted',
          entityType: 'sales_pipeline',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: `Deal șters: ${result.dealName || ''}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog() });
      queryClient.invalidateQueries({ queryKey: ['deal-activity-log', result.id] });
      toast.success('Deal-ul a fost eliminat.');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  return {
    deals,
    isLoading,
    error,
    addDeal,
    updateDeal,
    updateStage,
    deleteDeal,
  };
};
