import DOMPurify from 'dompurify';
import { FileOutput, FileText, Loader2, Printer, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormField } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { useCarById } from '@/hooks/useCars';
import { useCustomerById } from '@/hooks/useCustomers';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import {
  type DocumentTemplate,
  generateTemplateHtml,
  type TemplateData,
} from '@/lib/documentTemplates';
import { DocumentsSidebar } from './DocumentsSidebar';

interface DocumentGeneratorInlineProps {
  initialCustomerId?: string;
}

interface GenerateDialogValues {
  customer_id: string;
  car_id: string;
  price: string;
  payment_method: string;
}

export const DocumentGeneratorInline = ({ initialCustomerId }: DocumentGeneratorInlineProps) => {
  const { profile } = useAuth();
  const { data: dealership } = useDealershipInfo();
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [generatedHtml, setGeneratedHtml] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [originalHtml, setOriginalHtml] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Generate dialog — react-hook-form so we can plug CustomerCombobox/CarCombobox
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const dialogForm = useForm<GenerateDialogValues>({
    defaultValues: {
      customer_id: '',
      car_id: '',
      price: '',
      payment_method: 'cash',
    },
  });

  // Resolve the currently-selected customer/car for templateData (shares RQ
  // cache with the combobox resolvers — zero extra network requests).
  const watchedCustomerId = dialogForm.watch('customer_id');
  const watchedCarId = dialogForm.watch('car_id');
  const { customer: selectedCustomer } = useCustomerById(watchedCustomerId || undefined);
  const { car: selectedCar } = useCarById(watchedCarId || undefined);

  // Sync original html
  useEffect(() => {
    setOriginalHtml(generatedHtml);
    setHasChanges(false);
  }, [generatedHtml]);

  const handleSelectTemplate = (template: DocumentTemplate) => {
    setSelectedTemplate(template);
    setGeneratedHtml(null);
  };

  const handleGenerateClick = () => {
    if (!selectedTemplate) return;
    dialogForm.reset({
      customer_id: initialCustomerId || '',
      car_id: '',
      price: '',
      payment_method: 'cash',
    });
    setIsDialogOpen(true);
  };

  const handleDialogGenerate = async (values: GenerateDialogValues) => {
    if (!selectedTemplate) return;
    setIsGenerating(true);
    setIsDialogOpen(false);

    try {
      const customer = selectedCustomer;
      const car = selectedCar;

      const customerName = customer
        ? customer.customer_type === 'business'
          ? customer.company_name || '-'
          : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '-'
        : '-';

      const data: TemplateData = {
        dealership: {
          company_name: dealership?.company_name || 'Dealer Auto',
          cui: dealership?.cui || '-',
          reg_commerce: dealership?.reg_commerce ?? null,
          address: dealership?.address ?? null,
          city: dealership?.city ?? null,
          county: dealership?.county ?? null,
          phone: dealership?.phone ?? null,
          email: dealership?.email || profile?.email || '',
          iban: dealership?.iban ?? null,
          bank_name: dealership?.bank_name ?? null,
        },
        customer: {
          name: customerName,
          type: customer?.customer_type || 'individual',
          cnp: null,
          cui: null,
          id_series: null,
          id_number: null,
          address: '-',
          phone: customer?.phone || '-',
          email: customer?.email || '-',
        },
        car: {
          make: car?.make || '-',
          model: car?.model || '-',
          year: car?.year || 0,
          vin: car?.vin || '-',
          engine: null,
          mileage: null,
          color: null,
          fuel_type: null,
          transmission: null,
        },
        contract: {
          contract_number: `DOC-${Date.now().toString().slice(-6)}`,
          sale_price: values.price ? Number(values.price) : 0,
          payment_method: values.payment_method,
          signed_date: new Date().toLocaleDateString('en-CA'),
        },
        agentName: profile?.full_name || 'Reprezentant',
      };

      const html = generateTemplateHtml(selectedTemplate.id, data);
      setGeneratedHtml(html);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleInput = useCallback(() => {
    setHasChanges(true);
  }, []);

  const handleReset = () => {
    if (editorRef.current && originalHtml) {
      editorRef.current.innerHTML = originalHtml;
      setHasChanges(false);
    }
  };

  const handlePrint = useCallback(() => {
    if (!editorRef.current) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${selectedTemplate?.name || 'Document'}</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; color: #000; }
            @media print { body { padding: 20px; } }
          </style>
        </head>
        <body>${DOMPurify.sanitize(editorRef.current.innerHTML)}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  }, [selectedTemplate?.name]);

  const today = new Date().toLocaleDateString('ro-RO');

  // Check if the selected template is a sale-type that needs price info
  const needsPrice =
    selectedTemplate?.id &&
    ['antecontract', 'contract_vc', 'factura', 'chitanta'].includes(selectedTemplate.id);

  return (
    <>
      <div
        ref={containerRef}
        className="rounded-md border bg-background overflow-hidden"
        style={{ height: 'calc(100vh - 280px)', minHeight: '600px' }}
      >
        <div className="flex h-full">
          {/* Left sidebar */}
          <div className="w-[300px] border-r shrink-0 flex flex-col">
            <DocumentsSidebar
              selectedTemplate={selectedTemplate?.id || null}
              onSelectTemplate={handleSelectTemplate}
            />
          </div>

          {/* Right side: top bar + preview */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Top bar */}
            <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
              <div className="flex-1 min-w-0 mr-4">
                <h2 className="text-sm font-semibold truncate">
                  {selectedTemplate?.name || 'Selectează un document'}
                </h2>
                <p className="text-xs text-muted-foreground truncate">
                  {selectedTemplate?.description || 'Alege un tip din sidebar'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  onClick={handleGenerateClick}
                  disabled={!selectedTemplate || isGenerating}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  {isGenerating ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileOutput className="mr-2 h-4 w-4" />
                  )}
                  Generează
                </Button>

                <Button variant="outline" disabled={!generatedHtml} onClick={handlePrint}>
                  <Printer className="mr-2 h-4 w-4" />
                  Print / PDF
                </Button>
              </div>
            </div>

            {/* Preview area */}
            {!generatedHtml ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-muted/20">
                <div className="rounded-md bg-muted p-4 mb-4">
                  <FileText className="h-12 w-12 text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold">
                  {selectedTemplate?.name || 'Selectează un document'}
                </h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {selectedTemplate
                    ? 'Apasă Generează, selectează clientul și mașina, apoi documentul va fi completat automat'
                    : 'Alege un tip de document din sidebar'}
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Toolbar */}
                <div className="flex items-center gap-2 px-4 py-2 border-b bg-muted/30 shrink-0">
                  <div className="flex-1" />
                  {hasChanges && (
                    <span className="text-xs text-amber-600 font-medium mr-2">
                      Modificări nesalvate
                    </span>
                  )}
                  <Button variant="outline" size="sm" onClick={handleReset} disabled={!hasChanges}>
                    <RotateCcw className="mr-2 h-3.5 w-3.5" />
                    Resetează
                  </Button>
                </div>

                {/* Scrollable paper preview */}
                <div className="flex-1 overflow-y-auto bg-zinc-100 dark:bg-zinc-800 p-6">
                  <div
                    className="max-w-[800px] mx-auto bg-white dark:bg-zinc-900 rounded-md shadow-lg border border-zinc-200 dark:border-zinc-700"
                    style={{ minHeight: '900px' }}
                  >
                    <div
                      ref={editorRef}
                      className="p-10"
                      contentEditable
                      suppressContentEditableWarning
                      onInput={handleInput}
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(generatedHtml) }}
                      style={{
                        outline: 'none',
                        fontFamily: "'Segoe UI', Arial, sans-serif",
                        fontSize: '13px',
                        lineHeight: '1.6',
                        color: '#1f2937',
                      }}
                    />
                    <div className="px-10 pb-6 text-center">
                      <p className="text-[10px] text-zinc-400 border-t border-zinc-200 dark:border-zinc-700 pt-4">
                        Document generat electronic — Primkron CRM — {today}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Generate Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Generează {selectedTemplate?.name}</DialogTitle>
          </DialogHeader>
          <Form {...dialogForm}>
            <form
              onSubmit={dialogForm.handleSubmit(handleDialogGenerate)}
              className="space-y-4 py-2"
            >
              <FormField
                control={dialogForm.control}
                name="customer_id"
                render={({ field }) => <CustomerCombobox field={field} label="Client *" />}
              />

              <FormField
                control={dialogForm.control}
                name="car_id"
                render={({ field }) => (
                  <CarCombobox
                    field={field}
                    label="Mașină"
                    statuses={['available', 'reserved', 'sold_pending']}
                    clearable
                  />
                )}
              />

              {needsPrice && (
                <>
                  <div className="space-y-2">
                    <Label>Preț vânzare (RON)</Label>
                    <Input type="number" placeholder="0" {...dialogForm.register('price')} />
                  </div>
                  <div className="space-y-2">
                    <Label>Metodă de plată</Label>
                    <FormField
                      control={dialogForm.control}
                      name="payment_method"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="cash">Numerar</SelectItem>
                            <SelectItem value="bank_transfer">Transfer bancar</SelectItem>
                            <SelectItem value="leasing">Leasing</SelectItem>
                            <SelectItem value="credit">Credit bancar</SelectItem>
                            <SelectItem value="rate">Rate dealer</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Anulează
                </Button>
                <Button
                  type="submit"
                  disabled={!watchedCustomerId}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <FileOutput className="mr-2 h-4 w-4" />
                  Generează
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};
