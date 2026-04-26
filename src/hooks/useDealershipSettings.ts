import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';

export interface DealershipInfo {
  id: string;
  company_name: string;
  cui: string;
  reg_commerce: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  country: string | null;
  phone: string | null;
  email: string;
  postal_code: string | null;
  iban: string | null;
  bank_name: string | null;
  bank_branch: string | null;
}

export interface DealershipSettings {
  id: string;
  dealership_id: string;
  logo_url: string | null;
  signature_url: string | null;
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
    queryKey: ['dealership', profile?.dealership_id],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return null;

      const { data, error } = await supabase
        .from('dealerships')
        .select(
          'id, company_name, cui, reg_commerce, address, city, county, country, phone, email, postal_code, iban, bank_name, bank_branch'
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
    queryKey: ['dealership-settings', profile?.dealership_id],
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
    queryKey: ['full-dealership-data', profile?.dealership_id],
    queryFn: async (): Promise<FullDealershipData> => {
      if (!profile?.dealership_id) {
        return { dealership: null, settings: null };
      }

      const [dealershipResult, settingsResult] = await Promise.all([
        supabase
          .from('dealerships')
          .select(
            'id, company_name, cui, reg_commerce, address, city, county, country, phone, email, postal_code, iban, bank_name, bank_branch'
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dealership() });
      queryClient.invalidateQueries({ queryKey: queryKeys.fullDealershipData() });
      toast.success('Datele firmei au fost actualizate');
    },
    onError: (error) => {
      console.error('Error updating dealership:', error);
      toast.error('Eroare la actualizarea datelor');
    },
  });
};

// Mutation pentru update/create settings (logo, semnătură)
export const useUpdateDealershipSettings = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: {
      dealership_id: string;
      logo_url?: string | null;
      signature_url?: string | null;
    }) => {
      const { dealership_id, ...updateData } = data;

      // Check if settings exist
      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', dealership_id)
        .single();

      if (existing) {
        // Update existing settings
        const { error } = await supabase
          .from('dealership_settings')
          .update(updateData)
          .eq('dealership_id', dealership_id);
        if (error) throw error;
      } else {
        // Insert new settings
        const { error } = await supabase
          .from('dealership_settings')
          .insert([{ dealership_id, ...updateData }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dealershipSettings() });
      queryClient.invalidateQueries({ queryKey: queryKeys.fullDealershipData() });
      toast.success('Setările au fost actualizate');
    },
    onError: (error) => {
      console.error('Error updating settings:', error);
      toast.error('Eroare la actualizarea setărilor');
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
      type: 'logo' | 'signature';
      dealershipId: string;
    }) => {
      // Validate magic bytes before upload
      const isValidFile = await validateFileMagicBytes(file);
      if (!isValidFile) {
        throw new Error(
          'Fișierul nu corespunde tipului declarat. Verifică fișierul și încearcă din nou.'
        );
      }

      const fileExt = file.name.split('.').pop();
      const fileName = `${dealershipId}/${type}.${fileExt}`;

      // Bucket diferit pentru semnături (privat) vs logo (public)
      const bucketName = type === 'signature' ? 'dealership_signatures' : 'dealership_assets';

      const { error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Pentru semnături - salvăm doar path-ul, URL-ul va fi generat la afișare
      if (type === 'signature') {
        return fileName; // Returnăm doar path-ul, nu URL complet
      }

      // Pentru logo - public URL
      const { data } = supabase.storage.from(bucketName).getPublicUrl(fileName);

      return data.publicUrl;
    },
    onError: (error) => {
      console.error('Error uploading image:', error);
      toast.error('Eroare la încărcarea imaginii');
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
      type: 'logo' | 'signature';
    }) => {
      // Bucket diferit pentru semnături vs logo
      const bucketName = type === 'signature' ? 'dealership_signatures' : 'dealership_assets';

      let filePath: string;

      if (type === 'signature') {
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
      console.error('Error deleting image:', error);
      toast.error('Eroare la ștergerea imaginii');
    },
  });
};

// Hook pentru a obține signed URL proaspăt pentru semnătură
export const useSignatureUrl = (signaturePath: string | null) => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['signature-url', signaturePath, profile?.dealership_id],
    queryFn: async () => {
      if (!signaturePath || !profile?.dealership_id) return null;

      const { data, error } = await supabase.storage
        .from('dealership_signatures')
        .createSignedUrl(signaturePath, 3600); // 1 oră

      if (error) {
        console.error('Error creating signed URL:', error);
        return null;
      }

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
