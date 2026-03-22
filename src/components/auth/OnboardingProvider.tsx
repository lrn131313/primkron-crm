import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface OnboardingProgress {
  id: string;
  dealership_id: string;
  step_company_info: boolean;
  step_fiscal_data: boolean;
  step_branding: boolean;
  step_first_car: boolean;
  step_first_customer: boolean;
  step_invite_agent: boolean;
  step_payment_method: boolean;
  is_complete: boolean;
  completed_steps: number;
  total_steps: number;
}

interface OnboardingStatus {
  isComplete: boolean;
  currentStep: number;
  dealershipId: string | null;
  progress: OnboardingProgress | null;
}

interface OnboardingContextType {
  onboardingStatus: OnboardingStatus | null;
  isLoading: boolean;
  updateStep: (
    stepName: keyof Pick<
      OnboardingProgress,
      | 'step_company_info'
      | 'step_fiscal_data'
      | 'step_branding'
      | 'step_first_car'
      | 'step_first_customer'
      | 'step_invite_agent'
    >
  ) => Promise<{ error: Error | null }>;
  completeOnboarding: () => Promise<{ error: Error | null }>;
  refetch: () => Promise<void>;
}

const OnboardingContext = createContext<OnboardingContextType | null>(null);

export function useOnboarding(): OnboardingContextType {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return context;
}

interface OnboardingProviderProps {
  children: ReactNode;
}

export function OnboardingProvider({ children }: OnboardingProviderProps) {
  const { user, dealershipId, isLoading: authLoading } = useAuth();
  const [onboardingStatus, setOnboardingStatus] = useState<OnboardingStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Keep refs in sync so fetchOnboardingStatus doesn't need user/dealershipId as deps
  const userRef = useRef(user);
  const dealershipIdRef = useRef(dealershipId);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    dealershipIdRef.current = dealershipId;
  }, [dealershipId]);

  const fetchOnboardingStatus = useCallback(async () => {
    const currentUser = userRef.current;
    const currentDealershipId = dealershipIdRef.current;

    if (!currentUser || !currentDealershipId) {
      setOnboardingStatus({
        isComplete: false,
        currentStep: 1,
        dealershipId: null,
        progress: null,
      });
      setIsLoading(false);
      return;
    }

    try {
      const { data: progress, error } = await supabase
        .from('onboarding_progress')
        .select('*')
        .eq('dealership_id', currentDealershipId)
        .single();

      if (error) {
        console.error('Error fetching onboarding progress:', error);
        setOnboardingStatus({
          isComplete: false,
          currentStep: 1,
          dealershipId: currentDealershipId,
          progress: null,
        });
      } else if (progress) {
        // Determine current step based on completed flags
        // Simplified: 2 steps - 1=Company Info (includes fiscal), 2=Owner Profile
        let currentStep = 1;
        if (progress.step_company_info && progress.step_fiscal_data) currentStep = 2;
        if (progress.is_complete) currentStep = 3; // Completed

        setOnboardingStatus({
          isComplete: progress.is_complete || false,
          currentStep,
          dealershipId: currentDealershipId,
          progress: progress as OnboardingProgress,
        });
      } else {
        setOnboardingStatus({
          isComplete: false,
          currentStep: 1,
          dealershipId: currentDealershipId,
          progress: null,
        });
      }
    } catch (error) {
      console.error('Error in fetchOnboardingStatus:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch when auth finishes loading, or when dealershipId actually changes value
  const prevDealershipId = useRef(dealershipId);
  useEffect(() => {
    if (!authLoading) {
      const dealershipChanged = prevDealershipId.current !== dealershipId;
      prevDealershipId.current = dealershipId;
      if (dealershipChanged || isLoading) {
        fetchOnboardingStatus();
      }
    }
  }, [authLoading, dealershipId, fetchOnboardingStatus, isLoading]);

  const updateStep = async (
    stepName: keyof Pick<
      OnboardingProgress,
      | 'step_company_info'
      | 'step_fiscal_data'
      | 'step_branding'
      | 'step_first_car'
      | 'step_first_customer'
      | 'step_invite_agent'
    >
  ): Promise<{ error: Error | null }> => {
    if (!dealershipId) return { error: new Error('No dealership ID') };

    const { error } = await supabase
      .from('onboarding_progress')
      .update({ [stepName]: true })
      .eq('dealership_id', dealershipId);

    if (!error) {
      await fetchOnboardingStatus();
    }

    return { error: error as Error | null };
  };

  const completeOnboarding = async (): Promise<{ error: Error | null }> => {
    if (!dealershipId) return { error: new Error('No dealership ID') };

    const { error } = await supabase
      .from('onboarding_progress')
      .update({
        step_company_info: true,
        step_fiscal_data: true,
        step_branding: true,
        step_first_car: true,
        step_first_customer: true,
        step_invite_agent: true,
      })
      .eq('dealership_id', dealershipId);

    if (!error) {
      await fetchOnboardingStatus();
    }

    return { error: error as Error | null };
  };

  const value: OnboardingContextType = {
    onboardingStatus,
    isLoading: isLoading || authLoading,
    updateStep,
    completeOnboarding,
    refetch: fetchOnboardingStatus,
  };

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}
