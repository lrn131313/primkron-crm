import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useMfa() {
  const [isLoading, setIsLoading] = useState(false);

  const listFactors = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    return { data, error };
  }, []);

  const getAal = useCallback(async () => {
    const { data, error } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return { data, error };
  }, []);

  const enroll = useCallback(async (friendlyName?: string) => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName,
      });
      return { data, error };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const challengeAndVerify = useCallback(
    async (factorId: string, code: string) => {
      setIsLoading(true);
      try {
        const { data: challenge, error: challengeError } =
          await supabase.auth.mfa.challenge({ factorId });
        if (challengeError) return { error: challengeError };

        const { data, error } = await supabase.auth.mfa.verify({
          factorId,
          challengeId: challenge.id,
          code,
        });
        return { data, error };
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const unenroll = useCallback(async (factorId: string) => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      return { error };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const signOutGlobal = useCallback(async () => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'global' });
      return { error };
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    listFactors,
    getAal,
    enroll,
    challengeAndVerify,
    unenroll,
    signOutGlobal,
    isLoading,
  };
}
