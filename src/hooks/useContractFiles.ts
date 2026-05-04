import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

export interface ContractFile {
  id: string;
  contract_id: string | null;
  dealership_id: string;
  file_name: string;
  storage_path: string;
  file_type: string | null;
  file_size: number | null;
  uploaded_by: string | null;
  created_at: string | null;
}

const BUCKET = 'contract-files';

// Mirrors customer-files: short-lived signed URL keyed by storage path,
// cached just under TTL so remounts (scroll, tab switch) reuse it.
const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

export function useContractFiles(contractId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['contract-files', contractId];

  const {
    data: files = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_attachments')
        .select('*')
        .eq('contract_id', contractId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ContractFile[];
    },
    enabled: !!contractId && options?.enabled !== false,
  });

  const uploadFile = useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) {
        throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');
      }

      const storagePath = `${profile.dealership_id}/${contractId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, file);
      if (uploadError) throw uploadError;

      const { data, error } = await supabase
        .from('contract_attachments')
        .insert({
          contract_id: contractId,
          dealership_id: profile.dealership_id,
          file_name: file.name,
          file_type: file.type,
          file_size: file.size,
          storage_path: storagePath,
          uploaded_by: profile.id,
        })
        .select()
        .single();
      if (error) {
        await supabase.storage.from(BUCKET).remove([storagePath]);
        throw error;
      }
      return data;
    },
    onSuccess: () => {
      toast.success('Fișier încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut încărca fișierul.');
    },
  });

  const deleteFile = useMutation({
    mutationFn: async (fileId: string) => {
      const { data: row, error: fetchError } = await supabase
        .from('contract_attachments')
        .select('storage_path')
        .eq('id', fileId)
        .single();
      if (fetchError) throw fetchError;

      if (row?.storage_path) {
        const { error: removeError } = await supabase.storage
          .from(BUCKET)
          .remove([row.storage_path]);
        if (removeError) throw removeError;
      }

      const { error } = await supabase.from('contract_attachments').delete().eq('id', fileId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Fișier șters.');
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut șterge fișierul.');
    },
  });

  return { files, isLoading, isError, uploadFile, deleteFile };
}

/**
 * Resolve a `contract-files` storage path to a fresh signed URL.
 * Bucket is private (D-S1) — never use `getPublicUrl` here.
 */
export function useContractFileSignedUrl(storagePath: string | null | undefined) {
  return useQuery({
    queryKey: ['contract-file-signed-url', storagePath],
    queryFn: async () => {
      if (!storagePath) return null;
      const { data } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      return data?.signedUrl ?? null;
    },
    enabled: !!storagePath,
    staleTime: SIGNED_URL_CACHE_MS,
    gcTime: SIGNED_URL_CACHE_MS,
  });
}
