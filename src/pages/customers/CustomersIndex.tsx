import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { CustomersFilters } from '@/components/customers/CustomersFilters';
import { CustomersKpiCards } from '@/components/customers/CustomersKpiCards';
import { CustomersList } from '@/components/customers/CustomersList';
import { ReserveCarDialog } from '@/components/customers/ReserveCarDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ErrorCard } from '@/components/ui/error-card';
import { useAuth } from '@/hooks/useAuth';
import type { ContractType } from '@/hooks/useContracts';
import { useCustomerBatchOps } from '@/hooks/useCustomerBatchOps';
import {
  type Customer,
  type CustomersFilters as FiltersType,
  useCustomersPaginated,
} from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { downloadCustomersCsv } from '@/lib/exportCustomersCsv';
import { queryKeys } from '@/lib/queryKeys';

type ReserveMode = 'reserve' | 'cancel';

const CustomersIndex = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { dealershipId } = useAuth();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<FiltersType>(() => {
    const leadStatusParam = searchParams.get('leadStatus');
    return {
      leadStatus: leadStatusParam ? leadStatusParam.split(',').filter(Boolean) : undefined,
    };
  });

  useEffect(() => {
    const leadStatusParam = searchParams.get('leadStatus');
    const nextLeadStatus = leadStatusParam ? leadStatusParam.split(',').filter(Boolean) : undefined;
    setFilters((prev) => {
      const prevLeadStatus = prev.leadStatus?.join(',') || '';
      const nextLeadStatusKey = nextLeadStatus?.join(',') || '';
      if (prevLeadStatus === nextLeadStatusKey) {
        return prev;
      }
      return {
        ...prev,
        leadStatus: nextLeadStatus,
      };
    });
  }, [searchParams]);

  const handleFiltersChange = useCallback((newFilters: FiltersType) => {
    setFilters(newFilters);
  }, []);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  // Customer form is now a full page at /clienti/nou
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  // Contract dialog state
  const [isContractDialogOpen, setIsContractDialogOpen] = useState(false);
  const [contractDocumentType, setContractDocumentType] = useState<ContractType | undefined>();
  const [contractCustomerId, setContractCustomerId] = useState<string | undefined>();

  // Task creation now navigates to /sarcini/nou

  // Car reservation state
  const [reserveDialogOpen, setReserveDialogOpen] = useState(false);
  const [reserveCustomer, setReserveCustomer] = useState<Customer | null>(null);
  const [reserveMode, setReserveMode] = useState<ReserveMode>('reserve');

  // Batch actions
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const {
    data: customers,
    isLoading,
    hasMore,
    loadMore,
    isFetchingNextPage,
    updateCustomer,
    deleteCustomer,
    isDeleting,
    error,
  } = useCustomersPaginated(filters);

  const { batchDelete, batchStatusChange, isBatchDeleting } = useCustomerBatchOps({
    selectedIds: selectedCustomerIds,
    setSelectedIds: setSelectedCustomerIds,
    deleteCustomer,
    updateCustomer,
  });

  // Clear selection when filters change
  useEffect(() => {
    setSelectedCustomerIds(new Set());
  }, [filters]);

  // Fetch reserved cars to know which customers have active reservations
  const { data: reservedCars = [] } = useQuery({
    queryKey: ['reserved-cars-lookup', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data } = await supabase
        .from('cars')
        .select('id, make, model, year, sold_to')
        .eq('dealership_id', dealershipId)
        .eq('status', 'reserved')
        .not('sold_to', 'is', null);
      return data || [];
    },
    enabled: !!dealershipId,
  });

  const reservedCarsByCustomer = useMemo(() => {
    const map = new Map<string, { id: string; make: string; model: string; year: number }>();
    for (const car of reservedCars) {
      if (car.sold_to)
        map.set(car.sold_to, { id: car.id, make: car.make, model: car.model, year: car.year });
    }
    return map;
  }, [reservedCars]);

  const handleDeleteCustomer = async () => {
    if (!customerToDelete) return;
    try {
      await deleteCustomer(customerToDelete.id);
      toast.success('Client șters cu succes!');
      setCustomerToDelete(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la ștergerea clientului');
    }
  };

  const handleStatusChange = async (customerId: string, status: string) => {
    try {
      await updateCustomer({ id: customerId, lead_status: status });
      toast.success('Status actualizat!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la actualizarea statusului');
    }
  };

  const handleViewCustomer = (customer: Customer) => {
    navigate(`/clienti/${customer.id}`);
  };

  const handleEditClick = (customer: Customer) => {
    navigate(`/clienti/${customer.id}/editare`);
  };

  const handleDeleteClick = (customer: Customer) => {
    setCustomerToDelete(customer);
  };

  // Action handler for document creation
  const handleCreateDocument = (customer: Customer) => {
    setContractDocumentType(undefined);
    setContractCustomerId(customer.id);
    setIsContractDialogOpen(true);
  };

  const handleReserveCar = (customer: Customer) => {
    setReserveCustomer(customer);
    setReserveMode('reserve');
    setReserveDialogOpen(true);
  };

  const handleCancelReservation = (customer: Customer) => {
    setReserveCustomer(customer);
    setReserveMode('cancel');
    setReserveDialogOpen(true);
  };

  const handleCreateTask = (customer: Customer) => {
    navigate(`/sarcini/nou?customer=${customer.id}`);
  };

  // Export — picks selection when present, otherwise whole visible list.
  const handleExport = useCallback(() => {
    const dataToExport =
      selectedCustomerIds.size > 0
        ? customers.filter((c) => selectedCustomerIds.has(c.id))
        : customers;
    const n = downloadCustomersCsv(dataToExport);
    if (n === 0) {
      toast.error('Nu sunt clienți de exportat');
      return;
    }
    toast.success(`${n} clienți exportați`);
  }, [customers, selectedCustomerIds]);

  const handleBatchDelete = async () => {
    await batchDelete();
    setShowBatchDeleteConfirm(false);
  };

  if (error)
    return (
      <ErrorCard
        message="Nu s-au putut încărca clienții."
        onRetry={() => queryClient.invalidateQueries({ queryKey: queryKeys.customers })}
      />
    );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Clienți</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează clienții și lead-urile dealership-ului.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/clienti/nou')}>
          <Plus className="h-4 w-4 mr-2" />
          Adaugă Client
        </Button>
      </div>

      {/* KPI Cards */}
      <CustomersKpiCards />

      {/* Filters */}
      <CustomersFilters
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onExport={handleExport}
        selectedCount={selectedCustomerIds.size}
        onBatchExport={handleExport}
        onBatchStatusChange={batchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedCustomerIds(new Set())}
      />

      {/* List */}
      <CustomersList
        customers={customers}
        isLoading={isLoading}
        hasMore={hasMore}
        onLoadMore={loadMore}
        isFetchingNextPage={isFetchingNextPage}
        onView={handleViewCustomer}
        onEdit={handleEditClick}
        onDelete={handleDeleteClick}
        onCreateDocument={handleCreateDocument}
        onReserveCar={handleReserveCar}
        onCancelReservation={handleCancelReservation}
        reservedCarsByCustomer={reservedCarsByCustomer}
        onCreateTask={handleCreateTask}
        onStatusChange={(customer, status) => handleStatusChange(customer.id, status)}
        onAdd={() => navigate('/clienti/nou')}
        selectedIds={selectedCustomerIds}
        onSelectionChange={setSelectedCustomerIds}
        onBatchStatusChange={batchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onBatchExport={handleExport}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!customerToDelete} onOpenChange={() => setCustomerToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți clientul{' '}
              <strong>
                {customerToDelete?.customer_type === 'business'
                  ? customerToDelete?.company_name
                  : `${customerToDelete?.first_name} ${customerToDelete?.last_name}`}
              </strong>
              ? Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteCustomer();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
            >
              {isDeleting ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți <strong>{selectedCustomerIds.size} clienți</strong>? Această
              acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleBatchDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isBatchDeleting}
            >
              {isBatchDeleting ? 'Se șterg...' : `Șterge ${selectedCustomerIds.size} clienți`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Contract Form Dialog */}
      <ContractFormDialog
        open={isContractDialogOpen}
        onOpenChange={(open) => {
          setIsContractDialogOpen(open);
          if (!open) {
            setContractDocumentType(undefined);
            setContractCustomerId(undefined);
          }
        }}
        defaultDocumentType={contractDocumentType}
        defaultCustomerId={contractCustomerId}
      />

      {/* Reserve Car Dialog */}
      <ReserveCarDialog
        open={reserveDialogOpen}
        onOpenChange={setReserveDialogOpen}
        customer={reserveCustomer}
        mode={reserveMode}
      />
    </div>
  );
};

export default CustomersIndex;
