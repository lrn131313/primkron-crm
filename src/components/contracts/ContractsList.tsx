import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileOutput,
  FileText,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  CONTRACT_STATUSES,
  type Contract,
  type ContractStatus,
  EDITOR_ONLY_TRANSITION_HINT,
  getContractTypeInfo,
  isDocumentDataEditable,
  isEditorOnlyTransition,
  isValidStatusTransition,
} from '@/hooks/useContracts';
import { useContractPdfDownload, useServerPdfGenerate } from '@/hooks/useServerPdf';
import { paymentMethodLabel } from '@/lib/paymentMethods';
import { cn, safeFormatDate } from '@/lib/utils';
import { ContractStatusBadge } from './ContractStatusBadge';
import { ContractTypeBadge } from './ContractTypeBadge';

const ITEMS_PER_PAGE = 20;
/*
 * Aici era un `formatCurrency` local cu `currency: 'EUR'` fix. Unitatea era
 * CORECTĂ, dar scris de mână ocolea comutatorul de monedă: pe același ecran,
 * unele sume se converteau la apăsarea „RON" și astea rămâneau în euro, fără
 * nimic care s-o spună. Consumatorii folosesc acum `useCurrencyFormat(v, 'EUR')`.
 */

const contractStatusTriggerClass = (status: ContractStatus) => {
  switch (status) {
    case 'draft':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    case 'generated':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'signed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
  }
};

interface ContractsListProps {
  contracts: Contract[];
  isLoading: boolean;
  onView: (contract: Contract) => void;
  onEdit: (contract: Contract) => void;
  onDelete: (contract: Contract) => void;
  onDetails?: (contract: Contract) => void;
  onAdd?: () => void;
  onStatusChange?: (contract: Contract, status: ContractStatus) => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
}

const getCustomerName = (contract: Contract): string => {
  if (!contract.customer) return '—';
  if (contract.customer.customer_type === 'business') {
    return contract.customer.company_name || '—';
  }
  return `${contract.customer.first_name || ''} ${contract.customer.last_name || ''}`.trim() || '—';
};

const getCarLabel = (contract: Contract): string => {
  if (!contract.car) return '—';
  return `${contract.car.make} ${contract.car.model} (${contract.car.year})`;
};

/**
 * Starea unei opţiuni de status într-un selector din listă. Două motive de
 * blocare, ambele explicite: tranziţia e invalidă în maşina de stări, sau e una
 * pe care doar editorul o poate face. Calculat aici o dată fiindcă lista îl
 * foloseşte în patru locuri — (card + tabel) × (Select + submeniu) — iar patru
 * copii ale aceleiaşi condiţii sunt exact felul în care se strecoară diferenţele.
 */
const statusOptionState = (
  current: ContractStatus,
  target: ContractStatus
): { disabled: boolean; hint?: string } => {
  if (target === current) return { disabled: false };
  if (isEditorOnlyTransition(current, target)) {
    return { disabled: true, hint: EDITOR_ONLY_TRANSITION_HINT };
  }
  return { disabled: !isValidStatusTransition(current, target) };
};

export const ContractsList = ({
  contracts,
  isLoading,
  onView,
  onEdit,
  onDelete,
  onDetails,
  onAdd,
  onStatusChange,
  selectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
}: ContractsListProps) => {
  const fmt = useCurrencyFormat();
  const [currentPage, setCurrentPage] = useState(1);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const pdfGenerator = useServerPdfGenerate();
  // pdf_url is a storage PATH into the private contract-files bucket — Vezi /
  // Descarcă go through the signed-URL hook, never a raw <a href={path}>.
  const pdfDownload = useContractPdfDownload();

  const handleOpenPdf = (e: MouseEvent, contract: Contract, inline: boolean) => {
    e.stopPropagation();
    pdfDownload.mutate({ contract, disposition: inline ? 'inline' : 'attachment' });
  };

  const totalPages = Math.max(1, Math.ceil(contracts.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedContracts = contracts.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  const pageIds = new Set(paginatedContracts.map((contract) => contract.id));
  const allPageSelected =
    paginatedContracts.length > 0 &&
    paginatedContracts.every((contract) => selectedIds.has(contract.id));
  const someSelected = selectedIds.size > 0;

  const goToPage = (nextPage: number) => {
    setCurrentPage(nextPage);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };

  const toggleAll = () => {
    if (allPageSelected) {
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
      return;
    }

    onSelectionChange(
      new Set([...selectedIds, ...paginatedContracts.map((contract) => contract.id)])
    );
  };

  const handleGeneratePdf = (e: MouseEvent, contract: Contract) => {
    e.stopPropagation();
    setGeneratingId(contract.id);
    pdfGenerator.mutate(
      { entityType: 'contract', entityId: contract.id, documentType: contract.document_type },
      { onSettled: () => setGeneratingId(null) }
    );
  };

  const isGenerating = (contractId: string) =>
    pdfGenerator.isPending && generatingId === contractId;

  if (!isLoading && contracts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <FileText className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există documente</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Adaugă primul document pentru a începe.
        </p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă document
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <div className="grid gap-3 lg:hidden">
        {paginatedContracts.map((contract) => (
          <Card
            key={contract.id}
            className={cn('p-4', selectedIds.has(contract.id) && 'ring-2 ring-primary')}
          >
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(contract.id)}
                onCheckedChange={() => toggleSelect(contract.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    className="font-medium truncate hover:underline text-left w-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(contract);
                    }}
                  >
                    {contract.contract_number}
                  </button>
                  <ContractTypeBadge type={contract.document_type} />
                </div>
                <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                  <span className="truncate">{getCustomerName(contract)}</span>
                  <span className="truncate">{getCarLabel(contract)}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  {contract.sale_price > 0 && (
                    <span className="font-medium">{fmt(contract.sale_price, 'EUR')}</span>
                  )}
                  {contract.payment_method && (
                    <span className="text-muted-foreground">
                      • {paymentMethodLabel(contract.payment_method)}
                    </span>
                  )}
                </div>
                {/* Agentul de pe DOSAR, nu cine a tastat. 43 din 84 de
                    documente n-au niciunul — se scrie pe faţă, altfel omul
                    n-ar înţelege de ce nu apar sub niciun nume la filtrare. */}
                <span className="text-xs text-muted-foreground">
                  {contract.agent?.full_name ? `Agent: ${contract.agent.full_name}` : 'Fără agent'}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {onStatusChange ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={contract.status}
                        onValueChange={(val) => onStatusChange(contract, val as ContractStatus)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                            contractStatusTriggerClass(contract.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CONTRACT_STATUSES.map((o) => {
                            const state = statusOptionState(contract.status, o.value);
                            return (
                              <SelectItem key={o.value} value={o.value} disabled={state.disabled}>
                                {o.label}
                                {state.hint && (
                                  <span className="block text-xs text-muted-foreground">
                                    {state.hint}
                                  </span>
                                )}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <ContractStatusBadge status={contract.status} />
                  )}
                  <span className="text-xs text-muted-foreground">
                    {safeFormatDate(contract.created_at, 'dd MMM yyyy') || '—'}
                  </span>
                </div>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    aria-label="Mai multe acțiuni"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {contract.pdf_url && (
                    <DropdownMenuItem
                      disabled={pdfDownload.isPending}
                      onClick={(e) => handleOpenPdf(e, contract, true)}
                    >
                      <Eye className="mr-2 h-4 w-4" />
                      Vezi document
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    disabled={isGenerating(contract.id)}
                    onClick={(e) => handleGeneratePdf(e, contract)}
                  >
                    {isGenerating(contract.id) ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FileOutput className="mr-2 h-4 w-4" />
                    )}
                    {contract.pdf_url ? 'Regenerează PDF' : 'Generează PDF'}
                  </DropdownMenuItem>
                  {contract.pdf_url && (
                    <DropdownMenuItem
                      disabled={pdfDownload.isPending}
                      onClick={(e) => handleOpenPdf(e, contract, false)}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Descarcă PDF
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      onDetails?.(contract);
                    }}
                  >
                    <Eye className="mr-2 h-4 w-4" />
                    Detalii
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!isDocumentDataEditable(contract.status)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(contract);
                    }}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    <span className="flex flex-col">
                      <span>Editează</span>
                      {!isDocumentDataEditable(contract.status) && (
                        <span className="text-xs text-muted-foreground">
                          Doar ciornele se editează
                        </span>
                      )}
                    </span>
                  </DropdownMenuItem>
                  {onStatusChange && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Schimbă status
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent>
                          {CONTRACT_STATUSES.filter(
                            (status) =>
                              status.value !== contract.status &&
                              isValidStatusTransition(contract.status, status.value)
                          ).map((status) => {
                            const state = statusOptionState(contract.status, status.value);
                            return (
                              <DropdownMenuItem
                                key={status.value}
                                disabled={state.disabled}
                                onSelect={() => onStatusChange(contract, status.value)}
                              >
                                <span className="flex flex-col">
                                  <span>{status.label}</span>
                                  {state.hint && (
                                    <span className="text-xs text-muted-foreground">
                                      {state.hint}
                                    </span>
                                  )}
                                </span>
                              </DropdownMenuItem>
                            );
                          })}
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                  )}
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(contract);
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Șterge
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </Card>
        ))}
      </div>

      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          {/* D-U3: Numar + Tip merged into a single `Document` column.
              Status (16%) and Acțiuni (8%) widths preserved per spec;
              the 22% freed up redistributed across Document (22%, was
              12+10), Client/Mașină (24%, +2), Data (11%, +1), Agent
              (11%), Valoare (8%, +1). */}
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="pl-4">
                <Checkbox
                  checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate documentele"
                />
              </TableHead>
              {someSelected ? (
                <TableHead colSpan={7}>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium whitespace-nowrap">
                      {selectedIds.size} selectați
                    </span>
                    {onBatchStatusChange && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="h-7 text-xs px-2 gap-1">
                            Status
                            <ChevronDown className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="text-xs">
                          {/* În masă nu există un „status curent" unic, deci
                              `statusOptionState` nu se aplică. Dar „Generat" e
                              editor-only indiferent de sursă: singura tranziţie
                              care duce acolo e `draft → generated`. */}
                          {CONTRACT_STATUSES.map((status) => {
                            const doarDinEditor = isEditorOnlyTransition('draft', status.value);
                            return (
                              <DropdownMenuItem
                                key={status.value}
                                className="text-xs"
                                disabled={doarDinEditor}
                                onSelect={() => onBatchStatusChange(status.value)}
                              >
                                <span className="flex flex-col">
                                  <span>{status.label}</span>
                                  {doarDinEditor && (
                                    <span className="text-xs text-muted-foreground">
                                      {EDITOR_ONLY_TRANSITION_HINT}
                                    </span>
                                  )}
                                </span>
                              </DropdownMenuItem>
                            );
                          })}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    {onBatchDelete && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        onClick={onBatchDelete}
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        Șterge
                      </Button>
                    )}
                    {onBatchExport && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={onBatchExport}
                      >
                        <Download className="h-3 w-3 mr-1" />
                        Export
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 px-0"
                      onClick={() => onSelectionChange(new Set())}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Document</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">
                    Client / Mașină
                  </TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Data</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Agent</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Valoare</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                    Acțiuni
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedContracts.map((contract) => (
              <TableRow
                key={contract.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(contract.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selectedIds.has(contract.id)}
                    onCheckedChange={() => toggleSelect(contract.id)}
                  />
                </TableCell>
                <TableCell className="text-xs">
                  <div
                    className="font-medium truncate cursor-pointer hover:underline"
                    title={contract.contract_number}
                    onClick={() => onView(contract)}
                  >
                    {contract.contract_number}
                  </div>
                  <div
                    className="text-muted-foreground truncate text-xs"
                    title={getContractTypeInfo(contract.document_type).label}
                  >
                    {getContractTypeInfo(contract.document_type).label}
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-medium text-xs truncate" title={getCustomerName(contract)}>
                    {getCustomerName(contract)}
                  </div>
                  <div
                    className="text-muted-foreground truncate text-xs"
                    title={getCarLabel(contract)}
                  >
                    {getCarLabel(contract)}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {safeFormatDate(contract.created_at, 'dd MMM yyyy') || '—'}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground truncate">
                  {contract.creator?.full_name || '—'}
                </TableCell>
                <TableCell className="text-xs font-medium">
                  {contract.sale_price ? fmt(contract.sale_price, 'EUR') : '—'}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {onStatusChange ? (
                    <Select
                      value={contract.status}
                      onValueChange={(val) => onStatusChange(contract, val as ContractStatus)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                          contractStatusTriggerClass(contract.status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="[&_*]:!text-xs">
                        {CONTRACT_STATUSES.map((status) => {
                          const state = statusOptionState(contract.status, status.value);
                          return (
                            <SelectItem
                              key={status.value}
                              value={status.value}
                              className="text-xs py-1 pl-6"
                              disabled={state.disabled}
                            >
                              {status.label}
                              {state.hint && (
                                <span className="block text-xs text-muted-foreground">
                                  {state.hint}
                                </span>
                              )}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  ) : (
                    <ContractStatusBadge status={contract.status} />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDetails?.(contract);
                      }}
                      title="Detalii"
                      aria-label="Detalii document"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="Mai multe acțiuni"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {contract.pdf_url && (
                          <DropdownMenuItem
                            disabled={pdfDownload.isPending}
                            onClick={(e) => handleOpenPdf(e, contract, true)}
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            Vezi document
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          disabled={isGenerating(contract.id)}
                          onClick={(e) => handleGeneratePdf(e, contract)}
                        >
                          {isGenerating(contract.id) ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <FileOutput className="mr-2 h-4 w-4" />
                          )}
                          {contract.pdf_url ? 'Regenerează PDF' : 'Generează PDF'}
                        </DropdownMenuItem>
                        {contract.pdf_url && (
                          <DropdownMenuItem
                            disabled={pdfDownload.isPending}
                            onClick={(e) => handleOpenPdf(e, contract, false)}
                          >
                            <Download className="mr-2 h-4 w-4" />
                            Descarcă PDF
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onDetails?.(contract);
                          }}
                        >
                          <Eye className="mr-2 h-4 w-4" />
                          Detalii
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={!isDocumentDataEditable(contract.status)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEdit(contract);
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          <span className="flex flex-col">
                            <span>Editează</span>
                            {!isDocumentDataEditable(contract.status) && (
                              <span className="text-xs text-muted-foreground">
                                Doar ciornele se editează
                              </span>
                            )}
                          </span>
                        </DropdownMenuItem>
                        {onStatusChange && (
                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                              <RefreshCw className="mr-2 h-4 w-4" />
                              Schimbă status
                            </DropdownMenuSubTrigger>
                            <DropdownMenuPortal>
                              <DropdownMenuSubContent>
                                {CONTRACT_STATUSES.filter(
                                  (status) =>
                                    status.value !== contract.status &&
                                    isValidStatusTransition(contract.status, status.value)
                                ).map((status) => {
                                  const state = statusOptionState(contract.status, status.value);
                                  return (
                                    <DropdownMenuItem
                                      key={status.value}
                                      disabled={state.disabled}
                                      onSelect={() => onStatusChange(contract, status.value)}
                                    >
                                      <span className="flex flex-col">
                                        <span>{status.label}</span>
                                        {state.hint && (
                                          <span className="text-xs text-muted-foreground">
                                            {state.hint}
                                          </span>
                                        )}
                                      </span>
                                    </DropdownMenuItem>
                                  );
                                })}
                              </DropdownMenuSubContent>
                            </DropdownMenuPortal>
                          </DropdownMenuSub>
                        )}
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(contract);
                          }}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Șterge
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {contracts.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, contracts.length)} din{' '}
            {contracts.length} documente
          </p>
          {totalPages > 1 && (
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.max(1, page - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {(() => {
                const items: ReactNode[] = [];
                if (totalPages <= 7) {
                  for (let p = 1; p <= totalPages; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={page === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                } else {
                  items.push(
                    <Button
                      key={1}
                      variant={page === 1 ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(1)}
                    >
                      1
                    </Button>
                  );
                  if (page > 3) {
                    items.push(
                      <span
                        key="ellipsis-left"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  const start = Math.max(2, page - 1);
                  const end = Math.min(totalPages - 1, page + 1);
                  for (let p = start; p <= end; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={page === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                  if (page < totalPages - 2) {
                    items.push(
                      <span
                        key="ellipsis-right"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  items.push(
                    <Button
                      key={totalPages}
                      variant={page === totalPages ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(totalPages)}
                    >
                      {totalPages}
                    </Button>
                  );
                }
                return items;
              })()}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
