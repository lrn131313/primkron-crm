import { Calendar, ImageIcon, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CarImage, PendingImage } from '@/hooks/useCarImages';
import { cn } from '@/lib/utils';

interface ImageGalleryUploaderProps {
  existingImages: CarImage[];
  pendingImages: PendingImage[];
  onAddFiles: (files: File[]) => void;
  onRemovePending: (id: string) => void;
  onSetPrimaryPending: (id: string) => void;
  onDeleteExisting: (image: CarImage) => void;
  onSetPrimaryExisting: (imageId: string) => void;
  isUploading?: boolean;
  isDeleting?: boolean;
  maxImages?: number;
  disabled?: boolean;
}

/**
 * Main-card uploader aligned with Customer DocumentsTab "Fișiere încărcate"
 * pattern (§2.2.5 main card + §2.2.6 sub-card entries + grey dropzone).
 *
 * Structure:
 *   [Main card: "Imagini" + ImageIcon]
 *     ├─ Sub-card entries (one per image, with thumbnail + actions)
 *     └─ Dashed grey upload dropzone
 */
export const ImageGalleryUploader = ({
  existingImages,
  pendingImages,
  onAddFiles,
  onRemovePending,
  onSetPrimaryPending,
  onDeleteExisting,
  onSetPrimaryExisting,
  isUploading,
  isDeleting,
  maxImages = 10,
  disabled,
}: ImageGalleryUploaderProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounter = useRef(0);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLButtonElement>) => {
      e.preventDefault();
      dragCounter.current = 0;
      setIsDragOver(false);
      const files = Array.from(e.dataTransfer.files).filter((file) =>
        file.type.startsWith('image/')
      );
      if (files.length > 0) {
        onAddFiles(files);
      }
    },
    [onAddFiles]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) {
        onAddFiles(files);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [onAddFiles]
  );

  const totalImages = existingImages.length + pendingImages.length;
  const canAddMore = totalImages < maxImages;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-primary" />
          Imagini
        </h3>
        <span className="text-xs text-muted-foreground">
          {totalImages} / {maxImages}
        </span>
      </div>

      {/* Uploaded images list (entries) */}
      {totalImages > 0 && (
        <div className="space-y-3 mb-4">
          {existingImages.map((image, idx) => (
            <ImageEntry
              key={image.id}
              thumbnailUrl={image.image_url}
              label={`Imagine ${idx + 1}`}
              isPrimary={!!image.is_primary}
              fileSize={null}
              createdAt={image.created_at}
              onSetPrimary={() => onSetPrimaryExisting(image.id)}
              onDelete={() => onDeleteExisting(image)}
              disabled={disabled || isDeleting}
            />
          ))}
          {pendingImages.map((image) => (
            <ImageEntry
              key={image.id}
              thumbnailUrl={image.previewUrl}
              label={image.file.name}
              isPrimary={image.isPrimary}
              fileSize={image.file.size}
              createdAt={new Date().toISOString()}
              onSetPrimary={() => onSetPrimaryPending(image.id)}
              onDelete={() => onRemovePending(image.id)}
              disabled={disabled || isUploading}
            />
          ))}
        </div>
      )}

      {/* Upload dropzone — grey, compact max-w-sm centered (matches Customer UploadZone) */}
      {canAddMore && (
        <div className="max-w-sm mx-auto">
          <button
            type="button"
            aria-label="Zona de upload imagini"
            disabled={disabled || isUploading}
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
            onDrop={handleDrop}
            className={cn(
              'relative w-full border-2 border-dashed rounded-xl bg-muted/30 py-8 px-6 text-center transition-all duration-200 cursor-pointer',
              isDragOver
                ? 'border-primary bg-primary/5 scale-[1.01]'
                : 'border-muted-foreground/20 hover:border-primary/40 hover:bg-muted/30',
              isUploading && 'pointer-events-none opacity-60',
              disabled && 'opacity-50 cursor-not-allowed'
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              disabled={disabled}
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
                    <span className="font-medium text-primary">Alege imagini</span> sau trage aici
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    JPG, PNG, WebP · Max 5MB per imagine
                  </p>
                </div>
              </div>
            )}
          </button>
        </div>
      )}

      {!canAddMore && (
        <p className="text-sm text-muted-foreground text-center">
          Ai atins limita de {maxImages} imagini
        </p>
      )}
    </div>
  );
};

// ─── Sub-card entry — one per image ─────────────────────────────────────────

interface ImageEntryProps {
  thumbnailUrl: string;
  label: string;
  isPrimary: boolean;
  fileSize: number | null;
  createdAt: string | null;
  onSetPrimary: () => void;
  onDelete: () => void;
  disabled?: boolean;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function ImageEntry({
  thumbnailUrl,
  label,
  isPrimary,
  fileSize,
  createdAt,
  onSetPrimary,
  onDelete,
  disabled,
}: ImageEntryProps) {
  const sizeLabel = formatFileSize(fileSize);
  const dateLabel = formatDate(createdAt);
  return (
    <div
      className={cn(
        'bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group',
        isPrimary && 'border-yellow-500/60',
        disabled && 'opacity-60'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          <img
            src={thumbnailUrl}
            alt={label}
            className="h-10 w-10 rounded-md object-cover shrink-0 border border-border/50"
          />
          <div className="min-w-0">
            <span className="text-sm font-medium truncate block" title={label}>
              {label}
            </span>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {isPrimary && (
                <>
                  <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />
                  <span className="text-yellow-600 dark:text-yellow-500 font-medium">Cover</span>
                  <span>·</span>
                </>
              )}
              {sizeLabel && (
                <>
                  <span>{sizeLabel}</span>
                  <span>·</span>
                </>
              )}
              {dateLabel && (
                <>
                  <Calendar className="h-3 w-3" />
                  <span>{dateLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          {!isPrimary && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Setează ca imagine principală"
              onClick={onSetPrimary}
              disabled={disabled}
            >
              <Star className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Șterge"
            onClick={onDelete}
            disabled={disabled}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
