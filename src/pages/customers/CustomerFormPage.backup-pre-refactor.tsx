import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog';
import { useAuth } from '@/hooks/useAuth';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { logActivity } from '@/lib/activityLogger';

const CustomerFormPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;
  const defaultType = (searchParams.get('type') as 'individual' | 'business') || undefined;

  const handleTabChange = (tab: string) => {
    if (!tab) {
      setSearchParams(
        (prev) => {
          prev.delete('tab');
          return prev;
        },
        { replace: true }
      );
      return;
    }
    setSearchParams(
      (prev) => {
        prev.set('tab', tab);
        return prev;
      },
      { replace: true }
    );
  };

  const handleTypeChange = (type: string) => {
    if (!type) {
      // Type cleared (e.g. "Schimbă tipul") — clean URL completely
      setSearchParams(new URLSearchParams(), { replace: true });
      return;
    }
    setSearchParams(
      (prev) => {
        prev.set('type', type);
        // Don't auto-add tab — let the component decide (CUI lookup has no tab)
        return prev;
      },
      { replace: true }
    );
  };

  const { addCustomer, isAdding } = useCustomers();
  const { profile, dealershipId } = useAuth();

  const handleSubmit = async (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => {
    try {
      const newCustomer = await addCustomer(data);
      toast.success('Client adăugat cu succes!');

      // Log activity
      if (dealershipId && profile?.id) {
        const customerName =
          data.customer_type === 'business'
            ? data.company_name || 'Companie'
            : `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Client necunoscut';
        void logActivity({
          dealershipId,
          userId: profile.id,
          userName: profile.full_name || '',
          actionType: 'create',
          entityType: 'customer',
          entityId: newCustomer?.id,
          customerId: newCustomer?.id,
          description: `Client adăugat: ${customerName}`,
        });
      }

      navigate(newCustomer?.id ? `/customers/${newCustomer.id}` : '/customers');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la adăugarea clientului');
      throw error;
    }
  };

  return (
    <CustomerFormDialog
      open={true}
      onOpenChange={(open) => {
        // Only navigate on close if we're still on /customers/new (not already redirected after submit)
        if (!open && window.location.pathname === '/customers/new') navigate('/customers');
      }}
      customer={null}
      onSubmit={handleSubmit}
      isSubmitting={isAdding}
      mode="page"
      defaultTab={defaultTab}
      defaultType={defaultType}
      onTabChange={handleTabChange}
      onTypeChange={handleTypeChange}
    />
  );
};

export default CustomerFormPage;
