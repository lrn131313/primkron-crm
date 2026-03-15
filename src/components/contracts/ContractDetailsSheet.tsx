import { addMinutes, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Car,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileOutput,
  FileText,
  Gauge,
  Loader2,
  Pencil,
  RefreshCw,
  Timer,
  Trash2,
  User,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { type Contract, getContractTypeInfo } from '@/hooks/useContracts';
import { usePdfGenerator, usePdfPreview } from '@/hooks/usePdfGenerator';
import { ContractStatusBadge } from './ContractStatusBadge';
import { ContractTypeBadge } from './ContractTypeBadge';

const safeFormatDate = (dateStr: string | null | undefined, fmt: string): string | null => {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    return format(d, fmt, { locale: ro });
  } catch {
    return null;
  }
};

interface ContractDetailsSheetProps {
  contract: Contract | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (contract: Contract) => void;
  onDelete: (contract: Contract) => void;
}

const DetailRow = ({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
}) => (
  <div className="flex items-start gap-3 py-2">
    <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
    <div className="flex-1 min-w-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value || '—'}</p>
    </div>
  </div>
);

export const ContractDetailsSheet = ({
  contract,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: ContractDetailsSheetProps) => {
  const pdfGenerator = usePdfGenerator();
  const pdfPreview = usePdfPreview();

  if (!contract) return null;

  const typeInfo = getContractTypeInfo(contract.document_type);
  const canGeneratePdf = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'].includes(contract.document_type);
  const hasPdf = !!contract.pdf_url;
  const Icon = typeInfo.icon;

  const getCustomerName = () => {
    if (!contract.customer) return '—';
    if (contract.customer.customer_type === 'business') {
      return contract.customer.company_name;
    }
    return `${contract.customer.first_name || ''} ${contract.customer.last_name || ''}`.trim();
  };

  const getCarLabel = () => {
    if (!contract.car) return '—';
    return `${contract.car.make} ${contract.car.model} (${contract.car.year})`;
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR' }).format(value);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:w-[450px] sm:max-w-[450px] overflow-y-auto">
        <SheetHeader>
          <div className="flex items-center gap-3">
            <div className="rounded-md bg-primary/10 p-2">
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <div>
              <SheetTitle className="text-left">{contract.contract_number}</SheetTitle>
              <p className="text-sm text-muted-foreground">{typeInfo.label}</p>
            </div>
          </div>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {/* Status */}
          <div className="flex items-center gap-2">
            <ContractStatusBadge status={contract.status} />
            <ContractTypeBadge type={contract.document_type} />
          </div>

          <Separator />

          {/* General Info */}
          <div>
            <h3 className="text-sm font-semibold mb-3">Informații Generale</h3>
            <div className="space-y-1">
              <DetailRow
                icon={FileText}
                label="Număr Document"
                value={contract.document_number || contract.contract_number}
              />
              <DetailRow
                icon={Calendar}
                label="Data Creare"
                value={safeFormatDate(contract.created_at, 'dd MMMM yyyy, HH:mm') || '—'}
              />
              {contract.signed_date && (
                <DetailRow
                  icon={Calendar}
                  label="Data Semnare"
                  value={safeFormatDate(contract.signed_date, 'dd MMMM yyyy') || '—'}
                />
              )}
            </div>
          </div>

          <Separator />

          {/* Customer Info */}
          {contract.customer && (
            <>
              <div>
                <h3 className="text-sm font-semibold mb-3">Client</h3>
                <div className="space-y-1">
                  <DetailRow icon={User} label="Nume" value={getCustomerName()} />
                  <DetailRow icon={User} label="Email" value={contract.customer.email} />
                  <DetailRow icon={User} label="Telefon" value={contract.customer.phone} />
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Car Info */}
          {contract.car && (
            <>
              <div>
                <h3 className="text-sm font-semibold mb-3">Vehicul</h3>
                <div className="space-y-1">
                  <DetailRow icon={Car} label="Model" value={getCarLabel()} />
                  <DetailRow icon={Car} label="VIN" value={contract.car.vin} />
                  <DetailRow icon={Car} label="Nr. Stoc" value={contract.car.stock_number} />
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Financial Info (for sale contracts) */}
          {(contract.document_type === 'cvcs' || contract.document_type === 'cvc_cadru') && (
            <>
              <div>
                <h3 className="text-sm font-semibold mb-3">Informații Financiare</h3>
                <div className="space-y-1">
                  <DetailRow
                    icon={CreditCard}
                    label="Preț Vânzare"
                    value={formatCurrency(contract.sale_price)}
                  />
                  {contract.down_payment && (
                    <DetailRow
                      icon={CreditCard}
                      label="Avans"
                      value={formatCurrency(contract.down_payment)}
                    />
                  )}
                  {contract.payment_method && (
                    <DetailRow
                      icon={CreditCard}
                      label="Metodă Plată"
                      value={
                        {
                          cash: 'Numerar',
                          bank_transfer: 'Transfer Bancar',
                          financing: 'Finanțare',
                          leasing: 'Leasing',
                        }[contract.payment_method] || contract.payment_method
                      }
                    />
                  )}
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Test Drive Info */}
          {contract.document_type === 'test_drive' && (
            <>
              <div>
                <h3 className="text-sm font-semibold mb-3">Detalii Test-Drive</h3>
                <div className="space-y-1">
                  {contract.test_drive_date && (
                    <DetailRow
                      icon={Calendar}
                      label="Data și Ora"
                      value={safeFormatDate(contract.test_drive_date, 'dd MMMM yyyy, HH:mm') || '—'}
                    />
                  )}
                  {contract.test_drive_date &&
                    (contract as Record<string, unknown>).test_drive_duration && (
                      <DetailRow
                        icon={Clock}
                        label="Ora Sfârșit (estimat)"
                        value={(() => {
                          try {
                            const d = new Date(contract.test_drive_date!);
                            if (Number.isNaN(d.getTime())) return '—';
                            return format(
                              addMinutes(
                                d,
                                (contract as Record<string, unknown>).test_drive_duration as number
                              ),
                              'HH:mm',
                              { locale: ro }
                            );
                          } catch {
                            return '—';
                          }
                        })()}
                      />
                    )}
                  {(contract as Record<string, unknown>).test_drive_duration && (
                    <DetailRow
                      icon={Timer}
                      label="Durată"
                      value={`${(contract as Record<string, unknown>).test_drive_duration} minute`}
                    />
                  )}
                  {contract.test_drive_route && (
                    <DetailRow icon={Car} label="Traseu" value={contract.test_drive_route} />
                  )}
                  {(contract as Record<string, unknown>).test_drive_km_start && (
                    <DetailRow
                      icon={Gauge}
                      label="Km la plecare"
                      value={`${((contract as Record<string, unknown>).test_drive_km_start as number).toLocaleString('ro-RO')} km`}
                    />
                  )}
                  {(contract as Record<string, unknown>)._agent && (
                    <DetailRow
                      icon={UserCheck}
                      label="Agent"
                      value={
                        (
                          (contract as Record<string, unknown>)._agent as {
                            full_name?: string;
                            first_name?: string;
                            last_name?: string;
                          }
                        )?.full_name ||
                        `${((contract as Record<string, unknown>)._agent as { first_name?: string })?.first_name || ''} ${((contract as Record<string, unknown>)._agent as { last_name?: string })?.last_name || ''}`.trim() ||
                        '—'
                      }
                    />
                  )}
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Notes */}
          {contract.notes && (
            <>
              <div>
                <h3 className="text-sm font-semibold mb-2">Observații</h3>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {contract.notes}
                </p>
              </div>
              <Separator />
            </>
          )}

          {/* PDF Actions */}
          {canGeneratePdf && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Document PDF</h3>

              {hasPdf ? (
                <>
                  {/* Already generated - show view + download + regenerate */}
                  <div className="flex gap-2">
                    <Button asChild variant="default" className="flex-1">
                      <a href={contract.pdf_url!} target="_blank" rel="noopener noreferrer">
                        <Eye className="mr-2 h-4 w-4" />
                        Vizualizează
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="icon">
                      <a href={contract.pdf_url!} download>
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={pdfGenerator.isPending}
                    onClick={() =>
                      pdfGenerator.mutate({
                        contractId: contract.id,
                        documentType: contract.document_type,
                      })
                    }
                  >
                    {pdfGenerator.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-2 h-4 w-4" />
                    )}
                    {pdfGenerator.isPending ? 'Se regenerează...' : 'Regenerează PDF'}
                  </Button>
                </>
              ) : (
                <>
                  {/* Not yet generated - show preview + generate */}
                  <Button
                    variant="default"
                    className="w-full"
                    disabled={pdfGenerator.isPending}
                    onClick={() =>
                      pdfGenerator.mutate({
                        contractId: contract.id,
                        documentType: contract.document_type,
                      })
                    }
                  >
                    {pdfGenerator.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FileOutput className="mr-2 h-4 w-4" />
                    )}
                    {pdfGenerator.isPending ? 'Se generează...' : 'Generează PDF'}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={pdfPreview.isPending}
                    onClick={() =>
                      pdfPreview.mutate({
                        contractId: contract.id,
                        documentType: contract.document_type,
                      })
                    }
                  >
                    {pdfPreview.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Eye className="mr-2 h-4 w-4" />
                    )}
                    {pdfPreview.isPending ? 'Se încarcă...' : `Previzualizează ${typeInfo.label}`}
                  </Button>
                </>
              )}
            </div>
          )}

          <Separator />

          {/* Other Actions */}
          <div className="flex flex-col gap-2">
            <Button variant="outline" className="w-full" onClick={() => onEdit(contract)}>
              <Pencil className="mr-2 h-4 w-4" />
              Editează
            </Button>
            <Button variant="destructive" className="w-full" onClick={() => onDelete(contract)}>
              <Trash2 className="mr-2 h-4 w-4" />
              Șterge
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
