import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  FileType,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { DocumentTypeTagSelect } from '@/components/documents/DocumentTypeTagSelect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  type ContractType,
  getContractTypeInfo,
} from '@/hooks/useContracts';
import {
  type SaleDocument,
  useSaleDocumentSignedUrl,
  useSaleDocuments,
} from '@/hooks/useSaleDocuments';
import { cn } from '@/lib/utils';
import { EmptyTabState } from './SaleDetailFields';

export interface SaleRelatedContract {
  id: string;
  contract_number: string | null;
  document_type: ContractType;
  status: ContractStatus | null;
  signed_date: string | null;
}

interface SaleDocumentsTabProps {
  saleId: string;
  customerId?: string | null;
  carId?: string | null;
  contracts: SaleRelatedContract[];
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

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  doc: SaleDocument;
  onDelete: (id: string) => void;
}) {
  const isImage = isImageFile(doc.file_type, doc.file_name);
  const { data: signedUrl } = useSaleDocumentSignedUrl(doc);
  const open = () => {
    if (signedUrl) window.open(signedUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: focusable button via inner controls
    // biome-ignore lint/a11y/noStaticElementInteractions: card click area
    <div
      className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group cursor-pointer"
      onClick={open}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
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
              <span>{format(new Date(doc.created_at), 'dd MMM yyyy', { locale: ro })}</span>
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
    // biome-ignore lint/a11y/useSemanticElements: cannot use <button> — contains a nested <input type="file">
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

export function SaleDocumentsTab({
  saleId,
  customerId,
  carId,
  contracts,
  enabled,
}: SaleDocumentsTabProps) {
  const navigate = useNavigate();
  const [uploadType, setUploadType] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    documents,
    isLoading: docsLoading,
    uploadDocument,
    deleteDocument,
  } = useSaleDocuments(saleId, { enabled });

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
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteDocument = (docId: string) => {
    if (!window.confirm('Ești sigur că vrei să ștergi acest document?')) return;
    deleteDocument.mutate(docId);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Card 1: Documente asociate (CRM contracts) */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documente asociate
          </h3>
          <Button
            size="sm"
            className="h-8 text-sm"
            onClick={() => navigate(`/documente/nou?customerId=${customerId}&carId=${carId}`)}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Document
          </Button>
        </div>
        {contracts.length === 0 ? (
          <EmptyTabState icon={FileText} message="Niciun document asociat." />
        ) : (
          <div className="space-y-2">
            {contracts.map((contract) => {
              const typeInfo = getContractTypeInfo(contract.document_type);
              const statusInfo = CONTRACT_STATUSES.find(
                (status) => status.value === contract.status
              );

              return (
                <button
                  type="button"
                  key={contract.id}
                  className="flex w-full items-center justify-between rounded-md border border-border/60 bg-muted/30 p-3 text-left transition-colors hover:bg-muted/50"
                  onClick={() => navigate(`/documente/${contract.id}`)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {contract.contract_number || '—'}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-muted-foreground">
                        {contract.signed_date && (
                          <>
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {format(new Date(contract.signed_date), 'dd MMM yyyy', {
                                locale: ro,
                              })}
                            </span>
                            <span className="text-muted-foreground/40">•</span>
                          </>
                        )}
                        <span>{typeInfo.label}</span>
                        <span className="text-muted-foreground/40">•</span>
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4">
                          {statusInfo?.label || contract.status || 'Ciornă'}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Card 2: Fișiere încărcate (user uploads) */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-primary" />
            Fișiere încărcate
          </h3>
        </div>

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
