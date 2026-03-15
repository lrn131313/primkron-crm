import { ImageIcon, Loader2, Star, Upload, X } from 'lucide-react';
import { useCallback, useRef } from 'react';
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

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files).filter((file) =>
        file.type.startsWith('image/')
      );
      if (files.length > 0) {
        onAddFiles(files);
      }
    },
    [onAddFiles]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) {
        onAddFiles(files);
      }
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [onAddFiles]
  );

  const totalImages = existingImages.length + pendingImages.length;
  const canAddMore = totalImages < maxImages;

  return (
    <div className="space-y-4">
      {/* Image Grid */}
      {(existingImages.length > 0 || pendingImages.length > 0) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {totalImages} din {maxImages} imagini
            </p>
            {isUploading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Se încarcă...
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {/* Existing images */}
            {existingImages.map((image) => (
              <div
                key={image.id}
                className={cn(
                  'relative group aspect-[4/3] rounded-lg overflow-hidden bg-muted border-2 transition-all',
                  image.is_primary
                    ? 'border-yellow-500 ring-2 ring-yellow-500/20'
                    : 'border-transparent hover:border-primary/50'
                )}
              >
                <img src={image.image_url} alt="" className="w-full h-full object-cover" />

                {image.is_primary && (
                  <div className="absolute top-1 left-1 bg-yellow-500 text-yellow-950 text-xs font-medium px-1.5 py-0.5 rounded flex items-center gap-1">
                    <Star className="h-3 w-3 fill-current" />
                    Cover
                  </div>
                )}

                <div
                  className={cn(
                    'absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2',
                    (disabled || isDeleting) && 'pointer-events-none'
                  )}
                >
                  {!image.is_primary && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onSetPrimaryExisting(image.id)}
                      className="h-8"
                    >
                      <Star className="h-3 w-3 mr-1" />
                      Cover
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => onDeleteExisting(image)}
                    disabled={isDeleting}
                    className="h-8"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}

            {/* Pending images */}
            {pendingImages.map((image) => (
              <div
                key={image.id}
                className={cn(
                  'relative group aspect-[4/3] rounded-lg overflow-hidden bg-muted border-2 transition-all',
                  image.isPrimary
                    ? 'border-yellow-500 ring-2 ring-yellow-500/20'
                    : 'border-transparent hover:border-primary/50'
                )}
              >
                <img src={image.previewUrl} alt="" className="w-full h-full object-cover" />

                {image.isPrimary && (
                  <div className="absolute top-1 left-1 bg-yellow-500 text-yellow-950 text-xs font-medium px-1.5 py-0.5 rounded flex items-center gap-1">
                    <Star className="h-3 w-3 fill-current" />
                    Cover
                  </div>
                )}

                <div
                  className={cn(
                    'absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2',
                    (disabled || isUploading) && 'pointer-events-none'
                  )}
                >
                  {!image.isPrimary && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onSetPrimaryPending(image.id)}
                      className="h-8"
                    >
                      <Star className="h-3 w-3 mr-1" />
                      Cover
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => onRemovePending(image.id)}
                    className="h-8"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>

                <div className="absolute bottom-1 right-1 bg-blue-500 text-white text-xs px-1.5 py-0.5 rounded">
                  Nou
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Drop Zone */}
      {canAddMore && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onClick={() => !disabled && fileInputRef.current?.click()}
          className={cn(
            'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
            'hover:border-primary hover:bg-primary/5',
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

          <div className="flex flex-col items-center gap-2">
            <div className="p-3 rounded-full bg-muted">
              {totalImages === 0 ? (
                <ImageIcon className="h-6 w-6 text-muted-foreground" />
              ) : (
                <Upload className="h-6 w-6 text-muted-foreground" />
              )}
            </div>
            <div>
              <p className="font-medium">
                {totalImages === 0 ? 'Adaugă imagini' : 'Adaugă mai multe imagini'}
              </p>
              <p className="text-sm text-muted-foreground">
                Trage și plasează sau click pentru a selecta
              </p>
            </div>
            <p className="text-xs text-muted-foreground">JPG, PNG, WebP • Max 5MB per imagine</p>
          </div>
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
