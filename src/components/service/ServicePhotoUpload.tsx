import { ImagePlus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  onUpdateExistingDescription,
}: {
  label: string;
  existingPhotos: ServicePhoto[];
  pendingPhotos: PendingPhoto[];
  photoType: 'before' | 'after';
  onAddFiles: (files: File[], type: 'before' | 'after') => void;
  onDeleteExisting: (photoId: string) => void;
  onRemovePending: (pendingId: string) => void;
  onUpdateExistingDescription: (photoId: string, description: string) => void;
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
    // If relatedTarget is null (left browser) or outside dropzone → stop dragging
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
      className="space-y-2"
      ref={dropZoneRef}
      tabIndex={-1}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <span className="text-sm font-medium text-muted-foreground">{label}</span>

      {hasPhotos && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {/* Existing photos (from DB — only when editing) */}
          {existingPhotos.map((photo) => (
            <div key={photo.id} className="rounded-md border overflow-hidden group">
              <div className="relative aspect-video">
                {photo.url ? (
                  <img
                    src={photo.url}
                    alt={photo.description || 'Fotografie service'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-muted animate-pulse" />
                )}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-md bg-white/90 text-destructive hover:bg-white hover:text-destructive"
                    onClick={() => onDeleteExisting(photo.id)}
                    aria-label="Șterge fotografia"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <Input
                type="text"
                defaultValue={photo.description || ''}
                placeholder="Adaugă descriere..."
                className="text-xs border-0 border-t rounded-none px-2 py-1 h-7 focus-visible:ring-0 focus-visible:ring-offset-0"
                aria-label="Descriere fotografie"
                onBlur={(e) => {
                  const newDesc = e.target.value.trim();
                  if (newDesc !== (photo.description || '')) {
                    onUpdateExistingDescription(photo.id, newDesc);
                  }
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </div>
          ))}

          {/* Pending photos (local — not yet uploaded) */}
          {pendingPhotos.map((photo) => (
            <div key={photo.id} className="rounded-md border overflow-hidden group relative">
              <div className="relative aspect-video">
                <img
                  src={photo.previewUrl}
                  alt={photo.description || 'Fotografie nouă'}
                  className="w-full h-full object-cover"
                />
                {/* "New" badge */}
                <span className="absolute top-1 left-1 bg-primary text-primary-foreground text-[10px] font-medium px-1.5 py-0.5 rounded">
                  Nouă
                </span>
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-md bg-white/90 text-destructive hover:bg-white hover:text-destructive"
                    onClick={() => onRemovePending(photo.id)}
                    aria-label="Elimină fotografia"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {/* Uncontrolled input — saves on blur, avoids per-keystroke re-render */}
              <Input
                type="text"
                defaultValue={photo.description}
                placeholder="Adaugă descriere..."
                className="text-xs border-0 border-t rounded-none px-2 py-1 h-7 focus-visible:ring-0 focus-visible:ring-offset-0"
                aria-label="Descriere fotografie"
                onBlur={(e) => {
                  // Store description in pending photo data attribute for form submit
                  const newDesc = e.target.value.trim();
                  photo.description = newDesc;
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </div>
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
  const { photos, isLoading, updatePhoto, deletePhoto } = useServicePhotos(serviceOrderId);
  const prevPendingRef = useRef<PendingPhoto[]>([]);

  // Cleanup objectURLs for removed pending photos (handles parent clearing state)
  useEffect(() => {
    const _prevIds = new Set(prevPendingRef.current.map((p) => p.id));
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

  // Loading skeleton only when editing and fetching existing photos
  if (serviceOrderId && isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 rounded-md bg-muted animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="aspect-video rounded-md bg-muted animate-pulse" />
          <div className="aspect-video rounded-md bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  const existingBefore = (photos || []).filter((p) => p.photo_type === 'before');
  const existingAfter = (photos || []).filter((p) => p.photo_type === 'after');
  const pendingBefore = pendingPhotos.filter((p) => p.photoType === 'before');
  const pendingAfter = pendingPhotos.filter((p) => p.photoType === 'after');

  // ─── Add files (local pending) ───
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

  // ─── Remove pending (local) ───
  const handleRemovePending = (pendingId: string) => {
    onPendingChange(pendingPhotos.filter((p) => p.id !== pendingId));
    // objectURL cleanup handled by the useEffect above
  };

  // ─── Existing photo actions (only available when editing) ───
  const handleDeleteExisting = (photoId: string) => {
    deletePhoto.mutate(photoId);
  };

  const handleUpdateExistingDescription = (photoId: string, description: string) => {
    updatePhoto.mutate({ photoId, description });
  };

  return (
    <div className="space-y-6">
      <PhotoSection
        label="Fotografii Înainte"
        existingPhotos={existingBefore}
        pendingPhotos={pendingBefore}
        photoType="before"
        onAddFiles={handleAddFiles}
        onDeleteExisting={handleDeleteExisting}
        onRemovePending={handleRemovePending}
        onUpdateExistingDescription={handleUpdateExistingDescription}
      />

      <PhotoSection
        label="Fotografii După"
        existingPhotos={existingAfter}
        pendingPhotos={pendingAfter}
        photoType="after"
        onAddFiles={handleAddFiles}
        onDeleteExisting={handleDeleteExisting}
        onRemovePending={handleRemovePending}
        onUpdateExistingDescription={handleUpdateExistingDescription}
      />
    </div>
  );
}
