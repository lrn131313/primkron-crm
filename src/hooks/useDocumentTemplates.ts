import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { aratEroarea } from '@/lib/aratEroarea';

/**
 * D-U6 Slice 6 / Task 16 — document templates with global defaults.
 *
 * Rows with `dealership_id` NULL are the GLOBAL Primkron defaults
 * (migration 20260611120000); a dealer-specific row for the same
 * `document_type` is an override. One active row per
 * `(dealership_id, document_type)` and one active global row per type.
 *
 * Resolver order (mirrored by `useCreateContract`):
 *   1. Contract has stored body_json → use it (existing behaviour).
 *   2. Dealership has an active override for this type → use that.
 *   3. Active global default for this type → use that.
 *   4. Nothing → NULL body; the editor mounts an empty document.
 */

export interface DocumentTemplate {
  id: string;
  /** NULL = global Primkron default; non-null = dealer override. */
  dealership_id: string | null;
  document_type: ContractType;
  body_json: JSONContent | null;
  body_html: string | null;
  version: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Dealer overrides have a non-null dealership_id. */
export const isTemplateOverride = (t: DocumentTemplate): boolean => t.dealership_id !== null;

const TEMPLATES_QK = (dealershipId?: string) => ['document-templates', dealershipId] as const;

/**
 * Active templates visible to the dealership: its own overrides PLUS the
 * global defaults. Consumers split them via `isTemplateOverride` /
 * `dealership_id === null` (see DocumentTemplatesTab).
 */
export const useDocumentTemplates = () => {
  const { profile } = useAuth();
  return useQuery({
    queryKey: TEMPLATES_QK(profile?.dealership_id),
    enabled: !!profile?.dealership_id,
    queryFn: async (): Promise<DocumentTemplate[]> => {
      if (!profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('dealership_document_templates')
        .select('*')
        .eq('is_active', true)
        .or(`dealership_id.eq.${profile.dealership_id},dealership_id.is.null`)
        .order('document_type', { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as DocumentTemplate[];
    },
  });
};

export const useDocumentTemplate = (
  documentType: ContractType | null,
  /**
   * D-U6 Slice 6b — saas_admin act-as flow. When non-null and the caller
   * is saas_admin, the editor reads/writes the target dealership's
   * template instead of the caller's. Ignored when the user is not
   * saas_admin (defense-in-depth — RLS blocks cross-tenant reads anyway).
   */
  overrideDealershipId?: string | null
) => {
  const { profile, role } = useAuth();
  const effectiveDealershipId =
    overrideDealershipId && role === 'saas_admin'
      ? overrideDealershipId
      : (profile?.dealership_id ?? null);
  return useQuery({
    queryKey: ['document-template', effectiveDealershipId, documentType],
    enabled: !!effectiveDealershipId && !!documentType,
    queryFn: async (): Promise<DocumentTemplate | null> => {
      if (!effectiveDealershipId || !documentType) return null;
      // Task 16: dealer override wins, global default (dealership_id NULL)
      // is the fallback — same resolution as useCreateContract. The edit
      // page thus seeds "Personalizează" from the standard Primkron
      // template instead of an empty document.
      const { data, error } = await supabase
        .from('dealership_document_templates')
        .select('*')
        .eq('document_type', documentType)
        .eq('is_active', true)
        .or(`dealership_id.eq.${effectiveDealershipId},dealership_id.is.null`);
      if (error) throw error;
      const rows = (data ?? []) as unknown as DocumentTemplate[];
      return (
        rows.find((t) => t.dealership_id === effectiveDealershipId) ??
        rows.find((t) => t.dealership_id === null) ??
        null
      );
    },
  });
};

export interface UpsertDocumentTemplateInput {
  document_type: ContractType;
  body_json: JSONContent;
  body_html: string;
  /** Required when updating an existing template (optimistic lock). */
  expected_version?: number;
}

export const useUpsertDocumentTemplate = (
  /** D-U6 Slice 6b — saas_admin act-as override (see `useDocumentTemplate`). */
  overrideDealershipId?: string | null
) => {
  const queryClient = useQueryClient();
  const { profile, user, role } = useAuth();

  return useMutation({
    mutationFn: async (input: UpsertDocumentTemplateInput) => {
      const dealershipId =
        overrideDealershipId && role === 'saas_admin'
          ? overrideDealershipId
          : profile?.dealership_id;
      if (!dealershipId) throw new Error('Nu ești autentificat');

      // Look for an active template
      const { data: existing, error: fetchErr } = await supabase
        .from('dealership_document_templates')
        .select('id, version')
        .eq('dealership_id', dealershipId)
        .eq('document_type', input.document_type)
        .eq('is_active', true)
        .maybeSingle();
      if (fetchErr) throw fetchErr;

      if (existing) {
        // UPDATE with optimistic-lock filter on version (server trigger
        // bumps version after the WHERE matches the OLD value).
        const expected = input.expected_version ?? existing.version;
        const { data, error } = await supabase
          .from('dealership_document_templates')
          .update({
            body_json: input.body_json as unknown as Json,
            body_html: input.body_html,
            updated_by: user?.id ?? null,
          })
          .eq('id', existing.id)
          .eq('dealership_id', dealershipId)
          .eq('version', expected)
          .select('*')
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          throw new Error(
            'Șablonul a fost modificat din altă parte. Reîncarcă pagina pentru ultima versiune.'
          );
        }
        return data as unknown as DocumentTemplate;
      }

      // INSERT new
      const { data, error } = await supabase
        .from('dealership_document_templates')
        .insert({
          dealership_id: dealershipId,
          document_type: input.document_type,
          body_json: input.body_json as unknown as Json,
          body_html: input.body_html,
          created_by: user?.id ?? null,
          updated_by: user?.id ?? null,
          is_active: true,
        })
        .select('*')
        .single();
      if (error) throw error;
      return data as unknown as DocumentTemplate;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: TEMPLATES_QK(data.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ['document-template'] });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la salvarea șablonului');
    },
  });
};

export const useDeleteDocumentTemplate = (
  /**
   * Review F1 — saas_admin act-as override (same pattern as
   * `useUpsertDocumentTemplate`). Dealer overrides are created via the
   * admin act-as flow, so restore-to-default must be able to target the
   * act-as dealership's row, not the admin's own. Ignored when the
   * caller is not saas_admin.
   */
  overrideDealershipId?: string | null
) => {
  const queryClient = useQueryClient();
  const { profile, role } = useAuth();
  const effectiveDealershipId =
    overrideDealershipId && role === 'saas_admin'
      ? overrideDealershipId
      : (profile?.dealership_id ?? undefined);

  return useMutation({
    mutationFn: async (templateId: string) => {
      if (!effectiveDealershipId) throw new Error('Nu ești autentificat');
      const { data, error } = await supabase
        .from('dealership_document_templates')
        .delete()
        .eq('id', templateId)
        .eq('dealership_id', effectiveDealershipId)
        .select('id');
      if (error) throw error;
      // Review F1 hardening: a 0-row delete (row gone, wrong tenant, or
      // RLS block) must surface as an error, not a false success toast.
      if (!data || data.length === 0) {
        throw new Error('Șablonul nu a putut fi șters (nu există sau nu ai acces).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEMPLATES_QK(effectiveDealershipId) });
      queryClient.invalidateQueries({ queryKey: ['document-template'] });
      toast.success('Șablonul personalizat a fost șters — se folosește standardul Primkron');
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la resetarea șablonului');
    },
  });
};
