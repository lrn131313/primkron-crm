import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  FileType,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type ContractFile,
  useContractFileSignedUrl,
  useContractFiles,
} from '@/hooks/useContractFiles';
import { cn, safeFormatDate } from '@/lib/utils';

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

function bytesToHuman(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function getFileIcon(mime: string | null) {
  if (!mime) return FileText;
  if (mime.startsWith('image/')) return FileType;
  if (mime.includes('spreadsheet') || mime.includes('csv') || mime.includes('excel'))
    return FileSpreadsheet;
  return FileText;
}

interface UploadZoneProps {
  isUploading: boolean;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDrop: (e: React.DragEvent) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
}

function UploadZone({ isUploading, onFileSelect, onDrop, fileInputRef }: UploadZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounter = useRef(0);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard handler attached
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

interface FileEntryProps {
  file: ContractFile;
  onDelete: (fileId: string) => void;
}

function FileEntry({ file, onDelete }: FileEntryProps) {
  const Icon = getFileIcon(file.file_type);
  const sizeLabel = bytesToHuman(file.file_size);
  // Bucket is private (D-S1) — resolve via short-lived signed URL.
  const { data: signedUrl } = useContractFileSignedUrl(file.storage_path);
  return (
    <div className="group flex items-center gap-3 rounded-md border border-border/60 bg-muted/30 hover:bg-muted/50 transition-colors p-3">
      <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{file.file_name}</p>
        <div className="flex items-center gap-1.5 mt-0.5 text-xs text-muted-foreground">
          <Calendar className="h-3 w-3" />
          {safeFormatDate(file.created_at, 'd MMM yyyy, HH:mm')}
          {sizeLabel && (
            <>
              <span className="text-muted-foreground/40">•</span>
              <span>{sizeLabel}</span>
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          title="Descarcă"
          disabled={!signedUrl}
        >
          <a
            href={signedUrl ?? '#'}
            download={file.file_name}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive hover:text-destructive"
          title="Șterge"
          onClick={() => onDelete(file.id)}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

interface ContractFilesCardProps {
  contractId: string;
  enabled: boolean;
}

export function ContractFilesCard({ contractId, enabled }: ContractFilesCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { files, isLoading, uploadFile, deleteFile } = useContractFiles(contractId, { enabled });

  const submitFiles = (incoming: File[]) => {
    for (const file of incoming) {
      const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
      if (!ACCEPTED_EXTENSIONS.has(ext)) {
        toast.error(`${file.name} — tip de fișier neacceptat`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} depășește limita de 25MB`);
        continue;
      }
      uploadFile.mutate(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    submitFiles(Array.from(e.target.files || []));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    submitFiles(Array.from(e.dataTransfer.files));
  };

  const handleDelete = (fileId: string) => {
    if (!window.confirm('Ești sigur că vrei să ștergi acest fișier?')) return;
    deleteFile.mutate(fileId);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-primary" />
          Fișiere încărcate
          {files.length > 0 && (
            <span className="text-xs font-normal text-muted-foreground">({files.length})</span>
          )}
        </h3>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : files.length > 0 ? (
        <div className="space-y-2 mb-4">
          {files.map((file) => (
            <FileEntry key={file.id} file={file} onDelete={handleDelete} />
          ))}
        </div>
      ) : null}

      <div className="max-w-sm mx-auto mt-4">
        <UploadZone
          isUploading={uploadFile.isPending}
          onFileSelect={handleFileSelect}
          onDrop={handleDrop}
          fileInputRef={fileInputRef}
        />
      </div>
    </div>
  );
}
