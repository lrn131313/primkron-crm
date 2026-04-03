import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractDetailsSheet } from '@/components/contracts/ContractDetailsSheet';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { ContractKPICards } from '@/components/contracts/ContractKPICards';
import { ContractsFilters } from '@/components/contracts/ContractsFilters';
import { ContractsList } from '@/components/contracts/ContractsList';
import { Button } from '@/components/ui/button';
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
import { ErrorCard } from '@/components/ui/error-card';
import {
  CONTRACT_STATUSES,
  type Contract,
  type ContractFilters,
  type ContractStatus,
  getContractTypeInfo,
  useContracts,
  useDeleteContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import { exportToCSV } from '@/lib/reportExport';
import { Plus } from 'lucide-react';

export default function DocumentsListPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<ContractFilters>({});
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [contractToDelete, setContractToDelete] = useState<Contract | null>(null);
  const [editContract, setEditContract] = useState<Contract | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedContractIds, setSelectedContractIds] = useState<Set<string>>(new Set());
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const { data: contracts = [], isLoading, isError } = useContracts(filters);
  const deleteContract = useDeleteContract();
  const updateContract = useUpdateContract();

  // Client-side search to match customer name, car make/model, and contract number
  // Diacritic-insensitive: "skoda" finds "Škoda", "stefan" finds "Ștefan"
  const filteredContracts = useMemo(() => {
    if (!filters.search) return contracts;
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const term = normalize(filters.search);
    return contracts.filter((c) => {
      if (c.contract_number && normalize(c.contract_number).includes(term)) return true;
      if (c.document_number && normalize(c.document_number).includes(term)) return true;
      if (c.customer) {
        const name =
          c.customer.customer_type === 'business'
            ? c.customer.company_name || ''
            : `${c.customer.first_name || ''} ${c.customer.last_name || ''}`;
        if (normalize(name).includes(term)) return true;
      }
      if (c.car) {
        const car = `${c.car.make} ${c.car.model} ${c.car.year} ${c.car.vin || ''} ${c.car.stock_number || ''}`;
        if (normalize(car).includes(term)) return true;
      }
      return false;
    });
  }, [contracts, filters.search]);

  const handleView = (contract: Contract) => {
    navigate(`/documente/${contract.id}`);
  };

  const handleAdd = () => {
    navigate('/documente/generator');
  };

  const handleDetails = (contract: Contract) => {
    setSelectedContract(contract);
    setIsDetailsOpen(true);
  };

  const handleEdit = (contract: Contract) => {
    setEditContract(contract);
    setIsEditOpen(true);
    setIsDetailsOpen(false);
  };

  const handleDelete = (contract: Contract) => {
    setContractToDelete(contract);
  };

  const handleStatusChange = (contract: Contract, status: ContractStatus) => {
    updateContract.mutate({ id: contract.id, status });
  };

  const confirmDelete = async () => {
    if (contractToDelete) {
      try {
        await deleteContract.mutateAsync(contractToDelete.id);
        setContractToDelete(null);
        setIsDetailsOpen(false);
      } catch {
        // Error handled by mutation onError
      }
    }
  };

  // === Export CSV ===
  const handleExport = useCallback(() => {
    const dataToExport =
      selectedContractIds.size > 0
        ? filteredContracts.filter((c) => selectedContractIds.has(c.id))
        : filteredContracts;

    if (dataToExport.length === 0) {
      toast.error('Nu sunt documente de exportat');
      return;
    }

    const statusLabel = (s: ContractStatus) =>
      CONTRACT_STATUSES.find((st) => st.value === s)?.label || s || '';

    const getCustomerName = (c: Contract): string => {
      if (!c.customer) return '';
      if (c.customer.customer_type === 'business') return c.customer.company_name || '';
      return `${c.customer.first_name || ''} ${c.customer.last_name || ''}`.trim();
    };

    const getCarLabel = (c: Contract): string => {
      if (!c.car) return '';
      return `${c.car.make} ${c.car.model} (${c.car.year})`;
    };

    exportToCSV(
      dataToExport,
      [
        { header: 'Nr. Contract', accessor: (c) => c.contract_number || '' },
        { header: 'Client', accessor: (c) => getCustomerName(c) },
        { header: 'Ma\u0219in\u0103', accessor: (c) => getCarLabel(c) },
        { header: 'Status', accessor: (c) => statusLabel(c.status) },
        { header: 'Tip', accessor: (c) => getContractTypeInfo(c.document_type).label },
        { header: 'Valoare', accessor: (c) => c.sale_price || 0 },
        {
          header: 'Data',
          accessor: (c) => (c.created_at ? new Date(c.created_at).toLocaleDateString('ro-RO') : ''),
        },
      ],
      `documente_${new Date().toISOString().slice(0, 10)}`
    );

    toast.success(`${dataToExport.length} documente exportate`);
  }, [filteredContracts, selectedContractIds]);

  // === Batch Delete ===
  const handleBatchDelete = async () => {
    const ids = Array.from(selectedContractIds);
    setIsBatchDeleting(true);
    let deleted = 0;
    for (const id of ids) {
      try {
        await deleteContract.mutateAsync(id);
        deleted++;
      } catch {
        /* continue */
      }
    }
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    setSelectedContractIds(new Set());
    toast.success(`${deleted} documente \u0219terse`);
  };

  // === Batch Status Change ===
  const handleBatchStatusChange = async (status: string) => {
    const ids = Array.from(selectedContractIds);
    let updated = 0;
    for (const id of ids) {
      try {
        await updateContract.mutateAsync({ id, status: status as ContractStatus });
        updated++;
      } catch {
        /* continue */
      }
    }
    const label = CONTRACT_STATUSES.find((s) => s.value === status)?.label || status;
    toast.success(`${updated} documente actualizate la \u201e${label}\u201d`);
  };

  if (isError)
    return (
      <ErrorCard
        message="Nu s-au putut \u00eenc\u0103rca documentele."
        onRetry={() => window.location.reload()}
      />
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Documente</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează documentele de vânzare, contractele și actele aferente.
          </p>
        </div>
        <Button size="sm" onClick={handleAdd}>
          <Plus className="mr-2 h-4 w-4" />
          Adaugă Document
        </Button>
      </div>

      {/* KPI Cards */}
      <ContractKPICards contracts={filteredContracts} />

      {/* Filters */}
      <ContractsFilters
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExport}
        selectedCount={selectedContractIds.size}
        onBatchExport={handleExport}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedContractIds(new Set())}
      />

      {/* Contracts List */}
      <ContractsList
        contracts={filteredContracts}
        isLoading={isLoading}
        onView={handleView}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onDetails={handleDetails}
        onAdd={handleAdd}
        onStatusChange={handleStatusChange}
        selectedIds={selectedContractIds}
        onSelectionChange={setSelectedContractIds}
      />

      {/* Edit Dialog */}
      <ContractFormDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        contract={editContract}
        mode="edit"
      />

      {/* Details Sheet */}
      <ContractDetailsSheet
        contract={selectedContract}
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!contractToDelete} onOpenChange={() => setContractToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>\u0218terge documentul?</AlertDialogTitle>
            <AlertDialogDescription>
              E\u0219ti sigur c\u0103 vrei s\u0103 \u0219tergi documentul{' '}
              {contractToDelete?.contract_number}? Aceast\u0103 ac\u021biune nu poate fi
              anulat\u0103.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuleaz\u0103</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteContract.isPending}
            >
              {deleteContract.isPending ? 'Se \u0219terge...' : '\u0218terge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare \u0219tergere \u00een mas\u0103</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur dori\u021bi s\u0103 \u0219terge\u021bi{' '}
              <strong>{selectedContractIds.size} documente</strong>? Aceast\u0103 ac\u021biune nu
              poate fi anulat\u0103.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuleaz\u0103</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleBatchDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isBatchDeleting}
            >
              {isBatchDeleting
                ? 'Se \u0219terg...'
                : `\u0218terge ${selectedContractIds.size} documente`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
