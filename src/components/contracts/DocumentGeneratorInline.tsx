import DOMPurify from 'dompurify';
import {
  Check,
  ChevronsUpDown,
  FileOutput,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import {
  type DocumentTemplate,
  generateTemplateHtml,
  type TemplateData,
} from '@/lib/documentTemplates';
import { cn } from '@/lib/utils';
import { DocumentsSidebar } from './DocumentsSidebar';

interface DocumentGeneratorInlineProps {
  initialCustomerId?: string;
}

export const DocumentGeneratorInline = ({ initialCustomerId }: DocumentGeneratorInlineProps) => {
  const { profile, dealershipId } = useAuth();
  const { customers = [] } = useCustomers();
  const { cars = [] } = useCars({});
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [generatedHtml, setGeneratedHtml] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [originalHtml, setOriginalHtml] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Generate dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogCustomerId, setDialogCustomerId] = useState('');
  const [dialogCarId, setDialogCarId] = useState('');
  const [dialogPrice, setDialogPrice] = useState('');
  const [dialogPaymentMethod, setDialogPaymentMethod] = useState('cash');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [carOpen, setCarOpen] = useState(false);

  // Sync original html
  useEffect(() => {
    setOriginalHtml(generatedHtml);
    setHasChanges(false);
  }, [generatedHtml]);

  const getCustomerName = (c: (typeof customers)[0]) => {
    if (c.customer_type === 'business') return c.company_name || '-';
    return `${c.first_name || ''} ${c.last_name || ''}`.trim() || '-';
  };

  const handleSelectTemplate = (template: DocumentTemplate) => {
    setSelectedTemplate(template);
    setGeneratedHtml(null);
  };

  const handleGenerateClick = () => {
    if (!selectedTemplate) return;
    setDialogCustomerId(initialCustomerId || '');
    setDialogCarId('');
    setDialogPrice('');
    setDialogPaymentMethod('cash');
    setIsDialogOpen(true);
  };

  const handleDialogGenerate = async () => {
    if (!selectedTemplate) return;
    setIsGenerating(true);
    setIsDialogOpen(false);

    try {
      const customer = customers.find((c) => c.id === dialogCustomerId);
      const car = cars.find((c) => c.id === dialogCarId);

      const customerName = customer
        ? customer.customer_type === 'business'
          ? customer.company_name || '-'
          : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '-'
        : '-';

      const data: TemplateData = {
        dealership: {
          company_name: profile?.dealership_name || 'Dealer Auto',
          cui: '-',
          reg_commerce: null,
          address: null,
          city: null,
          county: null,
          phone: null,
          email: profile?.email || '',
          iban: null,
          bank_name: null,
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
          sale_price: dialogPrice ? Number(dialogPrice) : 0,
          payment_method: dialogPaymentMethod,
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
          <div className="space-y-4 py-2">
            {/* Customer combobox */}
            <div className="space-y-2">
              <Label>Client *</Label>
              <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={customerOpen}
                    className="w-full justify-between font-normal"
                  >
                    {dialogCustomerId
                      ? getCustomerName(customers.find((c) => c.id === dialogCustomerId)!)
                      : 'Selectează clientul...'}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Caută client..." />
                    <CommandList>
                      <CommandEmpty>Niciun client găsit.</CommandEmpty>
                      <CommandGroup>
                        {customers.map((c) => (
                          <CommandItem
                            key={c.id}
                            value={`${c.id}-${getCustomerName(c)}`}
                            onSelect={() => {
                              setDialogCustomerId(c.id);
                              setCustomerOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4',
                                dialogCustomerId === c.id ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            {getCustomerName(c)}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Car combobox */}
            <div className="space-y-2">
              <Label>Mașină</Label>
              <Popover open={carOpen} onOpenChange={setCarOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={carOpen}
                    className="w-full justify-between font-normal"
                  >
                    {dialogCarId
                      ? (() => {
                          const car = cars.find((c) => c.id === dialogCarId);
                          return car
                            ? `${car.make} ${car.model} ${car.year ? `(${car.year})` : ''}`
                            : 'Selectează mașina...';
                        })()
                      : 'Selectează mașina...'}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Caută mașină..." />
                    <CommandList>
                      <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                      <CommandGroup>
                        {cars.map((c) => {
                          const label =
                            `${c.make} ${c.model} ${c.year ? `(${c.year})` : ''} ${c.stock_number ? `#${c.stock_number}` : ''}`.trim();
                          return (
                            <CommandItem
                              key={c.id}
                              value={`${c.id}-${label}`}
                              onSelect={() => {
                                setDialogCarId(c.id);
                                setCarOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  'mr-2 h-4 w-4',
                                  dialogCarId === c.id ? 'opacity-100' : 'opacity-0'
                                )}
                              />
                              {label}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Price fields for sale-type documents */}
            {needsPrice && (
              <>
                <div className="space-y-2">
                  <Label>Preț vânzare (RON)</Label>
                  <Input
                    type="number"
                    placeholder="0"
                    value={dialogPrice}
                    onChange={(e) => setDialogPrice(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Metodă de plată</Label>
                  <Select value={dialogPaymentMethod} onValueChange={setDialogPaymentMethod}>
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
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Anulează
            </Button>
            <Button
              onClick={handleDialogGenerate}
              disabled={!dialogCustomerId}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              <FileOutput className="mr-2 h-4 w-4" />
              Generează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
