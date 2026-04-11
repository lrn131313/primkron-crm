import { useCallback, useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { CustomerFormShell } from '@/components/customers/CustomerFormShell';
import { Form } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type CustomerFormContextValue,
  CustomerFormProvider,
} from '@/features/customer-form/context/CustomerFormContext';
import { CustomerFormErrorBoundary } from '@/features/customer-form/components/CustomerFormErrorBoundary';
import { NavigateToCustomerProvider } from '@/features/customer-form/context/NavigateToCustomerContext';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerForm } from '@/hooks/useCustomerForm';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { useDuplicateFieldCheck } from '@/hooks/useDuplicateFieldCheck';
import { logActivity } from '@/lib/activityLogger';

const CustomerEditPage = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;

  const { customers, updateCustomer, isUpdating, isLoading } = useCustomers({ customerId: id });
  const { profile, dealershipId } = useAuth();

  const customer = customers[0] || null;

  const handleSubmit = useCallback(
    async (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => {
      if (!id) return;
      try {
        await updateCustomer({ id, ...data });
        toast.success('Client actualizat cu succes!');

        if (profile) {
          const customerName =
            data.customer_type === 'business'
              ? data.company_name || 'Companie'
              : `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Client necunoscut';
          void logActivity({
            actionType: 'update',
            entityType: 'customer',
            entityId: id,
            customerId: id,
            description: `Client actualizat: ${customerName}`,
          });
        }

        navigate(`/clienti/${id}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Eroare la actualizarea clientului');
        throw error;
      }
    },
    [id, updateCustomer, dealershipId, navigate, profile]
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
