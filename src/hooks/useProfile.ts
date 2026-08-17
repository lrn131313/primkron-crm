import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

interface ProfileUpdate {
  first_name?: string;
  last_name?: string;
  phone?: string | null;
  position?: string | null;
}

export function useUpdateProfile() {
  const { profile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: ProfileUpdate) => {
      if (!profile?.id) throw new Error('Nu ești autentificat');

      const fullName = [data.first_name, data.last_name].filter(Boolean).join(' ') || null;

      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: data.first_name,
          last_name: data.last_name,
          full_name: fullName,
          phone: data.phone,
          position: data.position,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (error) throw error;
    },
    onSuccess: async () => {
      await refreshProfile();
      queryClient.invalidateQueries({ queryKey: queryKeys.teamMembers });
    },
    onError: (error) => {
      console.error('Profile update error:', error);
      aratEroarea(error, 'Nu s-a putut actualiza profilul.');
    },
  });
}

export function useUploadAvatar() {
  const { profile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.id || !profile?.dealership_id) {
        throw new Error('Nu ești autentificat');
      }

      // Validate magic bytes before upload
      const isValidFile = await validateFileMagicBytes(file);
      if (!isValidFile) {
        throw new Error(
          'Fișierul nu corespunde tipului declarat. Verifică fișierul și încearcă din nou.'
        );
      }

      const fileExt = file.name.split('.').pop();
      const timestamp = Date.now();
      const fileName = `${profile.dealership_id}/avatars/${profile.id}_${timestamp}.${fileExt}`;

      // Delete old avatar if exists
      if (profile.avatar_url) {
        try {
          // Extract path from URL: everything after 'dealership_assets/'
          const match = profile.avatar_url.match(/dealership_assets\/(.+)$/);
          if (match?.[1]) {
            await supabase.storage.from('dealership_assets').remove([match[1]]);
          }
        } catch (e) {
          // Continue even if delete fails
          console.warn('Could not delete old avatar:', e);
        }
      }

      // Upload new avatar
      const { error: uploadError } = await supabase.storage
        .from('dealership_assets')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage.from('dealership_assets').getPublicUrl(fileName);

      // Update profile with new avatar URL
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: urlData.publicUrl })
        .eq('id', profile.id);

      if (updateError) throw updateError;

      return urlData.publicUrl;
    },
    onSuccess: async () => {
      await refreshProfile();
      queryClient.invalidateQueries({ queryKey: queryKeys.teamMembers });
      toast.success('Imaginea de profil a fost schimbată.');
    },
    onError: (error) => {
      console.error('Avatar upload error:', error);
      aratEroarea(error, 'Nu s-a putut încărca avatarul.');
    },
  });
}

export function useDeleteAvatar() {
  const { profile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.id || !profile?.avatar_url) {
        throw new Error('Nu există avatar de șters');
      }

      // Extract path from URL: everything after 'dealership_assets/'
      const match = profile.avatar_url.match(/dealership_assets\/(.+)$/);
      if (match?.[1]) {
        await supabase.storage.from('dealership_assets').remove([match[1]]);
      }

      // Update profile to remove avatar URL
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', profile.id);

      if (error) throw error;
    },
    onSuccess: async () => {
      await refreshProfile();
      queryClient.invalidateQueries({ queryKey: queryKeys.teamMembers });
      toast.success('Imaginea de profil a fost eliminată.');
    },
    onError: (error) => {
      console.error('Avatar delete error:', error);
      aratEroarea(error, 'Nu s-a putut șterge avatarul.');
    },
  });
}

export function useResetPassword() {
  const [isLoading, setIsLoading] = useState(false);

  /**
   * 🟥 `jetonCaptcha` e OBLIGATORIU de pe 9 aug 2026.
   *
   * Deşi omul e DEJA autentificat aici, Supabase cere captcha şi pe
   * `resetPasswordForEmail` — păzeşte toate uşile de autentificare, nu doar
   * intrarea. Fără jeton: `400 captcha_failed`, iar butonul spunea „nu s-a
   * putut trimite" fără să zică de ce.
   */
  const resetPassword = async (jetonCaptcha: string) => {
    setIsLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) throw new Error('Email necunoscut');

      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        // 🟥 Ruta se cheamă `/resetare-parola` (rutele sunt româneşti). Adresa
        // veche, engleză, ducea la 404: omul primea mailul, dădea click şi
        // ateriza pe „Pagina nu a fost găsită" — probat pe app.primkron.ro.
        redirectTo: `${window.location.origin}/resetare-parola`,
        captchaToken: jetonCaptcha,
      });

      if (error) throw error;

      toast.success('Verifică inbox-ul pentru linkul de resetare a parolei.');
    } catch (error) {
      console.error('Reset password error:', error);
      toast.error('Nu s-a putut trimite emailul de resetare.');
    } finally {
      setIsLoading(false);
    }
  };

  return { resetPassword, isLoading };
}
