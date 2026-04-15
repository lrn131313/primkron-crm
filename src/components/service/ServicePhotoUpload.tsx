import { Calendar, Camera, Download, ImagePlus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { type ServicePhoto, useServicePhotos } from '@/hooks/useServicePhotos';

// ============================================================================
// TYPES
// ============================================================================

export interface PendingPhoto {
  id: string;
  file: File;
  photoType: 'before' | 'after';
  description: string;
  previewUrl: string;
}

interface ServicePhotoUploadProps {
  serviceOrderId: string | null;
  pendingPhotos: PendingPhoto[];
  onPendingChange: (photos: PendingPhoto[]) => void;
}

// ============================================================================
// CONSTANTS & HELPERS
// ============================================================================

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp';
const ACCEPTED_REGEX = /^image\/(jpeg|png|webp)$/;

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function basename(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

/** Validate multiple files, return only valid ones. Aggregates toast errors. */
function validateFiles(files: File[]): File[] {
  const valid: File[] = [];
  let badFormat = 0;
  let tooLarge = 0;
  for (const file of files) {
    if (!ACCEPTED_REGEX.test(file.type)) {
      badFormat++;
    } else if (file.size > MAX_FILE_SIZE) {
      tooLarge++;
    } else {
      valid.push(file);
    }
  }
  if (badFormat > 0) {
    toast.error(
      `${badFormat} ${badFormat === 1 ? 'fișier cu format neacceptat' : 'fișiere cu format neacceptat'}. Folosește JPEG, PNG sau WebP.`
    );
  }
  if (tooLarge > 0) {
    toast.error(
      `${tooLarge} ${tooLarge === 1 ? 'fișier depășește' : 'fișiere depășesc'} limita de 5MB.`
    );
  }
  return valid;
}

// ============================================================================
// ROW: existing photo (persisted)
// ============================================================================

function ExistingPhotoRow({
  photo,
  onDelete,
}: {
  photo: ServicePhoto;
  onDelete: (photoId: string) => void;
}) {
  const displayName = photo.file_name || basename(photo.storage_path) || 'Fotografie';
  return (
    <div
      className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group cursor-pointer"
      onClick={() => photo.url && window.open(photo.url, '_blank', 'noopener,noreferrer')}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          {photo.url ? (
            <img
              src={photo.url}
              alt={displayName}
              className="h-10 w-10 rounded-md object-cover shrink-0 border border-border/50"
            />
          ) : (
            <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center shrink-0">
              <Camera className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <span className="text-sm font-medium truncate block">{displayName}</span>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {photo.file_size ? <span>{formatFileSize(photo.file_size)}</span> : null}
              {photo.file_size ? <span>·</span> : null}
              <Calendar className="h-3 w-3" />
              <span>{formatDate(photo.created_at)}</span>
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
              if (photo.url) window.open(photo.url, '_blank', 'noopener,noreferrer');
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
              onDelete(photo.id);
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// ROW: pending photo (local, pre-upload)
// ============================================================================

function PendingPhotoRow({
  photo,
  onRemove,
}: {
  photo: PendingPhoto;
  onRemove: (pendingId: string) => void;
}) {
  return (
    <div className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          <img
            src={photo.previewUrl}
            alt={photo.file.name}
            className="h-10 w-10 rounded-md object-cover shrink-0 border border-border/50"
          />
          <div className="min-w-0">
            <span className="text-sm font-medium truncate block">{photo.file.name}</span>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>{formatFileSize(photo.file.size)}</span>
              <span>·</span>
              <span className="text-primary font-medium">Nouă</span>
            </div>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Elimină"
            onClick={() => onRemove(photo.id)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PHOTO SECTION (before / after)
// ============================================================================

function PhotoSection({
  label,
  existingPhotos,
  pendingPhotos,
  photoType,
  onAddFiles,
  onDeleteExisting,
  onRemovePending,
}: {
  label: string;
  existingPhotos: ServicePhoto[];
  pendingPhotos: PendingPhoto[];
  photoType: 'before' | 'after';
  onAddFiles: (files: File[], type: 'before' | 'after') => void;
  onDeleteExisting: (photoId: string) => void;
  onRemovePending: (pendingId: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const valid = validateFiles(Array.from(fileList));
    if (valid.length > 0) onAddFiles(valid, photoType);
    e.target.value = '';
  };

  // ─── Drag & Drop ───
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      !e.relatedTarget ||
      !(e.relatedTarget instanceof Node) ||
      !dropZoneRef.current?.contains(e.relatedTarget)
    ) {
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const fileList = e.dataTransfer.files;
      if (!fileList || fileList.length === 0) return;
      const valid = validateFiles(Array.from(fileList));
      if (valid.length > 0) onAddFiles(valid, photoType);
    },
    [onAddFiles, photoType]
  );

  // ─── Paste (Ctrl+V) ───
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (
        !dropZoneRef.current?.contains(document.activeElement) &&
        document.activeElement !== dropZoneRef.current
      )
        return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      const valid = validateFiles(imageFiles);
      if (valid.length > 0) {
        e.preventDefault();
        onAddFiles(valid, photoType);
      }
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [onAddFiles, photoType]);

  const hasPhotos = existingPhotos.length > 0 || pendingPhotos.length > 0;

  return (
    <div
      className="flex flex-col gap-3"
      ref={dropZoneRef}
      tabIndex={-1}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <span className="text-sm font-medium">{label}</span>

      {hasPhotos && (
        <div className="flex flex-col gap-3">
          {existingPhotos.map((photo) => (
            <ExistingPhotoRow key={photo.id} photo={photo} onDelete={onDeleteExisting} />
          ))}
          {pendingPhotos.map((photo) => (
            <PendingPhotoRow key={photo.id} photo={photo} onRemove={onRemovePending} />
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      <button
        type="button"
        className={`flex w-full items-center justify-center gap-2 rounded-md border border-dashed p-4 cursor-pointer transition-colors ${
          isDragging ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted/50'
        }`}
        onClick={() => fileInputRef.current?.click()}
      >
        <ImagePlus className="h-5 w-5 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">
          {isDragging ? 'Lasă fișierele aici' : 'Adaugă foto (click, drag & drop sau Ctrl+V)'}
        </span>
      </button>
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function ServicePhotoUpload({
  serviceOrderId,
  pendingPhotos,
  onPendingChange,
}: ServicePhotoUploadProps) {
  const { photos, isLoading, deletePhoto } = useServicePhotos(serviceOrderId);
  const prevPendingRef = useRef<PendingPhoto[]>([]);

  // Cleanup objectURLs for removed pending photos
  useEffect(() => {
    const currIds = new Set(pendingPhotos.map((p) => p.id));
    for (const prev of prevPendingRef.current) {
      if (!currIds.has(prev.id)) {
        URL.revokeObjectURL(prev.previewUrl);
      }
    }
    prevPendingRef.current = pendingPhotos;
  }, [pendingPhotos]);

  // Cleanup all objectURLs on unmount
  useEffect(() => {
    return () => {
      prevPendingRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  if (serviceOrderId && isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-6 w-32 rounded-md bg-muted animate-pulse" />
        <div className="flex flex-col gap-3">
          <div className="h-16 rounded-md bg-muted animate-pulse" />
          <div className="h-16 rounded-md bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  const existingBefore = (photos || []).filter((p) => p.photo_type === 'before');
  const existingAfter = (photos || []).filter((p) => p.photo_type === 'after');
  const pendingBefore = pendingPhotos.filter((p) => p.photoType === 'before');
  const pendingAfter = pendingPhotos.filter((p) => p.photoType === 'after');

  const handleAddFiles = (files: File[], photoType: 'before' | 'after') => {
    const newPending: PendingPhoto[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      photoType,
      description: '',
      previewUrl: URL.createObjectURL(file),
    }));
    onPendingChange([...pendingPhotos, ...newPending]);
    if (files.length > 1) {
      toast.success(`${files.length} fotografii adăugate.`);
    }
  };

  const handleRemovePending = (pendingId: string) => {
    onPendingChange(pendingPhotos.filter((p) => p.id !== pendingId));
  };

  const handleDeleteExisting = (photoId: string) => {
    deletePhoto.mutate(photoId);
  };

  return (
    <div className="flex flex-col gap-5">
      <PhotoSection
        label="Fotografii Înainte"
        existingPhotos={existingBefore}
        pendingPhotos={pendingBefore}
        photoType="before"
        onAddFiles={handleAddFiles}
        onDeleteExisting={handleDeleteExisting}
        onRemovePending={handleRemovePending}
      />

      <PhotoSection
        label="Fotografii După"
        existingPhotos={existingAfter}
        pendingPhotos={pendingAfter}
        photoType="after"
        onAddFiles={handleAddFiles}
        onDeleteExisting={handleDeleteExisting}
        onRemovePending={handleRemovePending}
      />
    </div>
  );
}
