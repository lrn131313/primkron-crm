import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

interface CustomerDocument {
  id: string;
  customer_id: string;
  deal_id: string | null;
  dealership_id: string;
  file_name: string;
  /**
   * Storage key inside the (private) `customer-files` bucket — source of truth
   * for displaying and deleting the object. Format:
   * `${dealership_id}/customers/${customerId}/<uuid-prefixed-name>`. Always
   * non-null for rows created after migration `20260430100000`; older rows
   * were backfilled from `file_url`.
   */
  storage_path: string | null;
  /**
   * Legacy public URL field. Pre-`20260430100000` rows have a public-bucket
   * URL here; new rows leave it `NULL`. Kept on the type for read-only
   * compatibility — never used for fresh uploads, never used for delete,
   * never rendered.
   */
  file_url: string | null;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
  uploaded_by: string | null;
  created_at: string;
  deleted_at: string | null;
}

export type { CustomerDocument };

export function useCustomerDocuments(customerId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['customer-documents', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_documents')
        .select('*')
        .eq('customer_id', customerId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerDocument[];
    },
    enabled: !!customerId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');

      // Path format is part of the Storage RLS contract (migration
      // `20260430100000`): `(storage.foldername(name))[1]` must equal the
      // caller's dealership_id. Don't reorder these segments without also
      // updating the `customer_files_*` policies.
      const storagePath = `${profile.dealership_id}/customers/${customerId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('customer-files')
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      // Bucket is private (CUST-D1): no `getPublicUrl` here — the file is
      // displayed via short-lived signed URLs created on demand by
      // `useCustomerDocumentSignedUrl`. We persist `storage_path` only;
      // `file_url` was made nullable in the same migration.
      const { data, error } = await supabase
        .from('customer_documents')
        .insert({
          customer_id: customerId,
          dealership_id: profile.dealership_id,
          file_name: file.name,
          storage_path: storagePath,
          file_type: file.type,
          file_size: file.size,
          uploaded_by: profile.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      // Read storage_path directly (no more URL splitting — CUST-D7). Old
      // backfilled rows have it; new rows always have it. Fall back to
      // file_url-derived path only if a row predates the backfill window
      // (paranoia, in practice 0 rows after migration `20260430100000`).
      const { data: doc, error: fetchError } = await supabase
        .from('customer_documents')
        .select('storage_path, file_url')
        .eq('id', docId)
        .single();
      if (fetchError) throw fetchError;

      let storagePath: string | null = doc.storage_path ?? null;
      if (!storagePath && doc.file_url) {
        const tail = doc.file_url.split('/customer-files/')[1];
        if (tail) storagePath = decodeURIComponent(tail);
      }

      if (storagePath) {
        await supabase.storage.from('customer-files').remove([storagePath]);
      }

      // Hard delete from DB
      const { error } = await supabase.from('customer_documents').delete().eq('id', docId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Document șters.');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
    onError: () => {
      toast.error('Nu s-a putut șterge documentul.');
    },
  });

  return { documents, isLoading, isError, uploadDocument, deleteDocument };
}

// Mirror of `MessageAttachment`: short-lived signed URL keyed by the storage
// path, cached just under TTL so remounts (scroll, tab switch) reuse it.
const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

/**
 * Resolve a `customer-files` object to a fresh signed URL. Pass the
 * `storage_path` (the new column) — falls back to extracting from a legacy
 * `file_url` if `storage_path` is null on a pre-migration row.
 */
export function useCustomerDocumentSignedUrl(doc: CustomerDocument | null) {
  const storagePath =
    doc?.storage_path ??
    (doc?.file_url
      ? (() => {
          const tail = doc.file_url!.split('/customer-files/')[1];
          return tail ? decodeURIComponent(tail) : null;
        })()
      : null);

  return useQuery({
    queryKey: ['customer-document-signed-url', storagePath],
    queryFn: async () => {
      if (!storagePath) return null;
      const { data } = await supabase.storage
        .from('customer-files')
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      return data?.signedUrl ?? null;
    },
    enabled: !!storagePath,
    staleTime: SIGNED_URL_CACHE_MS,
    gcTime: SIGNED_URL_CACHE_MS,
  });
}
