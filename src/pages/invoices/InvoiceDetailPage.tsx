import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CreditCard,
  FileCode2,
  FileText,
  Loader2,
  Send,
  User as UserIcon,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type AnafStatus,
  getAnafStatusColor,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  useInvoice,
  useInvoices,
} from '@/hooks/useInvoices';

const ANAF_FLOW: AnafStatus[] = ['draft', 'xml_generated', 'sent', 'accepted'];

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNewMode = id === 'new';
  const { data: invoice, isLoading, error } = useInvoice(isNewMode ? undefined : id);
  const { updateInvoice } = useInvoices();

  const formatCurrency = (amount: number, currency = 'RON') =>
    new Intl.NumberFormat('ro-RO', { style: 'currency', currency }).format(amount);

  const handleStatusAdvance = (nextStatus: AnafStatus) => {
    if (!invoice) return;

    if (nextStatus === 'xml_generated') {
      toast.info('Generare XML — funcționalitate în curs de implementare.');
    }

    updateInvoice.mutate({ id: invoice.id, anaf_status: nextStatus });
  };

  if (isNewMode) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">
          Crearea facturilor din această pagină va fi disponibilă în curând.
        </p>
        <p className="text-sm text-muted-foreground mt-2">
          Între timp, poți crea facturi din pagina unei vânzări.
        </p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/facturi')}>
          Înapoi la facturi
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="p-8 text-center">
        <p className="text-destructive">{error?.message || 'Factura nu a fost găsită.'}</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/facturi')}>
          Înapoi la facturi
        </Button>
      </div>
    );
  }

  const currentStatusIndex = ANAF_FLOW.indexOf(invoice.anaf_status as AnafStatus);

  const lines = invoice.invoice_lines || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/facturi')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-3">
              Factură {invoice.invoice_number}
              <Badge variant="outline" className={getAnafStatusColor(invoice.anaf_status)}>
                {getAnafStatusLabel(invoice.anaf_status)}
              </Badge>
            </h1>
            <p className="text-sm text-muted-foreground">
              {getInvoiceTypeLabel(invoice.invoice_type)} &middot; emisă{' '}
              {format(new Date(invoice.issue_date), 'dd MMMM yyyy', { locale: ro })}
              {invoice.due_date && (
                <>
                  {' '}
                  &middot; scadentă{' '}
                  {format(new Date(invoice.due_date), 'dd MMMM yyyy', { locale: ro })}
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Supplier & Customer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4" />
                  Furnizor
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-medium">{invoice.supplier_name}</p>
                <p className="text-muted-foreground">CUI: {invoice.supplier_cui}</p>
                {invoice.supplier_reg_com && (
                  <p className="text-muted-foreground">Reg. Com.: {invoice.supplier_reg_com}</p>
                )}
                {invoice.supplier_address && (
                  <p className="text-muted-foreground">
                    {[invoice.supplier_address, invoice.supplier_city, invoice.supplier_county]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {invoice.supplier_iban && (
                  <p className="text-muted-foreground">
                    IBAN: {invoice.supplier_iban}
                    {invoice.supplier_bank && ` — ${invoice.supplier_bank}`}
                  </p>
                )}
                {invoice.supplier_phone && (
                  <p className="text-muted-foreground">Tel: {invoice.supplier_phone}</p>
                )}
                {invoice.supplier_email && (
                  <p className="text-muted-foreground">Email: {invoice.supplier_email}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <UserIcon className="h-4 w-4" />
                  Client
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-medium">{invoice.customer_name}</p>
                {invoice.customer_cui && (
                  <p className="text-muted-foreground">CUI: {invoice.customer_cui}</p>
                )}
                {invoice.customer_cnp && (
                  <p className="text-muted-foreground">CNP: {invoice.customer_cnp}</p>
                )}
                {invoice.customer_address && (
                  <p className="text-muted-foreground">
                    {[invoice.customer_address, invoice.customer_city, invoice.customer_county]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {invoice.customer_phone && (
                  <p className="text-muted-foreground">Tel: {invoice.customer_phone}</p>
                )}
                {invoice.customer_email && (
                  <p className="text-muted-foreground">Email: {invoice.customer_email}</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Lines table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Linii factură
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {lines.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  Nu există linii pe această factură.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]">#</TableHead>
                      <TableHead>Descriere</TableHead>
                      <TableHead className="text-right">Cant.</TableHead>
                      <TableHead>UM</TableHead>
                      <TableHead className="text-right">Preț unitar</TableHead>
                      <TableHead className="text-right">TVA %</TableHead>
                      <TableHead className="text-right">TVA</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell>{line.line_no}</TableCell>
                        <TableCell>
                          {line.description}
                          {line.vin && (
                            <span className="block text-xs text-muted-foreground mt-0.5">
                              VIN: {line.vin}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{line.quantity}</TableCell>
                        <TableCell>{line.unit_code}</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(line.unit_price, invoice.currency)}
                        </TableCell>
                        <TableCell className="text-right">{line.vat_rate}%</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(line.vat_amount, invoice.currency)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(line.line_total, invoice.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-medium">
                        Total fără TVA
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(invoice.total_without_vat, invoice.currency)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-medium">
                        TVA
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(invoice.vat_total, invoice.currency)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-bold">
                        Total cu TVA
                      </TableCell>
                      <TableCell className="text-right font-bold">
                        {formatCurrency(invoice.total_with_vat, invoice.currency)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* ANAF Status */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileCode2 className="h-4 w-4" />
                Status e-Factura ANAF
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Status timeline */}
              <div className="space-y-2">
                {ANAF_FLOW.map((status, i) => {
                  const isCurrent = invoice.anaf_status === status;
                  const isDone = currentStatusIndex > i;
                  return (
                    <div key={status} className="flex items-center gap-2">
                      <div
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          isCurrent
                            ? 'bg-primary ring-2 ring-primary/30'
                            : isDone
                              ? 'bg-green-500'
                              : 'bg-muted-foreground/20'
                        }`}
                      />
                      <span
                        className={`text-sm ${
                          isCurrent
                            ? 'font-medium'
                            : isDone
                              ? 'text-muted-foreground'
                              : 'text-muted-foreground/60'
                        }`}
                      >
                        {getAnafStatusLabel(status)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Error/rejected info */}
              {(invoice.anaf_status === 'rejected' || invoice.anaf_status === 'error') &&
                invoice.anaf_error_message && (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                    {invoice.anaf_error_message}
                  </div>
                )}

              {invoice.anaf_index_incarcare && (
                <p className="text-xs text-muted-foreground">
                  Index încărcare: {invoice.anaf_index_incarcare}
                </p>
              )}

              <Separator />

              {/* Action buttons */}
              <div className="space-y-2">
                {invoice.anaf_status === 'draft' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => {
                      toast.info('Generare XML — funcționalitate în curs de implementare.');
                      handleStatusAdvance('xml_generated');
                    }}
                    disabled={updateInvoice.isPending}
                  >
                    {updateInvoice.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileCode2 className="h-4 w-4" />
                    )}
                    Generare XML
                  </Button>
                )}
                {invoice.anaf_status === 'xml_generated' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => handleStatusAdvance('sent')}
                    disabled={updateInvoice.isPending}
                  >
                    {updateInvoice.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Trimite la ANAF
                  </Button>
                )}
                {invoice.anaf_status === 'sent' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2 text-green-600 hover:text-green-700 hover:bg-green-50"
                    onClick={() => handleStatusAdvance('accepted')}
                    disabled={updateInvoice.isPending}
                  >
                    {updateInvoice.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                    Marchează acceptat
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Invoice details */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Detalii
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tip</span>
                <span>{getInvoiceTypeLabel(invoice.invoice_type)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Monedă</span>
                <span>{invoice.currency}</span>
              </div>
              {invoice.payment_method && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Metodă plată</span>
                  <span>{invoice.payment_method}</span>
                </div>
              )}
              {invoice.payment_terms && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Condiții plată</span>
                  <span>{invoice.payment_terms}</span>
                </div>
              )}
              {invoice.sale_id && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Vânzare</span>
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => navigate(`/sales/${invoice.sale_id}`)}
                  >
                    Vezi vânzarea
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment summary */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="h-4 w-4" />
                Sumar financiar
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total fără TVA</span>
                <span>{formatCurrency(invoice.total_without_vat, invoice.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TVA</span>
                <span>{formatCurrency(invoice.vat_total, invoice.currency)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>{formatCurrency(invoice.total_with_vat, invoice.currency)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Notes */}
          {invoice.notes && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Observații</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{invoice.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
