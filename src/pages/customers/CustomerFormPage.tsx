import { useCallback, useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { CustomerFormShell } from '@/components/customers/CustomerFormShell';
import { Form } from '@/components/ui/form';
import { CustomerFormErrorBoundary } from '@/features/customer-form/components/CustomerFormErrorBoundary';
import {
  type CustomerFormContextValue,
  CustomerFormProvider,
} from '@/features/customer-form/context/CustomerFormContext';
import { NavigateToCustomerProvider } from '@/features/customer-form/context/NavigateToCustomerContext';
import { saveCustomerType } from '@/features/customer-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerForm } from '@/hooks/useCustomerForm';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { useDuplicateFieldCheck } from '@/hooks/useDuplicateFieldCheck';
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
      // Fără `try/catch`: `addCustomer` anunţă singur prin `onError`. Un al
      // doilea anunţ aici l-ar acoperi cu un text fix. Eroarea trece mai
      // departe neatinsă, ca formularul să rămână deschis.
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

  const onNavigateToDuplicate = useCallback((id: string) => navigate(`/clienti/${id}`), [navigate]);

  const hook = useCustomerForm({
    customer: null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultType,
    defaultTab,
    onTabChangeExternal: syncTabToUrl,
    onNavigateToDuplicate,
  });

  // Subscribe to just customer_type via useWatch — hook.form.watch() at
  // page-render level would re-render the whole page on every keystroke.
  const customerType = useWatch({ control: hook.form.control, name: 'customer_type' });
  const dupCheck = useDuplicateFieldCheck({ customerType });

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

  const contextValue = useMemo<CustomerFormContextValue>(
    () => ({
      ...hook,
      isSubmitting: isAdding,
      typeStep,
      preStepChoice,
      onTypeSelect: handleTypeSelect,
      onRequestTypeChange: handleRequestTypeChange,
      showTypeChangeConfirm,
      setShowTypeChangeConfirm,
      onConfirmTypeChange: handleConfirmTypeChange,
      onCuiLookup: handleCuiLookup,
      onCuiManual: handleCuiManual,
      onDuplicateFieldBlur: dupCheck.checkField,
      duplicateFieldWarnings: dupCheck.warnings,
      duplicateFieldChecking: dupCheck.checking,
    }),
    [
      hook,
      isAdding,
      typeStep,
      preStepChoice,
      handleTypeSelect,
      handleRequestTypeChange,
      showTypeChangeConfirm,
      handleConfirmTypeChange,
      handleCuiLookup,
      handleCuiManual,
      dupCheck.checkField,
      dupCheck.warnings,
      dupCheck.checking,
    ]
  );

  return (
    <NavigateToCustomerProvider value={onNavigateToDuplicate}>
      <CustomerFormProvider value={contextValue}>
        <CustomerFormErrorBoundary>
          <CustomerFormShell>
            <Form {...hook.form}>
              <CustomerFormContent />
            </Form>
          </CustomerFormShell>
        </CustomerFormErrorBoundary>
      </CustomerFormProvider>
    </NavigateToCustomerProvider>
  );
};

export default CustomerFormPage;
