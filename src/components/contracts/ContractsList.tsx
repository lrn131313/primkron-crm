import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Download,
  Eye,
  FileOutput,
  FileText,
  Handshake,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { CONTRACT_STATUSES, type Contract, type ContractStatus } from '@/hooks/useContracts';
import { usePdfGenerator } from '@/hooks/usePdfGenerator';
import { cn, safeFormatDate } from '@/lib/utils';
import { ContractStatusBadge } from './ContractStatusBadge';
import { ContractTypeBadge } from './ContractTypeBadge';

const PDF_SUPPORTED_TYPES = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'];

const isSafeUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

const ITEMS_PER_PAGE = 20;

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Numerar',
  bank_transfer: 'Transfer Bancar',
  financing: 'Finanțare',
  leasing: 'Leasing',
  rate: 'Rate',
  credit_bancar: 'Credit Bancar',
  rate_dealer: 'Rate Dealer',
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR' }).format(value);
};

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
}: ContractsListProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number, scroll = true) => {
    setCurrentPage(page);
    if (scroll) {
      listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const totalPages = Math.ceil(contracts.length / ITEMS_PER_PAGE);
  useEffect(() => {
    if (currentPage > Math.max(1, totalPages)) {
      // Reset silently without scrolling (filter change, not user navigation)
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedContracts = contracts.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };
  const toggleAll = () => {
    if (selectedIds.size === contracts.length) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(contracts.map((c) => c.id)));
    }
  };

  const navigate = useNavigate();
  const pdfGenerator = usePdfGenerator();
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const handleGeneratePdf = (e: React.MouseEvent, contract: Contract) => {
    e.stopPropagation();
    setGeneratingId(contract.id);
    pdfGenerator.mutate(
      { contractId: contract.id, documentType: contract.document_type },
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
        <h3 className="mt-4 text-lg font-semibold">Niciun document</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Creează primul document pentru a începe.
        </p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Creează document
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
      {/* Mobile & Tablet: Card view */}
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
                  <span
                    className="font-medium cursor-pointer hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(contract);
                    }}
                  >
                    {contract.contract_number}
                  </span>
                  <ContractTypeBadge type={contract.document_type} />
                </div>
                <div className="text-sm text-muted-foreground truncate">
                  {getCustomerName(contract)}
                </div>
                <div className="text-sm text-muted-foreground truncate">
                  {getCarLabel(contract)}
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {contract.sale_price > 0 && (
                    <span className="font-medium">{formatCurrency(contract.sale_price)}</span>
                  )}
                  {contract.payment_method && (
                    <span className="text-muted-foreground">
                      • {PAYMENT_LABELS[contract.payment_method] || contract.payment_method}
                    </span>
                  )}
                </div>
                {contract.creator?.full_name && (
                  <span className="text-xs text-muted-foreground">
                    Agent: {contract.creator.full_name}
                  </span>
                )}
                <div className="flex items-center gap-2">
                  {onStatusChange ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={contract.status}
                        onValueChange={(val) => onStatusChange(contract, val as ContractStatus)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] text-xs font-medium rounded-md',
                            contractStatusTriggerClass(contract.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CONTRACT_STATUSES.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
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
                    <DropdownMenuItem asChild>
                      <a
                        href={contract.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Eye className="mr-2 h-4 w-4" />
                        Vezi Document
                      </a>
                    </DropdownMenuItem>
                  )}
                  {PDF_SUPPORTED_TYPES.includes(contract.document_type) && (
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
                  )}
                  {contract.pdf_url && (
                    <DropdownMenuItem asChild>
                      <a
                        href={contract.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Descarcă PDF
                      </a>
                    </DropdownMenuItem>
                  )}
                  {contract.customer_id && contract.car_id && (
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(
                          `/pipeline?customerId=${contract.customer_id}&carId=${contract.car_id}`
                        );
                      }}
                    >
                      <Handshake className="mr-2 h-4 w-4" />
                      Caută deal asociat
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
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(contract);
                    }}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Editează
                  </DropdownMenuItem>
                  {onStatusChange && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Schimbă Status
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent>
                          {CONTRACT_STATUSES.filter((s) => s.value !== contract.status).map((s) => (
                            <DropdownMenuItem
                              key={s.value}
                              onSelect={() => onStatusChange(contract, s.value as ContractStatus)}
                            >
                              {s.label}
                            </DropdownMenuItem>
                          ))}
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

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="pl-4">
                <Checkbox
                  checked={contracts.length > 0 && selectedIds.size === contracts.length}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead>Număr</TableHead>
              <TableHead>Tip</TableHead>
              <TableHead>Client / Mașină</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Valoare</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedContracts.map((contract) => (
              <TableRow
                key={contract.id}
                className={cn(
                  'bg-white dark:bg-background hover:bg-muted/50',
                  selectedIds.has(contract.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(contract.id)}
                    onCheckedChange={() => toggleSelect(contract.id)}
                  />
                </TableCell>
                <TableCell className="font-medium truncate">
                  <span
                    className="cursor-pointer hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(contract);
                    }}
                  >
                    {contract.contract_number}
                  </span>
                </TableCell>
                <TableCell>
                  <ContractTypeBadge type={contract.document_type} />
                </TableCell>
                <TableCell className="text-sm">
                  <div className="font-medium truncate" title={getCustomerName(contract)}>
                    {getCustomerName(contract)}
                  </div>
                  {contract.car && (
                    <div
                      className="text-muted-foreground truncate text-xs"
                      title={getCarLabel(contract)}
                    >
                      {getCarLabel(contract)}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-sm truncate">
                  {safeFormatDate(contract.created_at, 'dd MMM yyyy') || '—'}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground truncate">
                  {contract.creator?.full_name || '—'}
                </TableCell>
                <TableCell className="font-medium">
                  {contract.sale_price ? formatCurrency(contract.sale_price) : '—'}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {onStatusChange ? (
                    <Select
                      value={contract.status}
                      onValueChange={(val) => onStatusChange(contract, val as ContractStatus)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs font-medium rounded-md',
                          contractStatusTriggerClass(contract.status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CONTRACT_STATUSES.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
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
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDetails?.(contract);
                      }}
                      title="Detalii"
                      aria-label="Detalii document"
                    >
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(contract);
                      }}
                      title="Editează"
                      aria-label="Editează documentul"
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(contract);
                      }}
                      title="Șterge"
                      aria-label="Șterge documentul"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label="Mai multe acțiuni"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {contract.pdf_url && isSafeUrl(contract.pdf_url) && (
                          <DropdownMenuItem asChild>
                            <a
                              href={contract.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Eye className="mr-2 h-4 w-4" />
                              Vezi Document
                            </a>
                          </DropdownMenuItem>
                        )}
                        {PDF_SUPPORTED_TYPES.includes(contract.document_type) && (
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
                        )}
                        {contract.pdf_url && isSafeUrl(contract.pdf_url) && (
                          <DropdownMenuItem asChild>
                            <a
                              href={contract.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Download className="mr-2 h-4 w-4" />
                              Descarcă PDF
                            </a>
                          </DropdownMenuItem>
                        )}
                        {contract.customer_id && contract.car_id && (
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(
                                `/pipeline?customerId=${contract.customer_id}&carId=${contract.car_id}`
                              );
                            }}
                          >
                            <Handshake className="mr-2 h-4 w-4" />
                            Caută deal asociat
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
                          onClick={(e) => {
                            e.stopPropagation();
                            onEdit(contract);
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          Editează
                        </DropdownMenuItem>
                        {onStatusChange && (
                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                              <RefreshCw className="mr-2 h-4 w-4" />
                              Schimbă Status
                            </DropdownMenuSubTrigger>
                            <DropdownMenuPortal>
                              <DropdownMenuSubContent>
                                {CONTRACT_STATUSES.filter((s) => s.value !== contract.status).map(
                                  (s) => (
                                    <DropdownMenuItem
                                      key={s.value}
                                      onSelect={() =>
                                        onStatusChange(contract, s.value as ContractStatus)
                                      }
                                    >
                                      {s.label}
                                    </DropdownMenuItem>
                                  )
                                )}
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

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-col items-center gap-2 px-2">
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
            >
              Anterior
            </Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (currentPage <= 3) {
                pageNum = i + 1;
              } else if (currentPage >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = currentPage - 2 + i;
              }
              return (
                <Button
                  key={pageNum}
                  variant={currentPage === pageNum ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => goToPage(pageNum)}
                >
                  {pageNum}
                </Button>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
            >
              Următor
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, contracts.length)} din{' '}
            {contracts.length} documente
          </p>
        </div>
      )}
    </div>
  );
};
