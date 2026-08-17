import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractAnnexesDeleteNotice } from '@/components/contracts/ContractAnnexesDeleteNotice';
import { ContractKPICards } from '@/components/contracts/ContractKPICards';
import { ContractsFilters } from '@/components/contracts/ContractsFilters';
import { ContractsList } from '@/components/contracts/ContractsList';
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
import { useContractBatchOps } from '@/hooks/useContractBatchOps';
import {
  type Contract,
  type ContractFilters,
  type ContractStatus,
  useContractAnnexes,
  useContracts,
  useDeleteContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import { useDeCeRamaneDocumentul } from '@/hooks/useDeCeRamaneDocumentul';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';
import { downloadContractsCsv } from '@/lib/exportContractsCsv';
import { ceSeIntamplaLaStergere } from '@/lib/stergere/ceSeIntampla';

export default function DocumentsIndex() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<ContractFilters>({});
  const [contractToDelete, setContractToDelete] = useState<Contract | null>(null);
  const [selectedContractIds, setSelectedContractIds] = useState<Set<string>>(new Set());
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  // Ce se DESENEAZĂ în fereastra de ștergere vine de aici, nu din
  // `contractToDelete`. Măsurat în browser pe 17 aug 2026: la închidere ținta se
  // golește, dar fereastra mai stă ~150 ms pe ecran cât ține animația — și în
  // milisecundele alea se re-desena cu ținta goală, adică sărea de pe
  // „Documentul e semnat" pe „Șterge documentul ?", fără număr, cu butonul roșu
  // viu. Ce se EXECUTĂ rămâne pe ținta vie. Vezi `useTintaFerestrei`.
  const tintaDesenata = useTintaFerestrei(contractToDelete);

  const { data: contracts = [], isLoading, isError } = useContracts(filters);
  const deleteContract = useDeleteContract();
  const updateContract = useUpdateContract();
  // Anexele arătate în fereastra de ștergere. Tot pe ținta desenată: altfel
  // lista dispare în timpul animației și fereastra se prăbușește în ea însăși.
  const { data: deleteTargetAnnexes = [] } = useContractAnnexes(tintaDesenata?.id ?? '');

  // Diacritic-insensitive client-side search across customer + car + contract number
  const filteredContracts = useMemo(() => {
    if (!filters.search) return contracts;
    const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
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

  // Reset selection when filters change
  useEffect(() => {
    setSelectedContractIds(new Set());
  }, [filters]);

  const { batchDelete, isBatchDeleting } = useContractBatchOps({
    selectedIds: selectedContractIds,
    setSelectedIds: setSelectedContractIds,
    deleteContract: (id) => deleteContract.mutateAsync(id),
    updateContract: ({ id, status }) =>
      updateContract.mutateAsync({ id, status: status as ContractStatus }),
  });

  const handleView = (contract: Contract) => {
    navigate(`/documente/${contract.id}`);
  };

  const handleAdd = () => {
    navigate('/documente/nou');
  };

  const handleEdit = (contract: Contract) => {
    navigate(`/documente/${contract.id}/editare`);
  };

  const handleDelete = (contract: Contract) => {
    setContractToDelete(contract);
  };

  const handleStatusChange = async (contract: Contract, status: ContractStatus) => {
    try {
      // Codex audit: optimistic-lock guard against stale-tab races.
      await updateContract.mutateAsync({
        id: contract.id,
        status,
        expected_status: contract.status,
      });
      toast.success('Status actualizat!');
    } catch {
      // mutation onError already toasts the error
    }
  };

  const confirmDelete = async () => {
    if (!contractToDelete) return;
    try {
      await deleteContract.mutateAsync(contractToDelete.id);
      setContractToDelete(null);
    } catch {
      // error already toasted by mutation
    }
  };

  const handleExport = useCallback(() => {
    const dataToExport =
      selectedContractIds.size > 0
        ? filteredContracts.filter((c) => selectedContractIds.has(c.id))
        : filteredContracts;
    const n = downloadContractsCsv(dataToExport);
    if (n === 0) {
      toast.error('Nu sunt documente de exportat');
      return;
    }
    toast.success(`${n} documente exportate`);
  }, [filteredContracts, selectedContractIds]);

  const handleBatchDelete = async () => {
    await batchDelete();
    setShowBatchDeleteConfirm(false);
  };

  // 🟥 Aici stătea a doua copie a regulii: `status === 'signed'`. Baza are DOUĂ
  // motive, iar al doilea — „a fost semnat, apoi anulat" — nu se vede în
  // `status`. Deci pe un document anulat-după-semnare fereastra promitea
  // ștergerea și abia butonul roșu spunea „nu" (dovedit pe `CC-2026-0021`).
  // Acum ecranul întreabă baza; textele sunt ale ei, deci nu se pot contrazice.
  const { data: motivulCareTine, isPending: seVerificaDaca } = useDeCeRamaneDocumentul(
    tintaDesenata?.id
  );
  const documentulRamane = !!motivulCareTine;

  if (isError)
    return (
      <ErrorCard
        message="Nu s-au putut încărca documentele."
        onRetry={() => window.location.reload()}
      />
    );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Documente</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează documentele de vânzare, contractele și actele aferente.
          </p>
        </div>
        <Button size="sm" onClick={handleAdd}>
          <Plus className="h-4 w-4 mr-2" />
          Adaugă Document
        </Button>
      </div>

      {/* KPI Cards */}
      <ContractKPICards contracts={filteredContracts} />

      {/* Filters */}
      {/* Codex audit follow-up (Fix I): bulk status change is intentionally
          NOT wired here. Each contract has its own current status, so a
          single target ("Trimis") would be legal for some rows and
          forbidden for others. Forcing per-row status changes via the row
          dropdown — which already filters to legal transitions — is safer. */}
      <ContractsFilters
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExport}
        selectedCount={selectedContractIds.size}
        onBatchExport={handleExport}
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
        onAdd={handleAdd}
        onStatusChange={handleStatusChange}
        selectedIds={selectedContractIds}
        onSelectionChange={setSelectedContractIds}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!contractToDelete} onOpenChange={() => setContractToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {seVerificaDaca
                ? 'Se verifică...'
                : documentulRamane
                  ? 'Documentul rămâne'
                  : 'Șterge documentul?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {seVerificaDaca ? (
                <>Întreb baza dacă documentul poate pleca.</>
              ) : documentulRamane ? (
                <>
                  {motivulCareTine?.mesaj}
                  {motivulCareTine?.indiciu ? (
                    <>
                      <br />
                      <br />
                      {motivulCareTine.indiciu}
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  Ștergi documentul <strong>{tintaDesenata?.contract_number}</strong>?{' '}
                  {ceSeIntamplaLaStergere('document')}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {/* 🟥 Cheia străină a trecut pe CASCADE pe 17 aug 2026: anexele NU mai
              supraviețuiesc, pleacă odată cu documentul. Baza refuză oricum o
              anexă fără părinte (`contracts_anexa_cere_parinte`), deci ștergerea
              adevărată pica exact acolo. Cutia e roșie, nu galbenă. */}
          {seVerificaDaca || documentulRamane ? null : (
            <ContractAnnexesDeleteNotice annexes={deleteTargetAnnexes} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>
              {seVerificaDaca || documentulRamane ? 'Închide' : 'Anulează'}
            </AlertDialogCancel>
            {seVerificaDaca ? null : documentulRamane ? (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  const id = contractToDelete?.id;
                  setContractToDelete(null);
                  if (id) navigate(`/documente/${id}`);
                }}
              >
                Deschide documentul
              </AlertDialogAction>
            ) : (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  confirmDelete();
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={deleteContract.isPending}
              >
                {deleteContract.isPending ? 'Se șterge...' : 'Șterge'}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Ștergi <strong>{selectedContractIds.size} documente</strong>?{' '}
              {ceSeIntamplaLaStergere('document', selectedContractIds.size)} Documentele semnate din
              selecție nu se șterg — ele se anulează, de pe pagina fiecăruia.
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
              {isBatchDeleting ? 'Se șterg...' : `Șterge ${selectedContractIds.size} documente`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
