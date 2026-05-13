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
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type ServiceDocument,
  useServiceDocuments,
  useServiceDocumentSignedUrl,
} from '@/hooks/useServiceDocuments';
import { cn } from '@/lib/utils';

interface ServiceDocumenteDetailTabProps {
  serviceOrderId: string;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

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

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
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
  doc: ServiceDocument;
  onDelete: (id: string) => void;
}) {
  const isImage = isImageFile(doc.file_type, doc.file_name);
  // Bucket is private — fetch a signed URL (50 min cache, 60 min TTL). Falls
  // back to legacy file_url for pre-backfill rows.
  const path = doc.storage_path ?? doc.file_url;
  const { data: signedUrl } = useServiceDocumentSignedUrl(path);
  const href = signedUrl ?? '#';
  return (
    <div className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group">
      <div className="flex items-center justify-between gap-3">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!signedUrl}
          className="min-w-0 flex-1 flex items-center gap-3 cursor-pointer"
        >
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
            <span className="text-sm font-medium truncate block">{doc.file_name}</span>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {doc.file_size && <span>{formatFileSize(doc.file_size)}</span>}
              {doc.file_size && <span>·</span>}
              <Calendar className="h-3 w-3" />
              <span>{formatDate(doc.created_at)}</span>
            </div>
          </div>
        </a>
        <div className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Descarcă"
            disabled={!signedUrl}
            onClick={() => signedUrl && window.open(signedUrl, '_blank', 'noopener,noreferrer')}
          >
            <Download className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Șterge"
            onClick={() => onDelete(doc.id)}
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
    <button
      type="button"
      aria-label="Zona de upload fișiere"
      className={cn(
        'w-full relative border-2 border-dashed rounded-xl bg-muted/30 py-8 px-6 text-center transition-all duration-200 cursor-pointer',
        isDragOver
          ? 'border-primary bg-primary/5 scale-[1.01]'
          : 'border-muted-foreground/20 hover:border-primary/40 hover:bg-muted/30',
        isUploading && 'pointer-events-none opacity-60'
      )}
      onClick={() => fileInputRef.current?.click()}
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
    </button>
  );
}

export function ServiceDocumenteDetailTab({
  serviceOrderId,
}: ServiceDocumenteDetailTabProps) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { documents, isLoading, uploadDocument, deleteDocument } =
    useServiceDocuments(serviceOrderId);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
      if (!ACCEPTED_EXTENSIONS.has(ext)) {
        toast.error(`${file.name} — tip de fișier neacceptat`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} depășește limita de 25MB`);
        continue;
      }
      uploadDocument.mutate(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} depășește limita de 25MB`);
        continue;
      }
      uploadDocument.mutate(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteDocument = (docId: string) => {
    if (!window.confirm('Ești sigur că vrei să ștergi acest document?')) return;
    deleteDocument.mutate(docId);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top card — generated documents (placeholder until wiring to contracts) */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documente
          </h3>
          <Button
            size="sm"
            className="h-8 text-sm"
            onClick={() => navigate('/documente/nou')}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Document
          </Button>
        </div>
        <p className="text-sm text-muted-foreground py-4 text-center">
          Niciun document generat. Documentele legate de service vor apărea automat aici.
        </p>
      </div>

      {/* Bottom card — uploaded files */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-primary" />
            Fișiere încărcate
          </h3>
        </div>

        {isLoading ? (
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

        <div className="max-w-sm mx-auto mt-4">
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
