import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CloudOff, Eye, FileText, Inbox, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  getAnafStatusColor,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  type Invoice,
  useInvoices,
} from '@/hooks/useInvoices';

export default function InvoicesPage() {
  const navigate = useNavigate();
  const { invoices, isLoading, deleteInvoice } = useInvoices();
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async () => {
    if (deleteId) {
      await deleteInvoice.mutateAsync(deleteId);
      setDeleteId(null);
    }
  };

  const formatCurrency = (amount: number, currency = 'RON') =>
    new Intl.NumberFormat('ro-RO', { style: 'currency', currency }).format(amount);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Facturi</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează facturile și integrarea e-Factura ANAF.
          </p>
        </div>
        <Button onClick={() => navigate('/facturi/new')} className="gap-2">
          <Plus className="h-4 w-4" />
          Factură nouă
        </Button>
      </div>

      <Tabs defaultValue="emise">
        <TabsList>
          <TabsTrigger value="emise" className="gap-1.5">
            <FileText className="h-4 w-4" />
            Emise
          </TabsTrigger>
          <TabsTrigger value="primite" className="gap-1.5">
            <Inbox className="h-4 w-4" />
            Primite
          </TabsTrigger>
        </TabsList>

        {/* ============================================================ */}
        {/* TAB: Emise (issued invoices — existing list)                  */}
        {/* ============================================================ */}
        <TabsContent value="emise">
          <Card>
            <CardContent className="p-0">
              {invoices.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <FileText className="h-12 w-12 text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">Nu există facturi încă.</p>
                  <Button
                    variant="outline"
                    className="mt-4 gap-2"
                    onClick={() => navigate('/facturi/new')}
                  >
                    <Plus className="h-4 w-4" />
                    Creează prima factură
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nr. factură</TableHead>
                      <TableHead>Tip</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Data emiterii</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status ANAF</TableHead>
                      <TableHead className="w-[100px]">Acțiuni</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((invoice: Invoice) => (
                      <TableRow
                        key={invoice.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/facturi/${invoice.id}`)}
                      >
                        <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                        <TableCell>{getInvoiceTypeLabel(invoice.invoice_type)}</TableCell>
                        <TableCell>{invoice.customer_name}</TableCell>
                        <TableCell>
                          {format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro })}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(invoice.total_with_vat, invoice.currency)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getAnafStatusColor(invoice.anaf_status)}
                          >
                            {getAnafStatusLabel(invoice.anaf_status)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div
                            className="flex gap-1"
                            role="group"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => navigate(`/facturi/${invoice.id}`)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteId(invoice.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB: Primite (received invoices — SPV placeholder)            */}
        {/* ============================================================ */}
        <TabsContent value="primite">
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <CloudOff className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="font-medium text-lg mb-2">Facturi primite din SPV</p>
              <p className="text-sm text-muted-foreground max-w-md">
                Sincronizarea facturilor primite din SPV va fi disponibilă după conectarea cu ANAF
                OAuth2.
              </p>
              <p className="text-xs text-muted-foreground mt-2 max-w-sm">
                După autentificare, sistemul va prelua automat facturile primite folosind API-ul
                e-Factura (listaMesajeFactura).
              </p>
              <Button variant="outline" className="mt-6 gap-2" disabled>
                <RefreshCw className="h-4 w-4" />
                Sincronizează acum
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge factura?</AlertDialogTitle>
            <AlertDialogDescription>
              Această acțiune este ireversibilă. Factura și toate liniile asociate vor fi șterse
              permanent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
