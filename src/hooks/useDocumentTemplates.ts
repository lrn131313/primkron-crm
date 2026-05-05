import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

/**
 * D-U6 Slice 6 — Per-dealership document templates.
 *
 * One active template row per `(dealership_id, document_type)`. The
 * editor mounts on the same Tiptap schema as contracts so chip
 * variables, frozenText, etc. work transparently.
 *
 * Resolver order (used by `useCreateContract` in Slice 6 follow-up):
 *   1. Contract has stored body_json → use it (existing behaviour).
 *   2. Dealership has an active template for this type → use that.
 *   3. Fall back to the built-in `PLACEHOLDER_TEMPLATE`.
 */

export interface DocumentTemplate {
  id: string;
  dealership_id: string;
  document_type: ContractType;
  body_json: JSONContent | null;
  body_html: string | null;
  version: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const TEMPLATES_QK = (dealershipId?: string) => ['document-templates', dealershipId] as const;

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
        .eq('dealership_id', profile.dealership_id)
        .eq('is_active', true)
        .order('document_type', { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as DocumentTemplate[];
    },
  });
};

export const useDocumentTemplate = (documentType: ContractType | null) => {
  const { profile } = useAuth();
  return useQuery({
    queryKey: ['document-template', profile?.dealership_id, documentType],
    enabled: !!profile?.dealership_id && !!documentType,
    queryFn: async (): Promise<DocumentTemplate | null> => {
      if (!profile?.dealership_id || !documentType) return null;
      const { data, error } = await supabase
        .from('dealership_document_templates')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .eq('document_type', documentType)
        .eq('is_active', true)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as DocumentTemplate | null) ?? null;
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

export const useUpsertDocumentTemplate = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: UpsertDocumentTemplateInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const dealershipId = profile.dealership_id;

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEMPLATES_QK(profile?.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ['document-template'] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la salvarea șablonului');
    },
  });
};

export const useDeleteDocumentTemplate = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (templateId: string) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const { error } = await supabase
        .from('dealership_document_templates')
        .delete()
        .eq('id', templateId)
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEMPLATES_QK(profile?.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ['document-template'] });
      toast.success('Șablon resetat la cel implicit');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la resetarea șablonului');
    },
  });
};
