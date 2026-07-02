import {
  Calendar,
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileType,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { DocumentTypeTagSelect } from '@/components/documents/DocumentTypeTagSelect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type Contract,
  type ContractStatus,
  getContractTypeInfo,
  useContracts,
} from '@/hooks/useContracts';
import {
  type CustomerDocument,
  useCustomerDocumentSignedUrl,
  useCustomerDocuments,
} from '@/hooks/useCustomerDocuments';
import { useContractPdfDownload } from '@/hooks/useServerPdf';
import { cn } from '@/lib/utils';

interface DocumentsTabProps {
  customerId: string;
  enabled: boolean;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

const ACCEPTED_TYPES = [
  '.pdf',
  '.docx',
  '.doc',
  '.odt',
  '.txt',
  '.xlsx',
  '.xls',
  '.csv',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.tiff',
  '.bmp',
].join(',');

const ACCEPTED_EXTENSIONS = new Set(ACCEPTED_TYPES.split(',').map((ext) => ext.toLowerCase()));

const CONTRACT_STATUS_STYLES: Record<string, { label: string; color: string }> = {
  draft: {
    label: 'Ciornă',
    color: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300',
  },
  generated: {
    label: 'Generat',
    color: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300',
  },
  signed: {
    label: 'Semnat',
    color: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300',
  },
  cancelled: {
    label: 'Anulat',
    color: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300',
  },
};

function getStatusStyle(status: ContractStatus) {
  return CONTRACT_STATUS_STYLES[status] ?? CONTRACT_STATUS_STYLES.draft;
}

interface DocumentGroup {
  key: string;
  label: string;
  isAlte: boolean;
  contracts: Contract[];
}

function groupContracts(contracts: Contract[]): DocumentGroup[] {
  const byCarId = new Map<string, Contract[]>();
  const noCarDocs: Contract[] = [];

  for (const c of contracts) {
    if (c.car_id && c.car) {
      const existing = byCarId.get(c.car_id) ?? [];
      existing.push(c);
      byCarId.set(c.car_id, existing);
    } else {
      noCarDocs.push(c);
    }
  }

  const groups: DocumentGroup[] = [];

  for (const [carId, docs] of byCarId) {
    const car = docs[0].car;
    if (!car) continue;
    groups.push({
      key: carId,
      label: `${car.make} ${car.model} ${car.year}`,
      isAlte: false,
      contracts: docs,
    });
  }

  // Sort car groups by most recent document first
  groups.sort((a, b) => {
    const aDate = a.contracts[0]?.updated_at ?? '';
    const bDate = b.contracts[0]?.updated_at ?? '';
    return bDate.localeCompare(aDate);
  });

  // Always add "Alte documente" group at the end
  groups.push({
    key: '__alte__',
    label: 'Alte documente',
    isAlte: true,
    contracts: noCarDocs,
  });

  return groups;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function DocumentEntry({ contract }: { contract: Contract }) {
  const navigate = useNavigate();
  const status = getStatusStyle(contract.status);
  // pdf_url is a storage PATH into the private contract-files bucket — it
  // must go through the signed-URL download hook, never window.open directly.
  const pdfDownload = useContractPdfDownload();

  return (
    <div
      className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group cursor-pointer"
      onClick={() => navigate(`/documente/${contract.id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') navigate(`/documente/${contract.id}`);
      }}
      role="button"
      tabIndex={0}
      aria-label={`Document: ${contract.document_type || 'contract'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center shrink-0">
            <FileText className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium truncate">
                {contract.contract_number || 'Fără număr'}
              </span>
              <ContractTypeBadge type={contract.document_type} />
              <Badge variant="outline" className={cn('rounded-md', status.color)}>
                {status.label}
              </Badge>
            </div>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Vizualizează"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/documente/${contract.id}`);
            }}
          >
            <Eye className="h-4 w-4" />
          </Button>
          {contract.pdf_url && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Descarcă PDF"
              disabled={pdfDownload.isPending}
              onClick={(e) => {
                e.stopPropagation();
                pdfDownload.mutate({ contract });
              }}
            >
              {pdfDownload.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Editează"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/documente/${contract.id}`);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function isImageFile(fileType: string | null, fileName: string): boolean {
  if (fileType?.startsWith('image/')) return true;
  const ext = fileName.split('.').pop()?.toLowerCase();
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tiff', 'heic'].includes(ext || '');
}

function getFileIcon(fileName: string) {
  const ext = fileName.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'pdf':
      return { Icon: FileText, color: 'text-red-500', bg: 'bg-red-50 dark:bg-red-950/30' };
    case 'doc':
    case 'docx':
      return { Icon: FileType, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-950/30' };
    case 'xls':
    case 'xlsx':
    case 'csv':
      return {
        Icon: FileSpreadsheet,
        color: 'text-green-500',
        bg: 'bg-green-50 dark:bg-green-950/30',
      };
    default:
      return { Icon: Paperclip, color: 'text-muted-foreground', bg: 'bg-muted' };
  }
}

function UploadedDocumentEntry({
  doc,
  onDelete,
}: {
  doc: CustomerDocument;
  onDelete: (id: string) => void;
}) {
  const isImage = isImageFile(doc.file_type, doc.file_name);
  // Bucket is private (CUST-D1) — fetch a short-lived signed URL keyed by
  // storage_path. Cached ~50min under the 1h TTL so remounts (scroll, tab
  // switch) don't re-hit Storage.
  const { data: signedUrl } = useCustomerDocumentSignedUrl(doc);
  const open = () => {
    if (signedUrl) window.open(signedUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group cursor-pointer"
      onClick={open}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          {/* Thumbnail preview for images, icon for others */}
          {isImage && signedUrl ? (
            <img
              src={signedUrl}
              alt={doc.file_name}
              className="h-10 w-10 rounded-md object-cover shrink-0 border border-border/50"
            />
          ) : (
            (() => {
              const { Icon, color, bg } = getFileIcon(doc.file_name);
              return (
                <div
                  className={`h-10 w-10 rounded-md ${bg} flex items-center justify-center shrink-0`}
                >
                  <Icon className={`h-5 w-5 ${color}`} />
                </div>
              );
            })()
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium truncate">{doc.file_name}</span>
              {doc.crm_document_type && (
                <Badge variant="secondary" className="rounded-md text-[10px] py-0 px-1.5 h-4">
                  {getContractTypeInfo(doc.crm_document_type).label}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {doc.file_size && <span>{formatFileSize(doc.file_size)}</span>}
              {doc.file_size && <span>·</span>}
              <Calendar className="h-3 w-3" />
              <span>{formatDate(doc.created_at)}</span>
            </div>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Descarcă"
            onClick={(e) => {
              e.stopPropagation();
              open();
            }}
          >
            <Download className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Șterge"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(doc.id);
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function UploadZone({
  isUploading,
  onFileSelect,
  onDrop,
  fileInputRef,
}: {
  isUploading: boolean;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDrop: (e: React.DragEvent) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounter = useRef(0);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Zona de upload fișiere"
      className={cn(
        'relative border-2 border-dashed rounded-xl bg-muted/30 py-8 px-6 text-center transition-all duration-200 cursor-pointer',
        isDragOver
          ? 'border-primary bg-primary/5 scale-[1.01]'
          : 'border-muted-foreground/20 hover:border-primary/40 hover:bg-muted/30',
        isUploading && 'pointer-events-none opacity-60'
      )}
      onClick={() => fileInputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        dragCounter.current++;
        setIsDragOver(true);
      }}
      onDragLeave={() => {
        dragCounter.current--;
        if (dragCounter.current <= 0) {
          dragCounter.current = 0;
          setIsDragOver(false);
        }
      }}
      onDrop={(e) => {
        dragCounter.current = 0;
        setIsDragOver(false);
        onDrop(e);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        multiple
        accept={ACCEPTED_TYPES}
        onChange={onFileSelect}
      />
      {isUploading ? (
        <div className="flex flex-col items-center gap-2">
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Loader2 className="h-5 w-5 text-primary animate-spin" />
          </div>
          <p className="text-sm font-medium text-foreground">Se încarcă...</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <div
            className={cn(
              'h-10 w-10 rounded-full flex items-center justify-center transition-colors',
              isDragOver ? 'bg-primary/15' : 'bg-muted'
            )}
          >
            <Upload
              className={cn(
                'h-5 w-5 transition-colors',
                isDragOver ? 'text-primary' : 'text-muted-foreground'
              )}
            />
          </div>
          <div>
            <p className="text-sm text-foreground">
              <span className="font-medium text-primary">Alege fișiere</span> sau trage aici
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              PDF, DOCX, XLSX, JPG, PNG · max 25MB
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function DocumentsTab({ customerId, enabled }: DocumentsTabProps) {
  const navigate = useNavigate();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [uploadType, setUploadType] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: allContracts = [], isLoading, isError } = useContracts({ customerId });
  const contracts = allContracts.filter((c) => c.document_type !== 'test_drive');

  const {
    documents,
    isLoading: docsLoading,
    uploadDocument,
    deleteDocument,
  } = useCustomerDocuments(customerId, { enabled });

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const uploadFiles = (files: File[]) => {
    let uploaded = 0;
    for (const file of files) {
      uploadDocument.mutate(
        { file, crmDocumentType: uploadType },
        {
          onSuccess: () => {
            uploaded += 1;
            // Reset the tag once the whole batch landed so the next upload
            // starts from the generic default again.
            if (uploaded === files.length) setUploadType(null);
          },
        }
      );
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const files: File[] = [];
    for (const file of Array.from(e.dataTransfer.files)) {
      const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
      if (!ACCEPTED_EXTENSIONS.has(ext)) {
        toast.error(`${file.name} — tip de fișier neacceptat`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} depășește limita de 25MB`);
        continue;
      }
      files.push(file);
    }
    uploadFiles(files);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = [];
    for (const file of Array.from(e.target.files || [])) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} depășește limita de 25MB`);
        continue;
      }
      files.push(file);
    }
    uploadFiles(files);
    // Reset input so the same file can be selected again
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteDocument = (docId: string) => {
    if (!window.confirm('Ești sigur că vrei să ștergi acest document?')) return;
    deleteDocument.mutate(docId);
  };

  if (!enabled) return null;

  if (isError)
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          A apărut o eroare la încărcarea documentelor.
        </p>
      </div>
    );

  const count = contracts.length;
  const totalCount = count + documents.length;
  const groups = groupContracts(contracts);
  const crmGroups = groups.filter((g) => !g.isAlte);

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-xl border border-border bg-card p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documente
          </h3>
          <Button
            size="sm"
            className="h-8 text-sm"
            onClick={() => navigate(`/documente/nou?customerId=${customerId}`)}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Document
          </Button>
        </div>

        {/* CRM Documents Content */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="rounded-md border border-border/60 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-4 w-48" />
              </div>
            ))}
          </div>
        ) : crmGroups.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Niciun document. Documentele legate de vânzări vor apărea automat aici.
          </p>
        ) : (
          <div className="space-y-3">
            {crmGroups.map((group) => {
              if (group.contracts.length === 0) return null;
              const collapsed = !!collapsedGroups[group.key];
              return (
                <div key={group.key}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={!collapsed}
                    className="w-full flex items-center justify-between py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" />
                      {group.label}
                      {group.contracts.length > 0 && (
                        <span className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                          ({group.contracts.length})
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3 w-3 transition-transform duration-200',
                        collapsed && '-rotate-90'
                      )}
                    />
                  </button>
                  {!collapsed && (
                    <div className="space-y-0.5">
                      {group.contracts.map((contract) => (
                        <DocumentEntry key={contract.id} contract={contract} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Separate card: Fișiere încărcate + Upload zone */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-primary" />
            Fișiere încărcate
          </h3>
        </div>

        {/* Uploaded documents list */}
        {docsLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
          </div>
        ) : documents.length > 0 ? (
          <div className="space-y-3">
            {documents.map((doc) => (
              <UploadedDocumentEntry key={doc.id} doc={doc} onDelete={handleDeleteDocument} />
            ))}
          </div>
        ) : null}

        {/* Upload zone — compact width */}
        <div className="max-w-sm mx-auto mt-4 space-y-2">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Tip document (opțional)
            </span>
            <DocumentTypeTagSelect
              value={uploadType}
              onChange={setUploadType}
              disabled={uploadDocument.isPending}
            />
          </div>
          <UploadZone
            isUploading={uploadDocument.isPending}
            onFileSelect={handleFileSelect}
            onDrop={handleDrop}
            fileInputRef={fileInputRef}
          />
        </div>
      </div>
    </div>
  );
}
