import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';

interface IntrastatReportRow {
  id: string;
  flow: string;
  report_month: string | null;
  filter_country: string | null;
  row_count: number;
  total_value: number | null;
  snapshot_data: unknown;
  created_at: string;
  created_by: string;
}

interface SaveReportInput {
  flow: string;
  report_month: string | null;
  filter_country: string | null;
  row_count: number;
  total_value: number | null;
  snapshot_data: unknown[];
}

export function useIntrastatReports() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const queryClient = useQueryClient();

  const reportsQuery = useQuery({
    queryKey: queryKeys.intrastatReports(dealershipId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('intrastat_reports')
        .select(
          'id, flow, report_month, filter_country, row_count, total_value, created_at, created_by, snapshot_data'
        )
        .eq('dealership_id', dealershipId!)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as unknown as IntrastatReportRow[];
    },
    enabled: !!dealershipId,
  });

  const saveMutation = useMutation({
    mutationFn: async (input: SaveReportInput) => {
      if (!dealershipId || !profile?.id) throw new Error('Neautentificat');
      const { error } = await supabase.from('intrastat_reports').insert({
        dealership_id: dealershipId,
        created_by: profile.id,
        flow: input.flow,
        report_month: input.report_month,
        filter_country: input.filter_country,
        row_count: input.row_count,
        total_value: input.total_value,
        snapshot_data: input.snapshot_data as Json,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.intrastatReports(dealershipId) });
      toast.success('Raport salvat');
    },
    onError: (error) => aratEroarea(error, 'Eroare la salvarea raportului'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Neautentificat');
      const { error } = await supabase
        .from('intrastat_reports')
        .delete()
        .eq('id', id)
        .eq('dealership_id', dealershipId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.intrastatReports(dealershipId) });
      toast.success('Raport șters');
    },
  });

  return {
    reports: reportsQuery.data ?? [],
    isLoading: reportsQuery.isLoading,
    saveReport: saveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    deleteReport: deleteMutation.mutateAsync,
  };
}
