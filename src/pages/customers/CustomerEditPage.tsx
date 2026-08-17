import { useCallback, useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { CustomerFormShell } from '@/components/customers/CustomerFormShell';
import { Form } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { CustomerFormErrorBoundary } from '@/features/customer-form/components/CustomerFormErrorBoundary';
import {
  type CustomerFormContextValue,
  CustomerFormProvider,
} from '@/features/customer-form/context/CustomerFormContext';
import { NavigateToCustomerProvider } from '@/features/customer-form/context/NavigateToCustomerContext';
import { useCustomerForm } from '@/hooks/useCustomerForm';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { useDuplicateFieldCheck } from '@/hooks/useDuplicateFieldCheck';

const CustomerEditPage = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;

  const { customers, updateCustomer, isUpdating, isLoading } = useCustomers({ customerId: id });

  const customer = customers[0] || null;

  const handleSubmit = useCallback(
    async (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => {
      if (!id) return;
      // Fără `try/catch`: `updateCustomer` anunţă singur necazul, prin
      // `onError` → `aratEroarea`, cu tot ce a spus baza. Un al doilea anunţ
      // aici l-ar acoperi cu un text fix. Eroarea trece mai departe neatinsă —
      // formularul are nevoie de ea ca să rămână deschis.
      await updateCustomer({ id, ...data });
      toast.success('Client actualizat cu succes!');
      navigate(`/clienti/${id}`);
    },
    [id, updateCustomer, navigate]
  );

  const handleClose = useCallback(() => {
    navigate(id ? `/clienti/${id}` : '/clienti');
  }, [navigate, id]);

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

  const onNavigateToDuplicate = useCallback(
    (cid: string) => navigate(`/clienti/${cid}`),
    [navigate]
  );

  const hook = useCustomerForm({
    customer,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    isEditMode: true,
    onTabChangeExternal: syncTabToUrl,
    onNavigateToDuplicate,
  });

  // Subscribe to just customer_type via useWatch — page-level form.watch()
  // would re-render on every form keystroke.
  const customerType = useWatch({ control: hook.form.control, name: 'customer_type' });
  const dupCheck = useDuplicateFieldCheck({
    customerType,
    excludeId: customer?.id,
  });

  // Build the context value up-front — useMemo can't live below an early
  // return. Stubs for page-only fields (no pre-step / CUI lookup in edit).
  const contextValue = useMemo<CustomerFormContextValue>(
    () => ({
      ...hook,
      isSubmitting: isUpdating,
      typeStep: 'form',
      preStepChoice: null,
      onTypeSelect: () => {},
      onRequestTypeChange: () => {},
      showTypeChangeConfirm: false,
      setShowTypeChangeConfirm: () => {},
      onConfirmTypeChange: () => {},
      onCuiLookup: () => {},
      onCuiManual: () => {},
      onDuplicateFieldBlur: dupCheck.checkField,
      duplicateFieldWarnings: dupCheck.warnings,
      duplicateFieldChecking: dupCheck.checking,
    }),
    [hook, isUpdating, dupCheck.checkField, dupCheck.warnings, dupCheck.checking]
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center space-y-2">
          <p className="text-muted-foreground">Clientul nu a fost găsit.</p>
          <button
            type="button"
            onClick={() => navigate('/clienti')}
            className="text-primary hover:text-primary/80 text-sm font-medium"
          >
            Înapoi la Clienți
          </button>
        </div>
      </div>
    );
  }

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

export default CustomerEditPage;
