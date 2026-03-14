import { useRef, useState, useCallback, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Paperclip,
  Download,
  Trash2,
  Upload,
  FileText,
  Image,
  FileSpreadsheet,
  File,
  Loader2,
  ClipboardPaste,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useTaskAttachments, TaskAttachment } from '@/hooks/useTaskAttachments';
import { supabase } from '@/integrations/supabase/client';

interface TaskAttachmentsProps {
  taskId: string;
}

const ACCEPTED_TYPES =
  'image/jpeg,image/png,image/gif,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

function getFileIcon(fileType: string) {
  if (fileType.startsWith('image/')) return Image;
  if (fileType.includes('pdf') || fileType.includes('word') || fileType.includes('document'))
    return FileText;
  if (fileType.includes('excel') || fileType.includes('spreadsheet') || fileType.includes('csv'))
    return FileSpreadsheet;
  return File;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Thumbnail for image attachments — loads a signed URL on mount */
function ImageThumbnail({ storagePath }: { storagePath: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.storage
      .from('task-attachments')
      .createSignedUrl(storagePath, 3600)
      .then(({ data }) => {
        if (!cancelled && data?.signedUrl) setUrl(data.signedUrl);
      });
    return () => { cancelled = true; };
  }, [storagePath]);

  if (!url) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted/80 text-muted-foreground dark:bg-muted">
        <Image className="h-4 w-4" />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt=""
      className="h-10 w-10 shrink-0 rounded-md object-cover bg-muted"
    />
  );
}

export function TaskAttachments({ taskId }: TaskAttachmentsProps) {
  const { profile } = useAuth();
  const { attachments, isLoading, uploadAttachment, deleteAttachment, downloadAttachment, viewAttachment } =
    useTaskAttachments(taskId);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      Array.from(files).forEach((file) => {
        if (file.size > MAX_FILE_SIZE) return;
        uploadAttachment.mutate(file);
      });
    },
    [uploadAttachment]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  // Paste handler (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }

      if (files.length > 0) {
        e.preventDefault();
        files.forEach((file) => {
          if (file.size > MAX_FILE_SIZE) return;
          uploadAttachment.mutate(file);
        });
      }
    };

    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [uploadAttachment]);

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-5 w-40" />
        {[1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-md shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Atașamente
          </span>
          {attachments.length > 0 && (
            <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-medium rounded-md">
              {attachments.length}
            </Badge>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs gap-1.5 rounded-md"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadAttachment.isPending}
        >
          {uploadAttachment.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          {uploadAttachment.isPending ? 'Se încarcă...' : 'Încarcă'}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Content area with drag support */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {/* Drag overlay */}
        {isDragging && (
          <div className="flex flex-col items-center justify-center py-8 text-primary rounded-md border border-dashed border-primary bg-primary/5 dark:bg-primary/10">
            <Upload className="h-6 w-6 mb-1.5" />
            <p className="text-sm font-medium">Eliberează pentru a încărca</p>
          </div>
        )}

        {/* Empty state */}
        {!isDragging && attachments.length === 0 && (
          <button
            type="button"
            className="flex flex-col items-center justify-center py-8 text-muted-foreground w-full hover:text-foreground/70 transition-colors cursor-pointer rounded-md border border-dashed border-muted"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm font-medium">Trage fișiere, lipește sau click pentru a încărca</p>
            <p className="text-xs mt-1.5 opacity-60 flex items-center gap-1.5">
              <ClipboardPaste className="h-3 w-3" />
              Ctrl+V pentru a lipi din clipboard
            </p>
            <p className="text-xs mt-1 opacity-50">Max 10MB · JPG, PNG, PDF, Word, Excel, CSV</p>
          </button>
        )}

        {/* Attachment list */}
        {!isDragging && attachments.length > 0 && (
          <div className="rounded-md border divide-y divide-border">
            {attachments.map((attachment) => {
              const isImage = attachment.file_type.startsWith('image/');
              const IconComponent = getFileIcon(attachment.file_type);
              return (
                <div
                  key={attachment.id}
                  className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50 transition-colors"
                >
                  {/* Thumbnail or icon */}
                  {isImage ? (
                    <ImageThumbnail storagePath={attachment.storage_path} />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted/80 text-muted-foreground dark:bg-muted">
                      <IconComponent className="h-4 w-4" />
                    </div>
                  )}

                  {/* File info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{attachment.file_name}</p>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{formatFileSize(attachment.file_size)}</span>
                      <span className="opacity-40">·</span>
                      <span className="truncate">
                        {attachment.uploader?.full_name ?? 'Necunoscut'}
                      </span>
                      <span className="opacity-40">·</span>
                      <span className="shrink-0">
                        {formatDistanceToNow(new Date(attachment.created_at), {
                          addSuffix: true,
                          locale: ro,
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Actions — always visible */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-md text-muted-foreground hover:text-foreground"
                      onClick={() => viewAttachment(attachment)}
                      title="Vizualizează"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-md text-muted-foreground hover:text-foreground"
                      onClick={() => downloadAttachment(attachment)}
                      title="Descarcă"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    {attachment.uploaded_by === profile?.id && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-md text-muted-foreground hover:text-destructive"
                        onClick={() => deleteAttachment.mutate(attachment)}
                        disabled={deleteAttachment.isPending}
                        title="Șterge"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload progress indicator */}
      {uploadAttachment.isPending && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Se încarcă fișierul...</span>
        </div>
      )}
    </div>
  );
}
