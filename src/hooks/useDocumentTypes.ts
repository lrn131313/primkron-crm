import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Car,
  FileCheck,
  FileCheck2,
  FileQuestion,
  FileSpreadsheet,
  FileText,
  FileX,
  Landmark,
  type LucideIcon,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';

/**
 * T1.3 — Document types registry hook.
 *
 * Single source of truth for "which document types are usable in this
 * dealership". Returns globals (dealership_id IS NULL) merged with
 * per-dealer customs (RLS scopes the SELECT — dealer sees own + globals,
 * saas_admin sees all).
 *
 * Coexists with the static `CONTRACT_TYPES` map at
 * `src/hooks/useContracts.ts:102-175`. The static map keeps narrow
 * `ContractType` union for compile-time safety on hot paths (mutations,
 * forms). The registry hook is the dynamic overlay for surfaces that
 * list "all available types" (intray dropdown, type selector,
 * templates list, admin types tab).
 *
 * `getDocumentTypeIcon(name)` resolves the registry's text icon name to
 * a Lucide component. Falls back to FileText for unknown names.
 */

export interface DocumentType {
  id: string;
  slug: string;
  label: string;
  description: string | null;
  category: 'vanzare' | 'fiscal' | 'test_drive' | 'altele' | null;
  icon: string | null;
  requires_customer: boolean;
  requires_car: boolean;
  dealership_id: string | null;
  is_active: boolean;
  display_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const QK_ALL = ['document-types'] as const;
const QK_BY_DEALER = (dealershipId?: string | null) =>
  ['document-types', 'by-dealer', dealershipId ?? 'global'] as const;

// Legacy icon names (Building2, FileCheck, FileX, FileQuestion) stay in
// the map so registry rows created before the 2026-06 type reseed keep
// rendering their stored icon instead of falling back to FileText.
const ICON_MAP: Record<string, LucideIcon> = {
  FileText,
  Car,
  Building2,
  Tag,
  FileSpreadsheet,
  FileCheck,
  FileX,
  FileQuestion,
  FileCheck2,
  ShieldCheck,
  Landmark,
};

export const getDocumentTypeIcon = (iconName: string | null | undefined): LucideIcon => {
  if (!iconName) return FileText;
  return ICON_MAP[iconName] ?? FileText;
};

// ── Queries ───────────────────────────────────────────────────────────────

export const useDocumentTypes = () => {
  const { profile } = useAuth();
  return useQuery({
    queryKey: QK_BY_DEALER(profile?.dealership_id ?? null),
    queryFn: async (): Promise<DocumentType[]> => {
      const { data, error } = await supabase
        .from('document_types')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });
      if (error) throw error;
      return (data ?? []) as DocumentType[];
    },
    // Registry rarely changes — cache long.
    staleTime: 5 * 60 * 1000,
  });
};

export const useAllDocumentTypes = () => {
  // saas_admin variant — sees globals + all dealer customs + inactive ones
  return useQuery({
    queryKey: [...QK_ALL, 'admin'] as const,
    queryFn: async (): Promise<DocumentType[]> => {
      const { data, error } = await supabase
        .from('document_types')
        .select('*')
        .order('display_order', { ascending: true });
      if (error) throw error;
      return (data ?? []) as DocumentType[];
    },
  });
};

// ── Mutations (admin) ─────────────────────────────────────────────────────

export interface CreateDocumentTypeInput {
  slug: string;
  label: string;
  description?: string | null;
  category?: DocumentType['category'];
  icon?: string | null;
  requires_customer?: boolean;
  requires_car?: boolean;
  dealership_id?: string | null;
  display_order?: number;
}

export const useCreateDocumentType = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: CreateDocumentTypeInput): Promise<DocumentType> => {
      const { data, error } = await supabase
        .from('document_types')
        .insert({
          slug: input.slug,
          label: input.label,
          description: input.description ?? null,
          category: input.category ?? 'altele',
          icon: input.icon ?? 'FileText',
          requires_customer: input.requires_customer ?? true,
          requires_car: input.requires_car ?? true,
          dealership_id: input.dealership_id ?? null,
          display_order: input.display_order ?? 1000,
          created_by: user?.id ?? null,
        })
        .select('*')
        .single();
      if (error) throw error;
      return data as DocumentType;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_ALL });
      toast.success('Tip de document creat');
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la creare');
    },
  });
};

export interface UpdateDocumentTypeInput {
  id: string;
  label?: string;
  description?: string | null;
  category?: DocumentType['category'];
  icon?: string | null;
  requires_customer?: boolean;
  requires_car?: boolean;
  is_active?: boolean;
  display_order?: number;
}

export const useUpdateDocumentType = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateDocumentTypeInput): Promise<DocumentType> => {
      const { id, ...rest } = input;
      const { data, error } = await supabase
        .from('document_types')
        .update(rest)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      return data as DocumentType;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_ALL });
      toast.success('Tip de document actualizat');
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la actualizare');
    },
  });
};

export const useDeleteDocumentType = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('document_types').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_ALL });
      toast.success('Tip de document șters');
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la ștergere');
    },
  });
};

// ── Helpers ───────────────────────────────────────────────────────────────

/**
 * Resolves a slug to its DocumentType definition. Use this when consuming
 * data that may carry a slug we don't know about at compile time (e.g.,
 * a per-dealer custom type). Returns `null` when the slug isn't in the
 * registry — caller decides on fallback (label = slug, generic icon).
 */
export const findDocumentType = (
  types: DocumentType[],
  slug: string | null | undefined
): DocumentType | null => {
  if (!slug) return null;
  return types.find((t) => t.slug === slug) ?? null;
};

/**
 * Auto-derive a slug from a free-text label. Lowercases, strips diacritics,
 * replaces non [a-z0-9] with `_`, collapses doubles, trims.
 *   "Anexă comodat speciale" → "anexa_comodat_speciale"
 *   "Contract leasing 2026" → "contract_leasing_2026"
 */
export const slugifyDocumentTypeLabel = (label: string): string => {
  return label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip combining marks (diacritics)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
};
