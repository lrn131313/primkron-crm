import { CheckCircle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import logo from '@/assets/logos/logo-primkron.png';
import { OnboardingStep1, type Step1Data } from '@/components/onboarding/OnboardingStep1';
import { OnboardingStep2, type Step2Data } from '@/components/onboarding/OnboardingStep2';
import { OnboardingStepper } from '@/components/onboarding/OnboardingStepper';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { supabase } from '@/integrations/supabase/client';

interface FormData {
  step1: Step1Data | null;
  step2: Step2Data | null;
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { user, dealershipId, refreshProfile } = useAuth();
  const { onboardingStatus, isLoading: onboardingLoading, refetch } = useOnboarding();
  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    step1: null,
    step2: null,
  });

  // Guard: Redirect if no payment access or already complete
  // Also verify actual data exists before allowing step transitions
  const [guardChecked, setGuardChecked] = useState(false);

  useEffect(() => {
    // Don't redirect if showing success screen - user will click to go to dashboard
    if (onboardingLoading || showSuccess) return;

    // No payment access and not complete - redirect to index (will show PaymentRequired)
    if (!onboardingStatus?.hasPaymentAccess && !onboardingStatus?.isComplete) {
      navigate('/', { replace: true });
      return;
    }

    // Already complete - redirect to dashboard
    if (onboardingStatus?.isComplete) {
      navigate('/dashboard', { replace: true });
      return;
    }

    // Only run step detection on initial load, not on subsequent refetches
    // This prevents resetting the form when the user switches tabs
    if (guardChecked) return;

    let cancelled = false;

    if (
      onboardingStatus?.progress?.step_company_info &&
      onboardingStatus?.progress?.step_fiscal_data &&
      dealershipId
    ) {
      // Verify company data actually exists and pre-populate formData for Back navigation
      // Also fetch profile data for Step 2 pre-population
      Promise.all([
        supabase
          .from('dealerships')
          .select(
            'company_name, cui, reg_commerce, vat_payer, phone, email, address, city, county, postal_code'
          )
          .eq('id', dealershipId)
          .single(),
        user
          ? supabase
              .from('profiles')
              .select('first_name, last_name, phone, position')
              .eq('id', user.id)
              .single()
          : Promise.resolve({ data: null }),
      ])
        .then(([dealershipResult, profileResult]) => {
          if (cancelled) return;
          const data = dealershipResult.data;
          const profile = profileResult.data;

          if (
            data?.company_name &&
            data.company_name !== 'Companie nouă' &&
            data?.cui &&
            !data.cui.startsWith('TEMP_')
          ) {
            // Pre-populate step1 formData so Back button shows saved data
            // Pre-populate step2 from profiles table so refresh doesn't lose data
            setFormData({
              step1: {
                company_name: data.company_name || '',
                cui: data.cui || '',
                reg_commerce: data.reg_commerce || '',
                vat_payer: data.vat_payer || false,
                phone: data.phone || '',
                email: data.email || '',
                address: data.address || '',
                city: data.city || '',
                county: data.county || '',
                postal_code: data.postal_code || '',
              },
              step2: profile?.first_name
                ? {
                    first_name: profile.first_name || '',
                    last_name: profile.last_name || '',
                    position: profile.position || '',
                    phone: profile.phone || '',
                  }
                : null,
            });
            setCurrentStep(2);
          } else {
            setCurrentStep(1);
          }
          setGuardChecked(true);
        })
        .catch(() => {
          setGuardChecked(true);
        });
    } else {
      setGuardChecked(true);
    }

    return () => {
      cancelled = true;
    };
  }, [
    onboardingStatus,
    onboardingLoading,
    navigate,
    showSuccess,
    dealershipId,
    guardChecked,
    user,
  ]);

  const handleStep1 = async (data: Step1Data) => {
    if (!dealershipId) return;
    // Bug #4 fix: double-click protection
    if (isLoading) return;
    setIsLoading(true);

    try {
      // Update dealership with all company data
      // Bug #7 fix: include vat_payer and postal_code (columns confirmed in migrations)
      const { error } = await supabase
        .from('dealerships')
        .update({
          company_name: data.company_name,
          cui: data.cui,
          reg_commerce: data.reg_commerce || null,
          phone: data.phone,
          email: data.email,
          address: data.address,
          city: data.city,
          county: data.county,
          vat_payer: data.vat_payer || false,
          postal_code: data.postal_code || null,
        })
        .eq('id', dealershipId);

      if (error) throw error;

      // Mark both company info and fiscal data as complete
      // Bug #5 fix: capture and throw error from onboarding_progress update
      const { error: progressError } = await supabase
        .from('onboarding_progress')
        .update({
          step_company_info: true,
          step_fiscal_data: true,
        })
        .eq('dealership_id', dealershipId);

      if (progressError) throw progressError;

      setFormData((prev) => ({ ...prev, step1: data }));
      await refetch();
      setCurrentStep(2);
    } catch (_error) {
  console.error("Caught error:", _error);
      toast.error('Eroare la salvare. Te rugăm să încerci din nou.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleComplete = async (data: Step2Data) => {
    if (!user || !dealershipId) return;
    // Bug #18 fix: set isLoading BEFORE any async work to prevent double-clicks
    if (isLoading) return;
    setIsLoading(true);

    // Verify step 1 was completed with actual data (preflight check)
    const { data: dealership, error: prefetchError } = await supabase
      .from('dealerships')
      .select('company_name, cui, phone, email, address, city, county')
      .eq('id', dealershipId)
      .single();

    if (prefetchError) {
      toast.error('Eroare de conexiune. Te rugăm să încerci din nou.');
      setIsLoading(false);
      return;
    }

    if (
      !dealership?.company_name ||
      !dealership?.cui ||
      !dealership?.phone ||
      !dealership?.email ||
      !dealership?.address ||
      !dealership?.city ||
      !dealership?.county
    ) {
      toast.error('Te rugăm să completezi mai întâi toate datele companiei.');
      setCurrentStep(1);
      setIsLoading(false);
      return;
    }

    try {
      // 1. Update profile with owner data
      const fullName = `${data.first_name} ${data.last_name}`.trim();
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          first_name: data.first_name,
          last_name: data.last_name,
          full_name: fullName,
          phone: data.phone || null,
          position: data.position,
        })
        .eq('id', user.id);

      if (profileError) throw profileError;

      // 2. Store owner as representative in dealership_settings
      // At onboarding, contract_template is empty (new dealership), so direct upsert is safe.
      // No read-modify-write needed — we own the entire initial value.
      const { error: settingsError } = await supabase.from('dealership_settings').upsert(
        {
          dealership_id: dealershipId,
          contract_template: {
            contact_person_name: fullName,
            contact_person_role: data.position,
            contact_person_phone: data.phone || null,
          },
        },
        { onConflict: 'dealership_id' }
      );

      if (settingsError) throw settingsError;

      // 3. Mark onboarding as complete
      // DB trigger requires all 7 flags (incl. step_payment_method) to be true for is_complete=true.
      // We set the 6 non-payment flags here. step_payment_method is already true (enforced by paywall).
      // NOTE: step_branding/step_first_car/step_first_customer/step_invite_agent are set to true
      // as completion markers only — they are NOT individually gated features.
      // If future features gate on these flags, they must be earned through actual steps.
      const { error: onboardingError } = await supabase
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

      if (onboardingError) throw onboardingError;

      // 4. Verify data was saved correctly
      const { data: verifiedData, error: verifyError } = await supabase
        .from('onboarding_progress')
        .select('is_complete')
        .eq('dealership_id', dealershipId)
        .single();

      if (verifyError || !verifiedData?.is_complete) {
        // Differentiate: save succeeded but verification failed vs save itself failed
        const verificationMsg =
          'Datele au fost salvate, dar nu le-am putut verifica. Te rugăm să reîncarci pagina.';
        throw new Error(verificationMsg);
      }

      await refreshProfile();

      // Bug fix: reset isLoading before showing success screen
      setIsLoading(false);
      // Show success screen
      setShowSuccess(true);
    } catch (error) {
       // console.error('Eroare la finalizare onboarding:', error);
      const message =
        error instanceof Error && error.message.includes('verifica')
          ? error.message
          : 'Eroare la salvarea datelor. Te rugăm să încerci din nou.';
      toast.error(message, {
        duration: 10000,
        action: {
          label: 'Reîncarcă pagina',
          onClick: () => window.location.reload(),
        },
      });
      setIsLoading(false);
    }
  };

  const handleGoToDashboard = async () => {
    // Force a full page reload to ensure all state is fresh
    window.location.href = '/dashboard';
  };

  // Show loading while checking status
  if (onboardingLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div role="status">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="sr-only">Se încarcă...</span>
        </div>
      </div>
    );
  }

  // Show success screen after completion
  if (showSuccess) {
    return (
      <div className="min-h-screen bg-muted/30 flex items-center justify-center p-4">
        <Card className="max-w-md w-full shadow-sm">
          <CardContent className="pt-10 pb-10 text-center space-y-6">
            <div className="mx-auto w-20 h-20 rounded-full bg-green-50 flex items-center justify-center ring-8 ring-green-50/50">
              <CheckCircle className="h-10 w-10 text-green-600" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight">Configurare finalizată!</h2>
              <p className="text-muted-foreground">
                Contul tău a fost configurat cu succes. Ești gata să folosești CRM-ul.
              </p>
            </div>
            <Button onClick={handleGoToDashboard} size="lg" className="w-full">
              Mergi la Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const stepTitles = [
    { title: 'Datele Companiei', description: 'Completează informațiile despre companie' },
    { title: 'Profilul Tău', description: 'Completează informațiile despre tine' },
  ];

  const formCard = (
    <Card className="shadow-sm border-muted/60">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl">{stepTitles[currentStep - 1].title}</CardTitle>
        <CardDescription>{stepTitles[currentStep - 1].description}</CardDescription>
      </CardHeader>
      <CardContent>
        {currentStep === 1 && (
          <OnboardingStep1
            defaultValues={formData.step1 || undefined}
            onNext={handleStep1}
            isLoading={isLoading}
          />
        )}
        {currentStep === 2 && (
          <OnboardingStep2
            defaultValues={formData.step2 || undefined}
            onComplete={handleComplete}
            onBack={() => setCurrentStep(1)}
            isLoading={isLoading}
          />
        )}
      </CardContent>
    </Card>
  );

  const stepperClickHandler = (step: number) =>
    !isLoading && step < currentStep && setCurrentStep(step);

  return (
    <div className="min-h-screen bg-muted/30 p-4 md:p-8">
      {/* Single layout — mobile stacks vertically, desktop side-by-side */}
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 w-full max-w-2xl lg:max-w-5xl mx-auto lg:items-start">
        {/* Stepper column — full width on mobile, sidebar on desktop */}
        <div className="lg:w-64 shrink-0 lg:sticky lg:top-8">
          {/* Header: centered on mobile, sidebar style on desktop */}
          <div className="text-center mb-6 lg:mb-8">
            <img src={logo} alt="Logo" className="h-12 lg:h-16 w-auto mx-auto mb-4 lg:mb-4" />
            <h1 className="text-xl sm:text-2xl lg:text-xl font-bold tracking-tight">
              Configurare Cont
            </h1>
            <p className="text-muted-foreground mt-1 lg:hidden">
              Completează pașii de mai jos pentru a-ți configura contul
            </p>
            <p className="text-xs text-muted-foreground/60 lg:text-muted-foreground mt-1 lg:mt-1">
              Pasul {currentStep} din 2
            </p>
          </div>

          {/* Mobile stepper (horizontal) */}
          <div className="lg:hidden">
            <OnboardingStepper currentStep={currentStep} onStepClick={stepperClickHandler} />
          </div>

          {/* Desktop stepper (vertical) */}
          <div className="hidden lg:block">
            <OnboardingStepper
              currentStep={currentStep}
              onStepClick={stepperClickHandler}
              vertical
            />
          </div>

          <p className="hidden lg:block text-xs text-muted-foreground/50 mt-8 text-center">
            Datele tale sunt protejate și vor fi utilizate doar pentru configurarea contului.
          </p>
        </div>

        {/* Form — single instance, takes remaining space */}
        <div className="flex-1 min-w-0">
          {formCard}

          <p className="lg:hidden text-center text-xs text-muted-foreground/50 mt-6">
            Datele tale sunt protejate și vor fi utilizate doar pentru configurarea contului.
          </p>
        </div>
      </div>
    </div>
  );
}
