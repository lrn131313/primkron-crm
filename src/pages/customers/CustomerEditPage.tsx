import { useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CustomerFormContent } from '@/components/customers/CustomerFormContent';
import { CustomerFormShell } from '@/components/customers/CustomerFormShell';
import { Form } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerForm } from '@/hooks/useCustomerForm';
import { useDuplicateFieldCheck } from '@/hooks/useDuplicateFieldCheck';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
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

  const hook = useCustomerForm({
    customer,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    isEditMode: true,
    onTabChangeExternal: syncTabToUrl,
    onNavigateToDuplicate: (cid) => navigate(`/clienti/${cid}`),
  });

  const dupCheck = useDuplicateFieldCheck({
    customerType: hook.customerType,
    excludeId: customer?.id,
  });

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
    <CustomerFormShell
      customer={customer}
      customerType={hook.customerType}
      activeTab={hook.activeTab}
      isSubmitting={isUpdating}
      onClose={() => hook.handleOpenChange(false)}
      onContinue={hook.handleContinue}
      onBack={hook.handleBack}
      onSubmit={() => hook.form.handleSubmit(hook.handleFormSubmit)()}
      // No pre-step for edit
      typeStep="form"
      preStepChoice={null}
      onTypeSelect={() => {}}
      // No type change for edit
      showTypeChangeConfirm={false}
      setShowTypeChangeConfirm={() => {}}
      onConfirmTypeChange={() => {}}
      // No CUI lookup for edit
      cuiPhase="form"
      cuiInput=""
      setCuiInput={() => {}}
      cuiCheckStatus="idle"
      onCuiLookup={() => {}}
      onCuiManual={() => {}}
      // Close
      showCloseConfirm={hook.showCloseConfirm}
      setShowCloseConfirm={hook.setShowCloseConfirm}
      onConfirmClose={hook.confirmClose}
      // Duplicate
      showDuplicateConfirm={hook.showDuplicateConfirm}
      setShowDuplicateConfirm={hook.setShowDuplicateConfirm}
      duplicateMatches={hook.duplicateMatches}
      duplicateResolveRef={hook.duplicateResolveRef}
      onNavigateToDuplicate={(id) => navigate(`/clienti/${id}`)}
    >
      <Form {...hook.form}>
        <CustomerFormContent
          form={hook.form}
          customer={customer}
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
          onNavigateToDuplicate={(cid) => navigate(`/clienti/${cid}`)}
        />
      </Form>
    </CustomerFormShell>
  );
};

export default CustomerEditPage;
