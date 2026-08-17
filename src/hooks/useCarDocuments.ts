import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';

export interface CarDocument {
  id: string;
  car_id: string;
  dealership_id: string;
  file_name: string;
  /**
   * Storage key inside the (private) `customer-files` bucket — source of truth
   * for signed-URL generation and delete cleanup. Format:
   * `${dealership_id}/cars/${car_id}/<uuid><sanitized-ext>`. Always non-null
   * for rows created after migration `20260511140000`; older rows backfilled
   * from `file_url` by the same migration.
   */
  storage_path: string | null;
  /**
   * Legacy public-URL field (pre-`20260511140000`). Nullable. Bucket
   * privatization in `20260430100000` made these URLs return HTTP 400;
   * signed URLs derived from `storage_path` replace them.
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
  deleted_at: string | null;
}

// Storage path uses a UUID prefix; original file.name is preserved only in
// the DB `file_name` column. Extension is normalized to safe lowercase chars
// so path-decoding round-trips cleanly and signed-URL generation never trips
// on user-supplied special characters (CARS-D-HIGH-5 / CUST-D6 parity).
function sanitizedExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return '';
  const raw = fileName.slice(dot + 1).toLowerCase();
  const safe = raw.replace(/[^a-z0-9]/g, '').slice(0, 12);
  return safe ? `.${safe}` : '';
}

export function useCarDocuments(carId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: queryKeys.carDocuments(carId),
    queryFn: async ({ signal }) => {
      // CARS-D-CRIT-2: defense-in-depth — RLS already gates this query, but
      // adding the explicit tenant filter protects future refactors against a
      // dropped policy and makes the query intent loud at the call site.
      const { data, error } = await supabase
        .from('car_documents')
        .select('*')
        .eq('car_id', carId)
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CarDocument[];
    },
    enabled: !!carId && !!dealershipId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (input: { file: File; crmDocumentType?: string | null }) => {
      const { file, crmDocumentType } = input;
      if (!dealershipId) throw new Error('No dealership');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');

      // CARS-D-HIGH-5: storage key is a UUID + sanitized extension — no
      // user-controlled segment in the path. Original file.name is preserved
      // in the DB `file_name` column for display.
      // Path format must satisfy storage RLS on customer-files: first
      // folder segment is the caller's dealership_id (migration 20260430100000).
      const storagePath = `${dealershipId}/cars/${carId}/${crypto.randomUUID()}${sanitizedExtension(file.name)}`;
      const { error: uploadError } = await supabase.storage
        .from('customer-files')
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      // CARS-D-CRIT-1: bucket is private; no getPublicUrl. Files are displayed
      // via short-lived signed URLs created on demand by
      // `useCarDocumentSignedUrl`. We persist `storage_path` only.
      //
      // CARS-D-HIGH-4: storage upload happens before the DB insert. If the
      // insert fails (RLS, network, constraint), the file would otherwise sit
      // orphaned in the bucket forever. Surface the original error but
      // best-effort-clean the orphan first.
      try {
        const { data, error } = await supabase
          .from('car_documents')
          .insert({
            car_id: carId,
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
          // Best-effort cleanup; surface the original DB error.
        }
        throw err;
      }
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey: queryKeys.carDocuments(carId) });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      if (!dealershipId) throw new Error('No dealership');

      // CARS-D-CRIT-2: defense-in-depth tenant filter on the fetch.
      const { data: doc, error: fetchError } = await supabase
        .from('car_documents')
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
        // CARS-D-HIGH-3: surface storage cleanup failures instead of silently
        // proceeding to delete the DB row. Better the user retries than
        // discovers later that the bucket holds orphan files.
        const { error: removeError } = await supabase.storage
          .from('customer-files')
          .remove([storagePath]);
        if (removeError) throw removeError;
      }

      // Hard delete: storage object was removed above, audit trail lives
      // in activity_log via DB triggers. `.select()` on the delete makes
      // silent no-ops loud (e.g., wrong tenant).
      const { data: deleted, error } = await supabase
        .from('car_documents')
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
      queryClient.invalidateQueries({ queryKey: queryKeys.carDocuments(carId) });
    },
    onError: (err: Error) => {
      aratEroarea(err, 'Nu s-a putut șterge documentul.');
    },
  });

  return { documents, isLoading, isError, uploadDocument, deleteDocument };
}

// ── Signed URL hook ────────────────────────────────────────────────────────
// Short-lived signed URL keyed by storage path, cached just under TTL so
// remounts (scroll, tab switch) reuse it. Mirrors useCustomerDocumentSignedUrl.
const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

/**
 * Resolve a car_documents row to a fresh signed URL. Pass the row — falls
 * back to extracting the path from a legacy `file_url` if `storage_path`
 * is null on a pre-migration row.
 */
export function useCarDocumentSignedUrl(doc: CarDocument | null) {
  const storagePath =
    doc?.storage_path ??
    (doc?.file_url
      ? (() => {
          const tail = doc.file_url!.split('/customer-files/')[1];
          return tail ? decodeURIComponent(tail) : null;
        })()
      : null);

  return useQuery({
    queryKey: ['car-document-signed-url', storagePath],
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
