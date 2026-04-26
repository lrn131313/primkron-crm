import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

interface FeatureConfig {
  [key: string]: unknown;
}

interface DealershipFeature {
  enabled: boolean;
  config: FeatureConfig;
}

/**
 * Hook to check if a feature is enabled for the current dealership
 * @param featureCode - The unique code for the feature (e.g., 'advanced_reports', 'api_access')
 * @returns Object with enabled status, config, and loading state
 */
export function useFeature(featureCode: string) {
  const { dealershipId, role } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['dealership-feature', dealershipId, featureCode],
    queryFn: async (): Promise<DealershipFeature | null> => {
      if (!dealershipId) return null;

      const { data, error } = await supabase
        .from('dealership_features')
        .select('enabled, config')
        .eq('dealership_id', dealershipId)
        .eq('feature_code', featureCode)
        .maybeSingle();

      if (error) {
        console.error(`Error fetching feature ${featureCode}:`, error);
        return null;
      }

      if (!data) return null;
      return {
        enabled: data.enabled,
        config: (data.config ?? {}) as FeatureConfig,
      };
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // SaaS admins always have access to all features (for testing/viewing)
  const isAdmin = role === 'saas_admin';

  return {
    enabled: isAdmin || (data?.enabled ?? false),
    config: (data?.config ?? {}) as FeatureConfig,
    isLoading,
    error,
  };
}

/**
 * Hook to get all features for a dealership (useful for admin views)
 * @param dealershipId - Optional dealership ID (uses current if not provided)
 */
export function useDealershipFeatures(overrideDealershipId?: string) {
  const { dealershipId: currentDealershipId } = useAuth();
  const dealershipId = overrideDealershipId || currentDealershipId;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dealership-features', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];

      const { data, error } = await supabase
        .from('dealership_features')
        .select('*')
        .eq('dealership_id', dealershipId);

      if (error) {
        console.error('Error fetching dealership features:', error);
        return [];
      }

      return data;
    },
    enabled: !!dealershipId,
  });

  return {
    features: data ?? [],
    isLoading,
    error,
    refetch,
  };
}

/**
 * Hook to get all available feature definitions (for admin)
 */
export function useFeatureDefinitions() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['feature-definitions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('feature_definitions').select('*').order('name');

      if (error) {
        console.error('Error fetching feature definitions:', error);
        return [];
      }

      return data;
    },
  });

  return {
    definitions: data ?? [],
    isLoading,
    error,
    refetch,
  };
}
