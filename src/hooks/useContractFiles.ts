import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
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
      // DOC-S11 — defense-in-depth tenant filter. RLS already gates
      // this; the explicit predicate makes intent loud at the call site
      // and protects against future RLS regression.
      const { data, error } = await supabase
        .from('contract_attachments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('dealership_id', profile?.dealership_id ?? '')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ContractFile[];
    },
    enabled: !!contractId && !!profile?.dealership_id && options?.enabled !== false,
  });

  const uploadFile = useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) {
        throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');
      }

      // DOC-S18 — sanitize filename for the storage key. Storage uses
      // flat keys (no FS traversal) so this is hygiene + collision
      // avoidance, not a security boundary.
      const safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_');
      const storagePath = `${profile.dealership_id}/${contractId}/${Date.now()}-${safeName}`;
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
        // DOC-S19 — never let cleanup throw over the original DB error.
        try {
          await supabase.storage.from(BUCKET).remove([storagePath]);
        } catch (cleanupErr) {
          console.error('[useContractFiles] storage rollback failed:', cleanupErr);
        }
        throw error;
      }
      return data;
    },
    onSuccess: () => {
      toast.success('Fișier încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut încărca fișierul.');
    },
  });

  const deleteFile = useMutation({
    mutationFn: async (fileId: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      // DOC-S11 — defense-in-depth tenant filter on the lookup AND the
      // delete. RLS already gates these but the explicit predicate
      // makes intent loud at the call site.
      const { data: row, error: fetchError } = await supabase
        .from('contract_attachments')
        .select('storage_path')
        .eq('id', fileId)
        .eq('dealership_id', profile.dealership_id)
        .single();
      if (fetchError) throw fetchError;

      if (row?.storage_path) {
        const { error: removeError } = await supabase.storage
          .from(BUCKET)
          .remove([row.storage_path]);
        if (removeError) throw removeError;
      }

      const { error } = await supabase
        .from('contract_attachments')
        .delete()
        .eq('id', fileId)
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Fișier șters.');
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut șterge fișierul.');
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
