import { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { CustomerFormShell } from '@/components/customers/CustomerFormShell';
import { Form } from '@/components/ui/form';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerForm, saveCustomerType } from '@/hooks/useCustomerForm';
import { useDuplicateFieldCheck } from '@/hooks/useDuplicateFieldCheck';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { logActivity } from '@/lib/activityLogger';

const CustomerFormPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;
  const defaultType = (searchParams.get('type') as 'individual' | 'business') || undefined;

  const { addCustomer, isAdding } = useCustomers();
  const { profile, dealershipId } = useAuth();

  // ── Type pre-step state ──
  const [typeStep, setTypeStep] = useState<'select' | 'form'>(defaultType ? 'form' : 'select');
  const [preStepChoice, setPreStepChoice] = useState<'individual' | 'business' | null>(null);
  const [showTypeChangeConfirm, setShowTypeChangeConfirm] = useState(false);

  const handleSubmit = useCallback(
    async (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => {
      try {
        const newCustomer = await addCustomer(data);
        toast.success('Client adăugat cu succes!');

        if (profile) {
          const customerName =
            data.customer_type === 'business'
              ? data.company_name || 'Companie'
              : `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Client necunoscut';
          void logActivity({
            actionType: 'create',
            entityType: 'customer',
            entityId: newCustomer?.id,
            customerId: newCustomer?.id,
            description: `Client adăugat: ${customerName}`,
          });
        }

        navigate(newCustomer?.id ? `/clienti/${newCustomer.id}` : '/clienti');
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Eroare la adăugarea clientului');
        throw error;
      }
    },
    [addCustomer, dealershipId, navigate, profile]
  );

  const handleClose = useCallback(() => {
    if (window.location.pathname === '/clienti/nou') navigate('/clienti');
  }, [navigate]);

  // URL tab sync callback — called by hook on any tab change (Continue, Back, step click)
  const syncTabToUrl = useCallback(
    (tab: string) => {
      if (!tab) {
        setSearchParams(
          (prev) => {
            prev.delete('tab');
            return prev;
          },
          { replace: true }
        );
      } else {
        setSearchParams(
          (prev) => {
            prev.set('tab', tab);
            return prev;
          },
          { replace: true }
        );
      }
    },
    [setSearchParams]
  );

  const hook = useCustomerForm({
    customer: null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultType,
    defaultTab,
    onTabChangeExternal: syncTabToUrl,
    onNavigateToDuplicate: (id) => navigate(`/clienti/${id}`),
  });

  const dupCheck = useDuplicateFieldCheck({
    customerType: hook.customerType,
  });

  // ── Type selection handlers ──
  const handleTypeSelect = useCallback(
    (type: 'individual' | 'business') => {
      setPreStepChoice(type);
      hook.form.setValue('customer_type', type, { shouldDirty: false });
      saveCustomerType(type);
      if (type === 'business') {
        hook.setCuiPhase('cui');
      } else {
        hook.setCuiPhase('form');
      }
      setTypeStep('form');
      setSearchParams(
        (prev) => {
          prev.set('type', type);
          return prev;
        },
        { replace: true }
      );
      if (type !== 'business') {
        setSearchParams(
          (prev) => {
            prev.set('tab', 'contact');
            return prev;
          },
          { replace: true }
        );
        hook.setActiveTab('contact');
      }
    },
    [hook, setSearchParams]
  );

  const handleRequestTypeChange = useCallback(() => {
    if (hook.form.formState.isDirty) {
      setShowTypeChangeConfirm(true);
    } else {
      handleConfirmTypeChange();
    }
  }, [hook.form.formState.isDirty]);

  const handleConfirmTypeChange = useCallback(() => {
    hook.form.reset();
    hook.savedCnpRef.current = '';
    hook.savedCuiRef.current = '';
    setShowTypeChangeConfirm(false);
    setTypeStep('select');
    setPreStepChoice(null);
    hook.setCuiPhase('form');
    hook.setCuiInput('');
    hook.setCuiCheckStatus('idle');
    setSearchParams(new URLSearchParams(), { replace: true });
  }, [hook, setSearchParams]);

  const handleCuiLookup = useCallback(() => {
    hook.form.setValue('cui', hook.cuiInput.trim());
    hook.handleCheckCui().then((found) => {
      hook.setCuiPhase(found ? 'form' : 'cui');
      if (found) {
        hook.setActiveTab('contact');
        setSearchParams(
          (prev) => {
            prev.set('tab', 'contact');
            return prev;
          },
          { replace: true }
        );
      }
    });
  }, [hook, setSearchParams]);

  const handleCuiManual = useCallback(() => {
    hook.setCuiPhase('form');
    hook.setActiveTab('contact');
    setSearchParams(
      (prev) => {
        prev.set('tab', 'contact');
        return prev;
      },
      { replace: true }
    );
  }, [hook, setSearchParams]);

  // Init CUI phase for defaultType=business
  if (
    defaultType === 'business' &&
    typeStep === 'form' &&
    hook.cuiPhase === 'form' &&
    !defaultTab
  ) {
    hook.setCuiPhase('cui');
  }

  return (
    <CustomerFormShell
      customer={null}
      customerType={hook.customerType}
      activeTab={hook.activeTab}
      isSubmitting={isAdding}
      onClose={() => hook.handleOpenChange(false)}
      onContinue={hook.handleContinue}
      onBack={hook.handleBack}
      onSubmit={() => hook.form.handleSubmit(hook.handleFormSubmit)()}
      typeStep={typeStep}
      preStepChoice={preStepChoice}
      onTypeSelect={handleTypeSelect}
      onRequestTypeChange={handleRequestTypeChange}
      showTypeChangeConfirm={showTypeChangeConfirm}
      setShowTypeChangeConfirm={setShowTypeChangeConfirm}
      onConfirmTypeChange={handleConfirmTypeChange}
      cuiPhase={hook.cuiPhase}
      cuiInput={hook.cuiInput}
      setCuiInput={hook.setCuiInput}
      cuiCheckStatus={hook.cuiCheckStatus}
      onCuiLookup={handleCuiLookup}
      onCuiManual={handleCuiManual}
      showCloseConfirm={hook.showCloseConfirm}
      setShowCloseConfirm={hook.setShowCloseConfirm}
      onConfirmClose={hook.confirmClose}
      showDuplicateConfirm={hook.showDuplicateConfirm}
      setShowDuplicateConfirm={hook.setShowDuplicateConfirm}
      duplicateMatches={hook.duplicateMatches}
      duplicateResolveRef={hook.duplicateResolveRef}
      onNavigateToDuplicate={(id) => navigate(`/clienti/${id}`)}
    >
      <Form {...hook.form}>
        <CustomerFormContent
          form={hook.form}
          customer={null}
          activeTab={hook.activeTab}
          onTabChange={hook.handleTabChange}
          customerType={hook.customerType}
          gdprConsent={hook.gdprConsent}
          marketingConsent={hook.marketingConsent}
          marketingChannels={hook.marketingChannels}
          countyOpen={hook.countyOpen}
          setCountyOpen={hook.setCountyOpen}
          cnpStatus={hook.cnpStatus}
          setCnpStatus={hook.setCnpStatus}
          cnpError={hook.cnpError}
          setCnpError={hook.setCnpError}
          repCnpStatus={hook.repCnpStatus}
          setRepCnpStatus={hook.setRepCnpStatus}
          repCnpError={hook.repCnpError}
          setRepCnpError={hook.setRepCnpError}
          syncContactFromRepresentative={hook.syncContactFromRepresentative}
          onDuplicateFieldBlur={dupCheck.checkField}
          duplicateFieldWarnings={dupCheck.warnings}
          duplicateFieldChecking={dupCheck.checking}
          onNavigateToDuplicate={(id) => navigate(`/clienti/${id}`)}
        />
      </Form>
    </CustomerFormShell>
  );
};

export default CustomerFormPage;
