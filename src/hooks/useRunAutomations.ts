import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

interface RunAutomationsResult {
  success: boolean;
  tasks_created: number;
  rules_processed: number;
  errors?: string[];
  message: string;
}

export function useRunAutomations() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<RunAutomationsResult> => {
      const { data, error } = await supabase.functions.invoke('run-automations');

      if (error) {
        throw new Error(error.message || 'Nu s-au putut rula automațiunile.');
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      return data as RunAutomationsResult;
    },
    onSuccess: (result) => {
      // Refresh cron status + tasks list
      queryClient.invalidateQueries({ queryKey: ['cron-status'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });

      if (result.tasks_created > 0) {
        toast.success(result.message);
      } else {
        toast.info(result.message);
      }

      if (result.errors && result.errors.length > 0) {
        toast.warning(`${result.errors.length} erori la procesare. Verifică consola.`);
        console.warn('Automation errors:', result.errors);
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-au putut rula automațiunile.');
    },
  });
}
