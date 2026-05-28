import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';

/**
 * D-U6 Slice 6b — Template intray.
 *
 * Dealers upload their existing PDF/DOCX contracts so the SaaS owner
 * (role `saas_admin`) can transcribe them into Tiptap on the
 * dealership's behalf and publish as the dealership's default template.
 *
 * Workflow on the row:
 *   `pending`  → freshly uploaded, dealer can still cancel via DELETE
 *   `in_review`→ saas_admin called `claim_template_upload`, dealer can no
 *                longer delete
 *   `processed`→ saas_admin called `mark_template_upload_processed`,
 *                `resulting_template_id` points at the published template
 *   `rejected` → saas_admin called `reject_template_upload`, `notes`
 *                surfaces the reason to the dealer
 *
 * The `useAdminTemplateUploads` query lives on the saas_admin side and
 * lists every dealership's uploads. Both queries point at the same RLS
 * policies — saas_admin sees everyone, dealers see their own.
 */

export type TemplateUploadStatus = 'pending' | 'in_review' | 'processed' | 'rejected';

export interface TemplateUpload {
  id: string;
  dealership_id: string;
  document_type: ContractType;
  /**
   * File fields are NULL for modification requests submitted without an
   * attachment. See migration `20260510120000_uploads_modification_request.sql`
   * — DB CHECK constraint guarantees either a complete file OR a
   * modification request with non-empty notes.
   */
  original_filename: string | null;
  storage_path: string | null;
  mime_type: string | null;
  file_size: number | null;
  status: TemplateUploadStatus;
  notes: string | null;
  uploaded_by: string | null;
  uploaded_at: string;
  processed_by: string | null;
  processed_at: string | null;
  resulting_template_id: string | null;
  created_at: string;
  updated_at: string;
  // T1.1 — modification-request flow.
  is_modification_request: boolean;
  target_template_id: string | null;
  modification_notes: string | null;
  // T2.1 — null when admin hasn't pressed "Notifică dealerul" yet.
  notified_at: string | null;
}

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]);
const MAX_FILE_BYTES = 20 * 1024 * 1024;

const DEALER_QK = (dealershipId?: string) => ['template-uploads', 'dealer', dealershipId] as const;
const ADMIN_QK = ['template-uploads', 'admin'] as const;

// ── Dealer-facing queries ─────────────────────────────────────────────────

export const useTemplateUploads = () => {
  const { profile } = useAuth();
  return useQuery({
    queryKey: DEALER_QK(profile?.dealership_id),
    enabled: !!profile?.dealership_id,
    queryFn: async (): Promise<TemplateUpload[]> => {
      if (!profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('dealership_template_uploads')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('uploaded_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as TemplateUpload[];
    },
  });
};

interface UploadInput {
  /** Optional for modification requests; required for new uploads. */
  file: File | null;
  document_type: ContractType;
  is_modification_request?: boolean;
  target_template_id?: string | null;
  modification_notes?: string | null;
}

export const useUploadTemplate = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: UploadInput): Promise<TemplateUpload> => {
      if (!profile?.dealership_id || !user?.id) {
        throw new Error('Nu ești autentificat');
      }

      const isModRequest = input.is_modification_request === true;

      // Modification requests must carry non-empty notes; new uploads
      // must carry a file. DB CHECK constraint enforces this server-side
      // too — these are the friendly error messages.
      if (isModRequest) {
        if (!input.modification_notes || input.modification_notes.trim().length === 0) {
          throw new Error('Descrie modificarea cerută în câmpul de note.');
        }
      } else if (!input.file) {
        throw new Error('Selectează un fișier pentru încărcare.');
      }

      // File validation runs only when a file is actually attached.
      if (input.file) {
        if (!ALLOWED_MIME.has(input.file.type)) {
          throw new Error('Format invalid. Acceptăm doar PDF sau DOCX.');
        }
        if (input.file.size > MAX_FILE_BYTES) {
          throw new Error('Fișierul depășește 20 MB.');
        }
      }

      // 1. Reserve a row id so storage path is deterministic + dedupe-safe.
      const reservedId = crypto.randomUUID();
      let storagePath: string | null = null;

      // 2. Upload file (only when a file is attached)
      if (input.file) {
        const ext = input.file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
        storagePath = `${profile.dealership_id}/${reservedId}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('template-uploads')
          .upload(storagePath, input.file, {
            contentType: input.file.type,
            upsert: false,
          });
        if (uploadErr) throw uploadErr;
      }

      // 3. Insert row referencing the file (or notes-only modification request)
      const { data, error: insertErr } = await supabase
        .from('dealership_template_uploads')
        .insert({
          id: reservedId,
          dealership_id: profile.dealership_id,
          document_type: input.document_type,
          original_filename: input.file?.name ?? null,
          storage_path: storagePath,
          mime_type: input.file?.type ?? null,
          file_size: input.file?.size ?? null,
          status: 'pending',
          uploaded_by: user.id,
          is_modification_request: isModRequest,
          target_template_id: input.target_template_id ?? null,
          modification_notes: input.modification_notes?.trim() ?? null,
        })
        .select('*')
        .single();
      if (insertErr) {
        // Best-effort cleanup of the orphan storage object (when one was
        // uploaded) — RLS allows self-delete inside the dealership prefix.
        if (storagePath) {
          await supabase.storage.from('template-uploads').remove([storagePath]);
        }
        throw insertErr;
      }
      return data as unknown as TemplateUpload;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: DEALER_QK(profile?.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success(
        vars.is_modification_request
          ? 'Solicitare trimisă. Echipa noastră o procesează în maxim 48h.'
          : 'Document încărcat. Echipa noastră îl prelucrează în maxim 48h.'
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la încărcarea documentului');
    },
  });
};

export const useDeleteTemplateUpload = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (upload: TemplateUpload) => {
      // RLS: dealer self-delete only at status='pending'; saas_admin can
      // delete at any status (see migration 20260505210000 lines 86-96).
      const { error } = await supabase
        .from('dealership_template_uploads')
        .delete()
        .eq('id', upload.id);
      if (error) throw error;

      // Storage cleanup — only when a file was attached. Modification
      // requests submitted without a file have storage_path = NULL.
      if (upload.storage_path) {
        await supabase.storage.from('template-uploads').remove([upload.storage_path]);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DEALER_QK(profile?.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Încărcare anulată');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la anulare');
    },
  });
};

// ── Signed URL helper ─────────────────────────────────────────────────────

export const getTemplateUploadSignedUrl = async (storagePath: string): Promise<string> => {
  const { data, error } = await supabase.storage
    .from('template-uploads')
    .createSignedUrl(storagePath, 3600);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error('Nu s-a putut genera link-ul de descărcare');
  return data.signedUrl;
};

// ── Admin-facing queries ──────────────────────────────────────────────────

export interface AdminTemplateUpload extends TemplateUpload {
  dealership_name: string | null;
  dealership_email: string | null;
  dealership_email_status: 'valid' | 'bounced' | 'complained' | null;
  uploaded_by_name: string | null;
}

export const useAdminTemplateUploads = (
  statusFilter?: TemplateUploadStatus | 'all',
  dealershipId?: string | null
) => {
  return useQuery({
    queryKey: [...ADMIN_QK, statusFilter ?? 'all', dealershipId ?? 'any'],
    queryFn: async (): Promise<AdminTemplateUpload[]> => {
      let query = supabase
        .from('dealership_template_uploads')
        .select(
          `
          *,
          dealership:dealerships(company_name, email, email_status),
          uploaded_profile:profiles!dealership_template_uploads_uploaded_by_fkey(full_name)
        `
        )
        .order('uploaded_at', { ascending: false });

      if (statusFilter && statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }
      if (dealershipId) {
        query = query.eq('dealership_id', dealershipId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map((row) => {
        const r = row as unknown as TemplateUpload & {
          dealership: {
            company_name: string | null;
            email: string | null;
            email_status: 'valid' | 'bounced' | 'complained' | null;
          } | null;
          uploaded_profile: { full_name: string | null } | null;
        };
        return {
          ...r,
          dealership_name: r.dealership?.company_name ?? null,
          dealership_email: r.dealership?.email ?? null,
          dealership_email_status: r.dealership?.email_status ?? null,
          uploaded_by_name: r.uploaded_profile?.full_name ?? null,
        };
      });
    },
  });
};

// ── Admin status transitions ──────────────────────────────────────────────

export const useClaimTemplateUpload = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('claim_template_upload', { p_id: id });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};

interface MarkProcessedInput {
  id: string;
  templateId?: string | null;
  notes?: string | null;
}

export const useMarkTemplateUploadProcessed = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: MarkProcessedInput) => {
      const { data, error } = await supabase.rpc('mark_template_upload_processed', {
        p_id: input.id,
        p_template_id: input.templateId ?? null,
        p_notes: input.notes ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Marcată ca prelucrată');
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};

// T2.1 — admin clicks "Notifică dealerul" → invokes notify-template-ready
// edge function → it sends email + stamps `notified_at`. The mutation
// invalidates the admin query so the button flips to "Trimis pe X".
export const useNotifyTemplateReady = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (uploadId: string) => {
      const { data, error } = await supabase.functions.invoke('notify-template-ready', {
        body: { upload_id: uploadId },
      });
      if (error) {
        // Edge function returns structured error in `data` even on non-2xx;
        // surface that message when present (better than the generic "Edge
        // Function returned a non-2xx status code").
        const msg = (data as { error?: string } | null)?.error ?? error.message;
        throw new Error(msg || 'Eroare la trimiterea email-ului');
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Email trimis dealerului');
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};

interface RejectInput {
  id: string;
  notes: string;
}

export const useRejectTemplateUpload = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RejectInput) => {
      const { data, error } = await supabase.rpc('reject_template_upload', {
        p_id: input.id,
        p_notes: input.notes,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Marcată ca respinsă');
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};
