import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import type { BankAccount } from '@/lib/bankAccounts';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';

export interface DealershipInfo {
  id: string;
  company_name: string;
  cui: string;
  reg_commerce: string | null;
  /** Capitalul social în lei. `null` = nedeclarat; se arată ca lipsă, nu ca 0. */
  capital_social: number | null;
  address: string | null;
  city: string | null;
  county: string | null;
  country: string | null;
  phone: string | null;
  email: string;
  postal_code: string | null;
  /**
   * Conturile bancare, în ordinea de tipărire; [0] e principalul. Tipul e
   * OPTIMIST — baza întoarce `Json` — de aceea citirea se face NUMAI prin
   * `parseBankAccounts`, care tolerează orice formă.
   */
  bank_accounts: BankAccount[] | null;
  // Task 16bis — legal representative + website; feed the contract chips
  // `dealership.representative_*` / `dealership.website`.
  representative_name: string | null;
  representative_title: string | null;
  representative_id_series: string | null;
  representative_id_number: string | null;
  website: string | null;
}

export interface DealershipSettings {
  id: string;
  dealership_id: string;
  logo_url: string | null;
  signature_url: string | null;
  // Dealer signature configuration (#5 Phase 1) — 3 modes + default selector.
  // `signature_url` = uploaded image; the 3 below = typed + drawn variants.
  signature_typed_text: string | null;
  signature_typed_font: string | null;
  signature_drawn_url: string | null;
  signature_default_mode: string | null;
  contract_template: unknown | null;
  custom_clauses: string[] | null;
  email_signature: string | null;
  email_footer: string | null;
}

export interface FullDealershipData {
  dealership: DealershipInfo | null;
  settings: DealershipSettings | null;
}

export const useDealershipInfo = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.dealership(profile?.dealership_id),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return null;

      const { data, error } = await supabase
        .from('dealerships')
        .select(
          'id, company_name, cui, reg_commerce, capital_social, address, city, county, country, phone, email, postal_code, bank_accounts, representative_name, representative_title, representative_id_series, representative_id_number, website'
        )
        .eq('id', profile.dealership_id)
        .single();

      if (error) throw error;
      return data as DealershipInfo;
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useDealershipSettings = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.dealershipSettings(profile?.dealership_id),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return null;

      const { data, error } = await supabase
        .from('dealership_settings')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      return data as unknown as DealershipSettings | null;
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useFullDealershipData = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.fullDealershipData(profile?.dealership_id),
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<FullDealershipData> => {
      if (!profile?.dealership_id) {
        return { dealership: null, settings: null };
      }

      const [dealershipResult, settingsResult] = await Promise.all([
        supabase
          .from('dealerships')
          .select(
            'id, company_name, cui, reg_commerce, capital_social, address, city, county, country, phone, email, postal_code, bank_accounts, representative_name, representative_title, representative_id_series, representative_id_number, website'
          )
          .eq('id', profile.dealership_id)
          .single(),
        supabase
          .from('dealership_settings')
          .select('*')
          .eq('dealership_id', profile.dealership_id)
          .single(),
      ]);

      if (dealershipResult.error) throw dealershipResult.error;

      return {
        dealership: dealershipResult.data as DealershipInfo,
        settings: settingsResult.error
          ? null
          : (settingsResult.data as unknown as DealershipSettings),
      };
    },
    enabled: !!profile?.dealership_id,
  });
};

// Mutation pentru update date dealership
export const useUpdateDealership = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: Partial<DealershipInfo> & { id: string }) => {
      const { id, ...updateData } = data;
      const { error } = await supabase.from('dealerships').update(updateData).eq('id', id);
      if (error) throw error;
    },
    // Invalidarea cerea `['dealership', undefined]`, dar interogările sunt
    // înregistrate ca `['dealership', '<uuid>']`, iar potrivirea din React Query
    // e pe prefix element-cu-element: `undefined` nu e `'<uuid>'`, deci NU se
    // potrivea nimic. Efectul, văzut în browser: salvezi în „Editează", ești dus
    // înapoi la vizualizare și vezi tot datele vechi până la un refresh.
    // `variables.id` E dealership_id-ul cu care sunt cheiate ambele interogări.
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dealership(variables.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.fullDealershipData(variables.id) });
      toast.success('Datele firmei au fost actualizate');
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la actualizarea datelor');
    },
  });
};

// Mutation pentru update/create settings (logo, semnătură)
//
// SET-M1: dealership_id is NOT accepted from the caller — it is read from
// the authenticated user's profile. Even if the client tampers, the WITH
// CHECK on dealership_settings + the BEFORE UPDATE trigger reject the row
// (see migration 20260430110000).
export const useUpdateDealershipSettings = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (updateData: {
      logo_url?: string | null;
      signature_url?: string | null;
      signature_typed_text?: string | null;
      signature_typed_font?: string | null;
      signature_drawn_url?: string | null;
      signature_default_mode?: string | null;
    }) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const dealershipId = profile.dealership_id;

      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', dealershipId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('dealership_settings')
          .update(updateData)
          .eq('dealership_id', dealershipId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('dealership_settings')
          .insert([{ dealership_id: dealershipId, ...updateData }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      // Invalidate the EXACT keyed query, not the no-arg prefix: queryKeys
      // helpers build `[key, dealershipId]`, so the no-arg form is
      // `[key, undefined]` — and TanStack's partial match treats that trailing
      // `undefined` as a value that must equal the live id, so it matches
      // NOTHING. Passing the id (guaranteed set — the mutationFn throws
      // otherwise) makes the editor, the signature picker AND the Settings
      // preview refetch the new signature without a hard refresh.
      queryClient.invalidateQueries({
        queryKey: queryKeys.dealershipSettings(profile?.dealership_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.fullDealershipData(profile?.dealership_id),
      });
      // Signature uploads overwrite a CONSTANT storage path (upsert:true), so
      // signature_url/signature_drawn_url stay byte-identical when replacing —
      // the settings refetch alone can't refresh the <img>. Invalidate every
      // signed-URL query (length-1 PREFIX — see the trap above) so a FRESH
      // token (new query string) forces the browser to refetch the new image.
      queryClient.invalidateQueries({ queryKey: ['signature-url'] });
      toast.success('Setările au fost actualizate');
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la actualizarea setărilor');
    },
  });
};

// Upload imagine în storage
export const useUploadBrandingImage = () => {
  return useMutation({
    mutationFn: async ({
      file,
      type,
      dealershipId,
    }: {
      file: File;
      // 'signature' = imagine încărcată; 'signature_drawn' = semnătură desenată
      // pe canvas. Ambele merg în bucket-ul privat `dealership_signatures`, dar
      // cu nume de fișier distincte ca să nu se suprascrie reciproc.
      type: 'logo' | 'signature' | 'signature_drawn';
      dealershipId: string;
    }) => {
      // Validate magic bytes before upload
      const isValidFile = await validateFileMagicBytes(file);
      if (!isValidFile) {
        throw new Error(
          'Fișierul nu corespunde tipului declarat. Verifică fișierul și încearcă din nou.'
        );
      }

      const isSignature = type === 'signature' || type === 'signature_drawn';

      const fileExt = file.name.split('.').pop();
      const fileName = `${dealershipId}/${type}.${fileExt}`;

      // Bucket diferit pentru semnături (privat) vs logo (public)
      const bucketName = isSignature ? 'dealership_signatures' : 'dealership_assets';

      const { error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Pentru semnături - salvăm doar path-ul, URL-ul va fi generat la afișare
      if (isSignature) {
        return fileName; // Returnăm doar path-ul, nu URL complet
      }

      // Pentru logo - public URL
      const { data } = supabase.storage.from(bucketName).getPublicUrl(fileName);

      return data.publicUrl;
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la încărcarea imaginii');
    },
  });
};

// Delete imagine din storage
export const useDeleteBrandingImage = () => {
  return useMutation({
    mutationFn: async ({
      imageUrl,
      dealershipId,
      type,
    }: {
      imageUrl: string;
      dealershipId: string;
      type: 'logo' | 'signature' | 'signature_drawn';
    }) => {
      const isSignature = type === 'signature' || type === 'signature_drawn';
      // Bucket diferit pentru semnături vs logo
      const bucketName = isSignature ? 'dealership_signatures' : 'dealership_assets';

      let filePath: string;

      if (isSignature) {
        // Pentru semnături, imageUrl este path-ul direct (ex: dealershipId/signature.png)
        filePath = imageUrl;
      } else {
        // Pentru logo, extragem path-ul din URL complet
        const urlParts = imageUrl.split('/dealership_assets/');
        if (urlParts.length < 2) {
          throw new Error('Invalid image URL format');
        }
        filePath = urlParts[1];
      }

      const { error } = await supabase.storage.from(bucketName).remove([filePath]);

      if (error) throw error;
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la ștergerea imaginii');
    },
  });
};

// Hook pentru a obține signed URL proaspăt pentru semnătură
export const useSignatureUrl = (signaturePath: string | null) => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.signatureUrl(signaturePath ?? undefined, profile?.dealership_id),
    queryFn: async () => {
      if (!signaturePath || !profile?.dealership_id) return null;

      const { data, error } = await supabase.storage
        .from('dealership_signatures')
        .createSignedUrl(signaturePath, 3600);

      if (error) return null;
      return data?.signedUrl || null;
    },
    enabled: !!signaturePath && !!profile?.dealership_id,
    staleTime: 1000 * 60 * 50, // Refresh la 50 min
    gcTime: 1000 * 60 * 55,
  });
};

// Helper to format full address
export const formatDealershipAddress = (dealership: DealershipInfo | null): string => {
  if (!dealership) return '';

  const parts = [dealership.address, dealership.city, dealership.county, dealership.country].filter(
    Boolean
  );

  return parts.join(', ');
};
