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

/**
 * Ce ştie aplicaţia despre configurarea unui dealer.
 *
 * 🟥 Aici a stat până pe 13 aug 2026 şi un `currentStep`, socotit după un
 * model de DOI paşi („1 = datele firmei, 2 = fişa patronului"). Configurarea
 * are şase. Nimeni nu-l citea — pagina de configurare îşi află singură pasul,
 * din datele care chiar există (`pasul1EGata`). Un număr greşit pe care nu-l
 * citeşte nimeni e o capcană care aşteaptă primul om care-l crede.
 */
interface OnboardingStatus {
  isComplete: boolean;
  dealershipId: string | null;
  progress: OnboardingProgress | null;
}

/**
 * 🟥 Aici au stat `updateStep` şi `completeOnboarding`, scoase pe 13 aug 2026.
 * Niciun ecran nu le chema — măsurat. A doua era şi periculoasă: bifa toţi
 * cei şase paşi dintr-o singură scriere, fără să se uite la nimic. Cine ar fi
 * legat-o vreodată de un buton ar fi dat unui dealer o configurare „gata" cu
 * rubricile goale. Paşii se bifează unul câte unul, de ecranul care chiar a
 * salvat ceva.
 */
interface OnboardingContextType {
  onboardingStatus: OnboardingStatus | null;
  isLoading: boolean;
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
          dealershipId: currentDealershipId,
          progress: null,
        });
      } else if (progress) {
        setOnboardingStatus({
          isComplete: progress.is_complete || false,
          dealershipId: currentDealershipId,
          progress: progress as OnboardingProgress,
        });
      } else {
        setOnboardingStatus({
          isComplete: false,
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

  const value: OnboardingContextType = {
    onboardingStatus,
    isLoading: isLoading || authLoading,
    refetch: fetchOnboardingStatus,
  };

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}
