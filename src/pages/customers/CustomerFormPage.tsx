import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog';
import { useAuth } from '@/hooks/useAuth';
import { type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { logActivity } from '@/lib/activityLogger';

const CustomerFormPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || 'main';
  const handleTabChange = (tab: string) => {
    setSearchParams(
      (prev) => {
        prev.set('tab', tab);
        return prev;
      },
      { replace: true }
    );
  };
  useEffect(() => {
    if (!searchParams.get('tab')) {
      setSearchParams(
        (prev) => {
          prev.set('tab', 'main');
          return prev;
        },
        { replace: true }
      );
    }
    // Only on mount — setSearchParams is stable, searchParams check is intentional
  }, [searchParams, setSearchParams]);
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

      navigate('/customers');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la adăugarea clientului');
      throw error;
    }
  };

  return (
    <CustomerFormDialog
      open={true}
      onOpenChange={(open) => {
        if (!open) navigate('/customers');
      }}
      customer={null}
      onSubmit={handleSubmit}
      isSubmitting={isAdding}
      mode="page"
      defaultTab={defaultTab}
      onTabChange={handleTabChange}
    />
  );
};

export default CustomerFormPage;
