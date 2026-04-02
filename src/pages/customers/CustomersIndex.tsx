import { useQuery } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { CustomersFilters } from '@/components/customers/CustomersFilters';
import { CustomersKpiCards } from '@/components/customers/CustomersKpiCards';
import { CustomersList } from '@/components/customers/CustomersList';
// CustomerFormDialog now used as full page at /customers/new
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
// useTasks removed — task creation navigates to /tasks/new
import type { ContractType } from '@/hooks/useContracts';
// TaskFormDialog removed — using full-page TaskFormPage instead
import {
  CUSTOMER_STATUSES,
  type Customer,
  type CustomersFilters as FiltersType,
  useCustomersPaginated,
} from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';

type ReserveMode = 'reserve' | 'cancel';

const CustomersIndex = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile, dealershipId } = useAuth();
  const [filters, setFilters] = useState<FiltersType>(() => {
    const leadStatusParam = searchParams.get('leadStatus');
    return {
      leadStatus: leadStatusParam ? leadStatusParam.split(',').filter(Boolean) : undefined,
    };
  });
  const _mainRef = useRef<HTMLElement | null>(null);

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
  // Customer form is now a full page at /customers/new
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  // Contract dialog state
  const [isContractDialogOpen, setIsContractDialogOpen] = useState(false);
  const [contractDocumentType, setContractDocumentType] = useState<ContractType | undefined>();
  const [contractCustomerId, setContractCustomerId] = useState<string | undefined>();

  // Task creation now navigates to /tasks/new

  // Car reservation state
  const [reserveDialogOpen, setReserveDialogOpen] = useState(false);
  const [reserveCustomer, setReserveCustomer] = useState<Customer | null>(null);
  const [reserveMode, setReserveMode] = useState<ReserveMode>('reserve');

  // Batch actions
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const {
    data: customers,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    totalCount,
    updateCustomer,
    deleteCustomer,
    isDeleting,
    error,
  } = useCustomersPaginated(filters);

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
      const customer = customers.find((c) => c.id === customerId);
      const oldStatus = customer?.lead_status || 'nou';
      const oldLabel = CUSTOMER_STATUSES.find((s) => s.value === oldStatus)?.label || oldStatus;
      const newLabel = CUSTOMER_STATUSES.find((s) => s.value === status)?.label || status;

      await updateCustomer({ id: customerId, lead_status: status });
      toast.success('Status actualizat!');

      // Log activity
      if (profile) {
        const customerName =
          customer?.customer_type === 'business'
            ? customer?.company_name || 'Companie'
            : `${customer?.first_name || ''} ${customer?.last_name || ''}`.trim();
        void logActivity({
          actionType: 'status_change',
          entityType: 'customer',
          entityId: customerId,
          customerId,
          description: `Status schimbat de la "${oldLabel}" la "${newLabel}"`,
          metadata: { old_status: oldStatus, new_status: status, customer_name: customerName },
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la actualizarea statusului');
    }
  };

  const handleViewCustomer = (customer: Customer) => {
    navigate(`/customers/${customer.id}`);
  };

  const handleEditClick = (customer: Customer) => {
    navigate(`/customers/${customer.id}/edit`);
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
    navigate(`/tasks/new?customer=${customer.id}`);
  };

  // === Export CSV ===
  const handleExport = useCallback(() => {
    const dataToExport =
      selectedCustomerIds.size > 0
        ? customers.filter((c) => selectedCustomerIds.has(c.id))
        : customers;

    if (dataToExport.length === 0) {
      toast.error('Nu sunt clienți de exportat');
      return;
    }

    const statusLabel = (s: string | null) =>
      CUSTOMER_STATUSES.find((st) => st.value === s)?.label || s || '';

    const headers = [
      'Tip',
      'Nume',
      'Prenume',
      'Firma',
      'CNP/CUI',
      'Reg. Comerț',
      'Email',
      'Telefon',
      'Județ',
      'Oraș',
      'Stradă',
      'Nr.',
      'Bloc',
      'Scară',
      'Etaj',
      'Apt.',
      'Cod Poștal',
      'Țară',
      'Serie CI',
      'Nr. CI',
      'Nr. Permis',
      'Data Nașterii',
      'Reprezentant',
      'Funcție Reprezentant',
      'Bancă',
      'IBAN',
      'Plătitor TVA',
      'Status',
      'Sursă Lead',
      'Categorie',
      'GDPR',
      'Data GDPR',
      'Adăugat la',
      'Actualizat la',
      'Ultimul Contact',
    ];

    const escCsv = (v: string | null | undefined | boolean | number) => {
      if (v === null || v === undefined) return '';
      let s = String(v);
      // Prevent CSV injection - prepend single quote for formula characters
      if (/^[=+\-@\t\r]/.test(s)) {
        s = "'" + s;
      }
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = dataToExport.map((c) =>
      [
        c.customer_type === 'business' ? 'Juridic' : 'Fizic',
        c.last_name,
        c.first_name,
        c.company_name,
        c.cnp || c.cui,
        c.reg_commerce,
        c.email,
        c.phone,
        c.county,
        c.city,
        c.street,
        c.street_number,
        c.building,
        c.staircase,
        c.floor,
        c.apartment,
        c.postal_code,
        c.country,
        c.id_series,
        c.id_number,
        c.driving_license_number,
        c.birth_date,
        `${c.representative_first_name || ''} ${c.representative_last_name || ''}`.trim() || null,
        c.representative_position,
        c.bank,
        c.iban,
        c.vat_payer ? 'Da' : 'Nu',
        statusLabel(c.lead_status),
        c.lead_source,
        c.customer_category,
        c.gdpr_consent ? 'Da' : 'Nu',
        c.gdpr_consent_date,
        c.created_at,
        c.updated_at,
        c.last_contact_date,
      ]
        .map(escCsv)
        .join(',')
    );

    const bom = '\uFEFF'; // UTF-8 BOM for Excel
    const csv = `${bom + headers.map(escCsv).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clienti_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success(`${dataToExport.length} clienți exportați`);
  }, [customers, selectedCustomerIds]);

  // === Batch Delete ===
  const handleBatchDelete = async () => {
    const ids = Array.from(selectedCustomerIds);
    setIsBatchDeleting(true);
    let deleted = 0;
    const failedIds: string[] = [];
    for (const id of ids) {
      try {
        await deleteCustomer(id);
        deleted++;
      } catch {
        failedIds.push(id);
      }
    }
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    // Only keep failed items selected
    setSelectedCustomerIds(new Set(failedIds));
    if (deleted > 0) {
      toast.success(`${deleted} clienți șterși`);
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} clienți nu au putut fi șterși`);
    }
  };

  // === Batch Status Change ===
  const handleBatchStatusChange = async (status: string) => {
    const ids = Array.from(selectedCustomerIds);
    let updated = 0;
    const failedIds: string[] = [];
    for (const id of ids) {
      try {
        await updateCustomer({ id, lead_status: status });
        updated++;
      } catch {
        failedIds.push(id);
      }
    }
    // Only keep failed items selected
    setSelectedCustomerIds(new Set(failedIds));
    if (updated > 0) {
      toast.success(
        `${updated} clienți actualizați la „${CUSTOMER_STATUSES.find((s) => s.value === status)?.label || status}"`
      );
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} clienți nu au putut fi actualizați`);
    }
  };

  if (error)
    return (
      <ErrorCard
        message="Nu s-au putut încărca clienții."
        onRetry={() => window.location.reload()}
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
        <Button size="sm" onClick={() => navigate('/customers/new')}>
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
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedCustomerIds(new Set())}
      />

      {/* List */}
      <CustomersList
        customers={customers}
        isLoading={isLoading}
        onView={handleViewCustomer}
        onEdit={handleEditClick}
        onDelete={handleDeleteClick}
        onCreateDocument={handleCreateDocument}
        onReserveCar={handleReserveCar}
        onCancelReservation={handleCancelReservation}
        reservedCarsByCustomer={reservedCarsByCustomer}
        onCreateTask={handleCreateTask}
        onStatusChange={(customer, status) => handleStatusChange(customer.id, status)}
        onAdd={() => navigate('/customers/new')}
        selectedIds={selectedCustomerIds}
        onSelectionChange={setSelectedCustomerIds}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onBatchExport={handleExport}
      />

      {/* Load more */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={loadMore} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Se încarcă...
              </>
            ) : (
              'Încarcă mai multe'
            )}
          </Button>
        </div>
      )}

      {/* Total count indicator */}
      {totalCount !== null && customers.length > 0 && (
        <p className="text-xs text-muted-foreground text-center">
          {customers.length} din {totalCount} clienți
        </p>
      )}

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
