import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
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
  /**
   * Optional CRM-document-type tag (slug from `CONTRACT_TYPES`). `null` =
   * generic upload ("Alt tip"). Set on upload via `DocumentTypeTagSelect`.
   */
  crm_document_type: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export type { CustomerDocument };

// Storage path uses a UUID prefix; the original file.name lives in the DB
// column only (CUST-D6). Extension is normalized to safe lowercase chars so
// path-decoding round-trips cleanly and signed-URL generation never trips on
// special characters in the user-supplied filename.
function sanitizedExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return '';
  const raw = fileName.slice(dot + 1).toLowerCase();
  const safe = raw.replace(/[^a-z0-9]/g, '').slice(0, 12);
  return safe ? `.${safe}` : '';
}

export function useCustomerDocuments(customerId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['customer-documents', customerId, dealershipId],
    queryFn: async () => {
      // CUST-D4: defense-in-depth — RLS already gates this query, but adding
      // the explicit tenant filter protects future refactors against a
      // dropped policy and makes the query intent loud at the call site.
      const { data, error } = await supabase
        .from('customer_documents')
        .select('*')
        .eq('customer_id', customerId)
        .eq('dealership_id', dealershipId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerDocument[];
    },
    enabled: !!customerId && !!dealershipId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (input: { file: File; crmDocumentType?: string | null }) => {
      const { file, crmDocumentType } = input;
      if (!dealershipId) throw new Error('No dealership');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');

      // CUST-D6: storage key is a UUID + sanitized extension — no
      // user-controlled segment in the path. Original file.name is preserved
      // in the DB `file_name` column for display.
      // Path format is part of the Storage RLS contract (migration
      // `20260430100000`): `(storage.foldername(name))[1]` must equal the
      // caller's dealership_id. Don't reorder these segments without also
      // updating the `customer_files_*` policies.
      const storagePath = `${dealershipId}/customers/${customerId}/${crypto.randomUUID()}${sanitizedExtension(file.name)}`;
      const { error: uploadError } = await supabase.storage
        .from('customer-files')
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      // Bucket is private (CUST-D1): no `getPublicUrl` here — the file is
      // displayed via short-lived signed URLs created on demand by
      // `useCustomerDocumentSignedUrl`. We persist `storage_path` only;
      // `file_url` was made nullable in the same migration.
      //
      // CUST-D5: storage upload happens before the DB insert. If the insert
      // fails (RLS, network, constraint), the file would otherwise sit
      // orphaned in the bucket forever. Surface the original error to the
      // user but best-effort-clean the orphan first.
      try {
        const { data, error } = await supabase
          .from('customer_documents')
          .insert({
            customer_id: customerId,
            dealership_id: dealershipId,
            file_name: file.name,
            storage_path: storagePath,
            file_type: file.type,
            file_size: file.size,
            crm_document_type: crmDocumentType ?? null,
            uploaded_by: profile?.id ?? null,
          })
          .select()
          .single();
        if (error) throw error;
        return data;
      } catch (err) {
        try {
          await supabase.storage.from('customer-files').remove([storagePath]);
        } catch {
          // Best-effort. The original DB error matters more to the user
          // than a cleanup failure; surface that instead.
        }
        throw err;
      }
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      if (!dealershipId) throw new Error('No dealership');

      // CUST-D3: defense-in-depth tenant filter on the fetch.
      const { data: doc, error: fetchError } = await supabase
        .from('customer_documents')
        .select('storage_path, file_url')
        .eq('id', docId)
        .eq('dealership_id', dealershipId)
        .maybeSingle();
      if (fetchError) throw fetchError;
      if (!doc) throw new Error('Documentul nu a fost găsit.');

      let storagePath: string | null = doc.storage_path ?? null;
      if (!storagePath && doc.file_url) {
        const tail = doc.file_url.split('/customer-files/')[1];
        if (tail) storagePath = decodeURIComponent(tail);
      }

      if (storagePath) {
        // CUST-D8: surface storage cleanup failures instead of silently
        // proceeding to delete the DB row. Better the user retries than
        // discovers later that the bucket holds orphan files.
        const { error: removeError } = await supabase.storage
          .from('customer-files')
          .remove([storagePath]);
        if (removeError) throw removeError;
      }

      // Hard delete: storage object was removed above (GDPR), audit trail
      // lives in `activity_log`, no recycle bin UI exists. `.select()` on the
      // delete makes silent no-ops loud (e.g., wrong tenant).
      const { data: deleted, error } = await supabase
        .from('customer_documents')
        .delete()
        .eq('id', docId)
        .eq('dealership_id', dealershipId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!deleted) throw new Error('Documentul nu a fost găsit.');
    },
    onSuccess: () => {
      toast.success('Document șters.');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
    onError: (err: Error) => {
      aratEroarea(err, 'Nu s-a putut șterge documentul.');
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
