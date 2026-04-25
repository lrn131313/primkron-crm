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
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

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
import { Button } from '@/components/ui/button';
import {
  type ContractAttachment,
  getAttachmentSignedUrl,
  useContractAttachments,
  useDeleteAttachment,
  useSignedAttachmentUrl,
  useUploadAttachment,
} from '@/features/test-drives/hooks/useTestDriveExtras';
import { cn } from '@/lib/utils';

interface Props {
  testDriveId: string;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const ACCEPTED_TYPES = ['.pdf', '.docx', '.doc', '.jpg', '.jpeg', '.png', '.webp'].join(',');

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

function AttachmentEntry({
  att,
  onDelete,
  onDownload,
}: {
  att: ContractAttachment;
  onDelete: () => void;
  onDownload: () => void;
}) {
  const isImage = isImageFile(att.file_type ?? null, att.file_name);
  const { data: signedUrl } = useSignedAttachmentUrl(isImage ? att.storage_path : null);
  const { Icon, color, bg } = getFileIcon(att.file_name);

  return (
    <div
      className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group cursor-pointer"
      onClick={onDownload}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onDownload();
      }}
      role="button"
      tabIndex={0}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          {isImage && signedUrl ? (
            <img
              src={signedUrl}
              alt={att.file_name}
              className="h-10 w-10 rounded-md object-cover shrink-0 border border-border/50"
            />
          ) : (
            <div className={`h-10 w-10 rounded-md ${bg} flex items-center justify-center shrink-0`}>
              <Icon className={`h-5 w-5 ${color}`} />
            </div>
          )}
          <div className="min-w-0">
            <span className="text-sm font-medium truncate block">{att.file_name}</span>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {att.file_size && <span>{formatFileSize(att.file_size)}</span>}
              {att.file_size && <span>·</span>}
              <Calendar className="h-3 w-3" />
              <span>
                {att.created_at
                  ? format(new Date(att.created_at), 'dd.MM.yyyy', { locale: ro })
                  : '—'}
              </span>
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
              onDownload();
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
              onDelete();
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
            <p className="text-xs text-muted-foreground mt-1">PDF, DOCX, JPG, PNG · max 25MB</p>
          </div>
        </div>
      )}
    </div>
  );
}

export function TestDriveDocumentsCard({ testDriveId }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: attachments = [] } = useContractAttachments(testDriveId);
  const upload = useUploadAttachment();
  const deleteAtt = useDeleteAttachment();
  const [pendingDelete, setPendingDelete] = useState<ContractAttachment | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} depășește limita de 25MB`);
        continue;
      }
      upload.mutate({ contractId: testDriveId, file });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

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
      upload.mutate({ contractId: testDriveId, file });
    }
  };

  const handleDownload = async (storagePath: string, fileName: string) => {
    const url = await getAttachmentSignedUrl(storagePath);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-primary" />
          Fișiere încărcate
        </h3>
      </div>

      {attachments.length > 0 && (
        <div className="space-y-3">
          {attachments.map((att) => (
            <AttachmentEntry
              key={att.id}
              att={att}
              onDelete={() => setPendingDelete(att)}
              onDownload={() => handleDownload(att.storage_path, att.file_name)}
            />
          ))}
        </div>
      )}

      <div className="max-w-sm mx-auto mt-4">
        <UploadZone
          isUploading={upload.isPending}
          onFileSelect={handleFileSelect}
          onDrop={handleDrop}
          fileInputRef={fileInputRef}
        />
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge documentul</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi <strong>{pendingDelete?.file_name}</strong>? Acțiunea nu
              poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (!pendingDelete) return;
                deleteAtt.mutate(
                  { id: pendingDelete.id, storagePath: pendingDelete.storage_path },
                  { onSettled: () => setPendingDelete(null) }
                );
              }}
              disabled={deleteAtt.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteAtt.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
