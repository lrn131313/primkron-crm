import {
  Calendar,
  CheckSquare,
  Clock,
  FilePlus,
  FileText,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Tag,
  Trash2,
  Unlock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { Contract } from '@/hooks/useContracts';
import { CUSTOMER_STATUSES, type Customer } from '@/hooks/useCustomers';
import { safeFormatDate } from '@/lib/utils';
import { ContractReadinessBadge } from './ContractReadinessBadge';
import { CustomerContractsSection } from './CustomerContractsSection';
import { CustomerTypeBadge } from './CustomerTypeBadge';
import { LeadStatusBadge } from './LeadStatusBadge';

interface CustomerDetailsSheetProps {
  customer: Customer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  onStatusChange: (customerId: string, status: string) => void;
  onCreateDocument?: (customer: Customer) => void;
  onReserveCar?: (customer: Customer) => void;
  onCancelReservation?: (customer: Customer) => void;
  onCreateTask?: (customer: Customer) => void;
  onViewContract?: (contract: Contract) => void;
}

export const CustomerDetailsSheet = ({
  customer,
  open,
  onOpenChange,
  onEdit,
  onDelete,
  onStatusChange,
  onCreateDocument,
  onReserveCar,
  onCancelReservation,
  onCreateTask,
  onViewContract,
}: CustomerDetailsSheetProps) => {
  if (!customer) return null;

  const getDisplayName = () => {
    if (customer.customer_type === 'business') {
      return customer.company_name || '—';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
  };

  const getFormattedAddress = () => {
    const parts = [];

    if (customer.street) {
      let streetPart = customer.street;
      if (customer.street_number) streetPart += ` nr. ${customer.street_number}`;
      parts.push(streetPart);
    }

    if (customer.building) {
      let blockPart = `Bl. ${customer.building}`;
      if (customer.staircase) blockPart += `, Sc. ${customer.staircase}`;
      if (customer.floor) blockPart += `, Et. ${customer.floor}`;
      if (customer.apartment) blockPart += `, Ap. ${customer.apartment}`;
      parts.push(blockPart);
    }

    if (customer.city) {
      let cityPart = customer.city;
      if (customer.county) cityPart += `, ${customer.county}`;
      parts.push(cityPart);
    }

    if (customer.postal_code) {
      parts.push(`Cod poștal: ${customer.postal_code}`);
    }

    if (customer.country && customer.country !== 'Romania') {
      parts.push(customer.country);
    }

    return parts.length > 0 ? parts.join('\n') : '—';
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:w-[450px] sm:max-w-[450px] overflow-y-auto">
        <SheetHeader className="pb-4">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CustomerTypeBadge type={customer.customer_type} />
                <LeadStatusBadge status={customer.lead_status} />
              </div>
              <SheetTitle className="text-xl">{getDisplayName()}</SheetTitle>
              {customer.customer_type === 'business' && customer.first_name && (
                <p className="text-sm text-muted-foreground">
                  Contact: {customer.first_name} {customer.last_name}
                </p>
              )}
            </div>
          </div>
        </SheetHeader>

        <div className="space-y-6">
          {/* Contract Readiness */}
          <ContractReadinessBadge customer={customer} />

          {/* Contact Section */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">Contact</h4>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <a href={`mailto:${customer.email}`} className="text-sm hover:underline">
                  {customer.email}
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <a href={`tel:${customer.phone}`} className="text-sm hover:underline">
                  {customer.phone}
                </a>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                <p className="text-sm whitespace-pre-line">{getFormattedAddress()}</p>
              </div>
            </div>
          </div>

          <Separator />

          {/* Identification Section */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">Identificare</h4>
            <div className="grid grid-cols-2 gap-4">
              {customer.customer_type === 'individual' ? (
                <>
                  <div>
                    <p className="text-xs text-muted-foreground">CNP</p>
                    <p className="text-sm font-medium">
                      {(customer as any).cnp || customer.cnp_cui || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">CI</p>
                    <p className="text-sm font-medium">
                      {customer.id_series && customer.id_number
                        ? `${customer.id_series} ${customer.id_number}`
                        : '—'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-xs text-muted-foreground">CUI</p>
                    <p className="text-sm font-medium">
                      {(customer as any).cui || customer.cnp_cui || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Plătitor TVA</p>
                    <p className="text-sm font-medium">{customer.vat_payer ? 'Da' : 'Nu'}</p>
                  </div>
                  {(customer as any).representative_cnp && (
                    <div>
                      <p className="text-xs text-muted-foreground">CNP Reprezentant</p>
                      <p className="text-sm font-medium font-mono">
                        {(customer as any).representative_cnp}
                      </p>
                    </div>
                  )}
                  {((customer as any).representative_id_series ||
                    (customer as any).representative_id_number) && (
                    <div className="col-span-2">
                      <p className="text-xs text-muted-foreground">CI Reprezentant</p>
                      <p className="text-sm font-medium font-mono">
                        seria {(customer as any).representative_id_series || '—'} nr.{' '}
                        {(customer as any).representative_id_number || '—'}
                      </p>
                    </div>
                  )}
                  {customer.bank && (
                    <div className="col-span-2">
                      <p className="text-xs text-muted-foreground">Bancă / IBAN</p>
                      <p className="text-sm font-medium">
                        {customer.bank}
                        {customer.iban ? ` - ${customer.iban}` : ''}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <Separator />

          {/* Lead Info Section */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">Informații Lead</h4>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Status Lead</p>
                <Select
                  value={customer.lead_status || 'nou'}
                  onValueChange={(value) => onStatusChange(customer.id, value)}
                >
                  <SelectTrigger className="w-[140px] h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CUSTOMER_STATUSES.map((status) => (
                      <SelectItem key={status.value} value={status.value}>
                        {status.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sursă</p>
                <p className="text-sm font-medium flex items-center gap-1">
                  <Tag className="h-3 w-3" />
                  {customer.lead_source || '—'}
                </p>
              </div>
              {customer.last_contact_date && (
                <div>
                  <p className="text-xs text-muted-foreground">Ultimul Contact</p>
                  <p className="text-sm font-medium flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {safeFormatDate(customer.last_contact_date, 'dd MMM yyyy, HH:mm')}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Notes Section */}
          {customer.notes && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">Note</h4>
                <p className="text-sm whitespace-pre-line bg-muted/50 rounded-md p-3">
                  {customer.notes}
                </p>
              </div>
            </>
          )}

          <Separator />

          {/* GDPR & Marketing */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">GDPR & Marketing</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Acord contractual</span>
                <span className="text-sm font-medium">{customer.gdpr_consent ? 'Da' : 'Nu'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Marketing</span>
                <span className="text-sm font-medium">
                  {customer.marketing_consent
                    ? `Da${customer.marketing_consent_channels && customer.marketing_consent_channels.length > 0 ? ` (${customer.marketing_consent_channels.map((c: string) => (c === 'email' ? 'Email' : c === 'sms' ? 'SMS' : c === 'phone' ? 'Telefon' : c)).join(', ')})` : ''}`
                    : 'Nu'}
                </span>
              </div>
            </div>
          </div>

          <Separator />

          {/* Timestamps */}
          <div className="text-xs text-muted-foreground space-y-1">
            <div className="flex items-center gap-2">
              <Calendar className="h-3 w-3" />
              <span>Adăugat la: {safeFormatDate(customer.created_at, 'dd MMM yyyy, HH:mm')}</span>
            </div>
            {customer.updated_at && customer.updated_at !== customer.created_at && (
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3" />
                <span>Actualizat: {safeFormatDate(customer.updated_at, 'dd MMM yyyy, HH:mm')}</span>
              </div>
            )}
          </div>

          <Separator />

          {/* Customer Contracts */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Documente ({customer.id ? '' : '0'})
            </h4>
            <CustomerContractsSection customerId={customer.id} onViewContract={onViewContract} />
          </div>

          <Separator />

          {/* Quick Actions */}
          {(onCreateDocument || onReserveCar || onCancelReservation || onCreateTask) && (
            <>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground font-medium">Acțiuni rapide</p>
                <div className="grid grid-cols-2 gap-2">
                  {onCreateDocument && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => onCreateDocument(customer)}
                    >
                      <FilePlus className="h-3 w-3 mr-2" />
                      Generare Document
                    </Button>
                  )}
                  {onCreateTask && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => onCreateTask(customer)}
                    >
                      <CheckSquare className="h-3 w-3 mr-2" />
                      Task
                    </Button>
                  )}
                  {onReserveCar && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => onReserveCar(customer)}
                    >
                      <Lock className="h-3 w-3 mr-2" />
                      Rezervă
                    </Button>
                  )}
                  {onCancelReservation && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => onCancelReservation(customer)}
                    >
                      <Unlock className="h-3 w-3 mr-2" />
                      Anulează rezervare
                    </Button>
                  )}
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => onEdit(customer)}>
              <Pencil className="h-4 w-4 mr-2" />
              Editează
            </Button>
            <Button variant="destructive" onClick={() => onDelete(customer)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
