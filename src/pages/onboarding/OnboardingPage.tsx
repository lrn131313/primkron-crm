import { CheckCircle, FileText, Loader2, Lock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import logo from '@/assets/logos/logo-primkron.png';
import { OnboardingStep1 } from '@/components/onboarding/OnboardingStep1';
import { OnboardingStep2, type Step2Data } from '@/components/onboarding/OnboardingStep2';
import {
  OnboardingStepDocuments,
  type StepDocumentsData,
} from '@/components/onboarding/OnboardingStepDocuments';
import { OnboardingStepper } from '@/components/onboarding/OnboardingStepper';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { supabase } from '@/integrations/supabase/client';
import { normalizeIban, parseBankAccounts } from '@/lib/bankAccounts';
import { pasul1EGata, type Step1Data, valorileDeStartPasul1 } from '@/lib/onboarding/pasul1';

interface FormData {
  step1: Step1Data | null;
  stepDocuments: StepDocumentsData | null;
  step2: Step2Data | null;
}

/**
 * 3-step onboarding (user 2026-07-04): every field collected here prints on
 * the GENERATED DOCUMENTS (contracts, offers, GDPR, PV) — that is the whole
 * point of the flow, stated in the entry notice below.
 *   1. Company (ANAF lookup) → dealerships identity/contact columns
 *   2. Documents: bank + legal representative → `dealerships.bank_accounts`
 *      and the representative columns — the SAME ones the document chips
 *      resolve from
 *      (the old flow wrote the owner into a dead contract_template blob and
 *      contracts printed „Reprezentată prin — în calitate de —")
 *   3. Owner profile → profiles
 * Logo, signature and team invites intentionally stay in Settings.
 */
export default function OnboardingPage() {
  const navigate = useNavigate();
  const { user, dealershipId, refreshProfile } = useAuth();
  const { onboardingStatus, isLoading: onboardingLoading, refetch } = useOnboarding();
  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    step1: null,
    stepDocuments: null,
    step2: null,
  });

  // Guard: Redirect if no payment access or already complete
  // Also verify actual data exists before allowing step transitions
  const [guardChecked, setGuardChecked] = useState(false);

  useEffect(() => {
    // Don't redirect if showing success screen - user will click to go to dashboard
    if (onboardingLoading || showSuccess) return;

    // Already complete - redirect to dashboard
    if (onboardingStatus?.isComplete) {
      navigate('/dashboard', { replace: true });
      return;
    }

    // Only run step detection on initial load, not on subsequent refetches
    // This prevents resetting the form when the user switches tabs
    if (guardChecked) return;

    if (!dealershipId) {
      setGuardChecked(true);
      return;
    }

    let cancelled = false;

    // Unde aterizează omul se hotărăşte din DOUĂ lucruri: datele care chiar
    // există în bază ŞI steagul pus de apăsarea lui. Numai date = pasul se
    // sare deşi nimeni n-a verificat ce a scris registrul. Numai steag = un
    // pas salvat pe jumătate (steag pus, rândul nesalvat) l-ar trimite mai
    // departe cu câmpuri goale. Vezi `pasul1EGata`.
    Promise.all([
      supabase
        .from('dealerships')
        .select(
          'company_name, cui, reg_commerce, capital_social, vat_payer, phone, email, address, city, county, postal_code, website, bank_accounts, representative_name, representative_title'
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

        // Vezi `pasul1EGata`: cere şi date bune, şi apăsarea unui om.
        const aConfirmatPasul1 = onboardingStatus?.progress?.step_company_info === true;
        const step1Done = pasul1EGata(data, aConfirmatPasul1);
        // Poarta nu mai verifică o coloană, ci CE ARE dealerul: cel puțin un
        // cont valid. Verificarea pe `data.iban` a fost motivul pentru care
        // scrierile au trebuit să rămână duble în faza 2.
        const documentsDone = !!(
          data &&
          parseBankAccounts(data.bank_accounts).length > 0 &&
          data.representative_name
        );

        // Datele se pun în formular ÎNTOTDEAUNA, nu doar când pasul e bifat.
        // După plată omul rămâne pe pasul 1, dar cu ce a găsit registrul deja
        // scris — ca să verifice, nu să retasteze.
        //
        // Excepţie: marcajele provizorii puse la provizionare nu se arată. Un
        // câmp gol se vede că trebuie completat; „Companie nouă" arată ca un
        // răspuns şi te face să treci peste el.
        setFormData({
          step1: data
            ? valorileDeStartPasul1(data, {
                aConfirmat: aConfirmatPasul1,
                emailDeLogare: user?.email,
              })
            : null,
          stepDocuments: documentsDone
            ? {
                bank_accounts: parseBankAccounts(data.bank_accounts).map((account) => ({
                  iban: account.iban,
                  bank_name: account.bank_name,
                  bank_branch: account.bank_branch ?? '',
                })),
                representative_name: data.representative_name || '',
                representative_title: data.representative_title || '',
              }
            : null,
          step2: profile?.first_name
            ? {
                first_name: profile.first_name || '',
                last_name: profile.last_name || '',
                position: profile.position || '',
                phone: profile.phone || '',
              }
            : null,
        });
        setCurrentStep(step1Done ? (documentsDone ? 3 : 2) : 1);
        setGuardChecked(true);
      })
      .catch(() => {
        setGuardChecked(true);
      });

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
      const { error } = await supabase
        .from('dealerships')
        .update({
          company_name: data.company_name,
          cui: data.cui,
          reg_commerce: data.reg_commerce || null,
          capital_social: data.capital_social,
          phone: data.phone,
          email: data.email,
          address: data.address,
          city: data.city,
          county: data.county,
          vat_payer: data.vat_payer || false,
          postal_code: data.postal_code || null,
          website: data.website || null,
        })
        .eq('id', dealershipId);

      if (error) throw error;

      const { error: progressError } = await supabase
        .from('onboarding_progress')
        .update({ step_company_info: true })
        .eq('dealership_id', dealershipId);

      if (progressError) throw progressError;

      setFormData((prev) => ({ ...prev, step1: data }));
      await refetch();
      setCurrentStep(2);
    } catch (error) {
      /* 🟥 „Încearcă din nou" e o minciună când CUI-ul e deja al altui dealer.
         Regula e „un dealership pe un CUI", comparat pe cifre (13 aug 2026),
         iar baza o ţine cu un lacăt. A o cere de o sută de ori dă acelaşi
         răspuns — omul trebuie să afle DE CE, nu să reîncerce. */
      const cod = (error as { code?: string } | null)?.code;
      toast.error(
        cod === '23505'
          ? 'CUI-ul acesta aparține deja altui dealership. Verifică-l — dacă e corect, scrie-ne la office@primkron.ro.'
          : 'Eroare la salvare. Te rugăm să încerci din nou.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleStepDocuments = async (data: StepDocumentsData) => {
    if (!dealershipId) return;
    if (isLoading) return;
    setIsLoading(true);

    try {
      const accounts = data.bank_accounts.map((account) => ({
        iban: normalizeIban(account.iban),
        bank_name: account.bank_name.trim(),
        bank_branch: account.bank_branch?.trim() || null,
        currency: 'RON',
      }));

      const { error } = await supabase
        .from('dealerships')
        .update({
          bank_accounts: accounts,
          representative_name: data.representative_name,
          representative_title: data.representative_title,
        })
        .eq('id', dealershipId);

      if (error) throw error;

      const { error: progressError } = await supabase
        .from('onboarding_progress')
        .update({ step_fiscal_data: true })
        .eq('dealership_id', dealershipId);

      if (progressError) throw progressError;

      setFormData((prev) => ({ ...prev, stepDocuments: data }));
      await refetch();
      setCurrentStep(3);
    } catch (_error) {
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

    // Verify steps 1+2 were completed with actual data (preflight check)
    const { data: dealership, error: prefetchError } = await supabase
      .from('dealerships')
      .select(
        'company_name, cui, phone, email, address, city, county, bank_accounts, representative_name'
      )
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

    if (
      !dealership ||
      parseBankAccounts(dealership.bank_accounts).length === 0 ||
      !dealership.representative_name
    ) {
      toast.error('Te rugăm să completezi mai întâi datele bancare și reprezentantul legal.');
      setCurrentStep(2);
      setIsLoading(false);
      return;
    }

    try {
      // 1. Update profile with owner data. The legal representative on
      // documents comes from dealerships.representative_* (step 2) — the old
      // contract_template.contact_person_* blob had ZERO readers and is no
      // longer written.
      const fullName = `${data.first_name} ${data.last_name}`.trim();
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          first_name: data.first_name,
          last_name: data.last_name,
          full_name: fullName,
          phone: data.phone || null,
          position: data.position || null,
        })
        .eq('id', user.id);

      if (profileError) throw profileError;

      // 2. Mark onboarding as complete
      // Poarta din bază cere exact cele 6 bife de mai jos. A şaptea,
      // `step_payment_method`, a ieşit din socoteală pe 13 aug 2026: plata se face
      // pe primkron.ro, înainte de a ajunge aici, iar nimic nu mai bifa pasul —
      // deci configurarea nu se putea termina niciodată. Nu presupune că e bifată;
      // nu mai contează dacă e.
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

      // 3. Verify data was saved correctly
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
      console.error('Eroare la finalizare onboarding:', error);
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

  // Preserve typed-but-unsaved input across step navigation: each step lifts its
  // live values here as the user types, so a Back / stepper jump (which unmounts
  // the step) doesn't discard them. Stable identities keep the child watchers
  // subscribed once. (Refresh still restores from the DB, not this state.)
  const handleDocsChange = useCallback((values: StepDocumentsData) => {
    setFormData((prev) => ({ ...prev, stepDocuments: values }));
  }, []);

  const handleStep2Change = useCallback((values: Step2Data) => {
    setFormData((prev) => ({ ...prev, step2: values }));
  }, []);

  // Show loading while checking status AND until the resume fetch decided the
  // step + prefills. Rendering the form earlier races react-hook-form's
  // mount-time defaultValues against the async resume prefill and flashes
  // step 1 before a resume jump to step 2/3.
  if (onboardingLoading || (!guardChecked && !showSuccess)) {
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
    {
      title: 'Date pentru documente',
      description: 'Contul bancar și reprezentantul legal — apar pe contracte',
    },
    { title: 'Profilul Tău', description: 'Completează informațiile despre tine' },
  ];

  // Most owners ARE the legal representative — prefill the profile step from
  // the step-2 representative so they don't retype their own name (fully
  // editable when the representative is someone else).
  const step2Prefill =
    formData.step2 ??
    (formData.stepDocuments
      ? (() => {
          const [first, ...rest] = formData.stepDocuments.representative_name.trim().split(/\s+/);
          return {
            first_name: first || '',
            last_name: rest.join(' '),
            position: formData.stepDocuments.representative_title,
            phone: '',
          };
        })()
      : null);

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
          <OnboardingStepDocuments
            defaultValues={formData.stepDocuments || undefined}
            onNext={handleStepDocuments}
            onBack={() => setCurrentStep(1)}
            onValuesChange={handleDocsChange}
            isLoading={isLoading}
          />
        )}
        {currentStep === 3 && (
          <OnboardingStep2
            defaultValues={step2Prefill || undefined}
            onComplete={handleComplete}
            onBack={() => setCurrentStep(2)}
            onValuesChange={handleStep2Change}
            isLoading={isLoading}
          />
        )}
      </CardContent>
    </Card>
  );

  // Entry notice (user 2026-07-04): say EXACTLY why this flow exists —
  // the data lands on the generated documents. Shown on every step.
  //
  // 🟥 Ultima frază promitea „Le poți modifica oricând din Setări - Firmă".
  // Din 20 aug 2026 nu mai e adevărat, iar o promisiune falsă e mai rea decât
  // tăcerea: omul trece în viteză peste rubrici crezând că le repară mâine.
  // Ownerul a cerut explicit ca avertismentul să stea AICI, „ca sa stie
  // userul".
  const purposeNotice = (
    <div className="mb-6 rounded-md border border-primary/20 bg-primary/5 p-4">
      <div className="flex items-start gap-3">
        <FileText className="h-5 w-5 text-primary mt-0.5 shrink-0" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold">De ce îți cerem aceste date?</h4>
          <p className="text-sm text-muted-foreground">
            Ele se completează{' '}
            <span className="font-medium text-foreground">
              automat pe documentele generate din CRM
            </span>{' '}
            — contracte de vânzare, oferte, acorduri GDPR, procese-verbale. Datele firmei și contul
            bancar apar în antetul și subsolul fiecărui document, iar reprezentantul legal semnează
            contractele în numele firmei.
          </p>
        </div>
      </div>
    </div>
  );

  // Avertismentul, separat de explicație: e o regulă, nu un motiv.
  const lockNotice = (
    <div className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-4">
      <div className="flex items-start gap-3">
        <Lock className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-amber-900">
            Verifică-le acum — după configurare nu se mai pot schimba
          </h4>
          <p className="text-sm text-amber-900/80">
            Când termini pașii de mai jos, datele firmei, contul bancar și datele tale{' '}
            <span className="font-medium">se blochează</span>. Ajung pe facturi și pe contracte
            semnate, așa că orice modificare trece prin noi: scrie-ne la{' '}
            <span className="font-medium">office@primkron.ro</span> și o facem în aceeași zi.
          </p>
        </div>
      </div>
    </div>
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
              Pasul {currentStep} din 3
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
          {purposeNotice}
          {lockNotice}
          {formCard}

          <p className="lg:hidden text-center text-xs text-muted-foreground/50 mt-6">
            Datele tale sunt protejate și vor fi utilizate doar pentru configurarea contului.
          </p>
        </div>
      </div>
    </div>
  );
}
