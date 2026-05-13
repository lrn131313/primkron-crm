import { Calendar, Camera, Download, Loader2, Trash2, Upload } from 'lucide-react';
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
import { Skeleton } from '@/components/ui/skeleton';
import { type ServicePhoto, useServicePhotos } from '@/hooks/useServicePhotos';
import { cn } from '@/lib/utils';

interface ServicePhotosDetailTabProps {
  serviceOrderId: string;
}

type PhotoType = 'before' | 'after';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp';
const ACCEPTED_REGEX = /^image\/(jpeg|png|webp)$/;

function validateFiles(fileList: FileList | File[]): File[] {
  return Array.from(fileList).filter((file) => {
    if (!ACCEPTED_REGEX.test(file.type)) {
      toast.error(`${file.name} — format neacceptat (JPEG/PNG/WebP)`);
      return false;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error(`${file.name} depășește limita de 5MB`);
      return false;
    }
    return true;
  });
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function basename(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

export function ServicePhotosDetailTab({ serviceOrderId }: ServicePhotosDetailTabProps) {
  const { photos, isLoading, uploadPhoto, deletePhoto } = useServicePhotos(serviceOrderId);
  const [deletePhotoId, setDeletePhotoId] = useState<string | null>(null);

  const beforePhotos = photos.filter((p) => p.photo_type === 'before');
  const afterPhotos = photos.filter((p) => p.photo_type === 'after');

  const handleUpload = (files: File[], photoType: PhotoType) => {
    const valid = validateFiles(files);
    for (const file of valid) {
      uploadPhoto.mutate({ file, photoType });
    }
    if (valid.length > 1) {
      toast.success(`${valid.length} fotografii se încarcă...`);
    }
  };

  const handleDelete = (photoId: string) => {
    setDeletePhotoId(photoId);
  };

  const confirmDelete = () => {
    if (!deletePhotoId) return;
    deletePhoto.mutate(deletePhotoId);
    setDeletePhotoId(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <PhotoSection
        title="Înainte"
        photoType="before"
        photos={beforePhotos}
        isLoading={isLoading}
        isUploading={uploadPhoto.isPending}
        onDelete={handleDelete}
        onUpload={handleUpload}
      />
      <PhotoSection
        title="După"
        photoType="after"
        photos={afterPhotos}
        isLoading={isLoading}
        isUploading={uploadPhoto.isPending}
        onDelete={handleDelete}
        onUpload={handleUpload}
      />

      <AlertDialog open={!!deletePhotoId} onOpenChange={(open) => !open && setDeletePhotoId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi fotografia?</AlertDialogTitle>
            <AlertDialogDescription>
              Această acțiune este definitivă și nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deletePhoto.isPending}
            >
              {deletePhoto.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface PhotoSectionProps {
  title: string;
  photoType: PhotoType;
  photos: ServicePhoto[];
  isLoading: boolean;
  isUploading: boolean;
  onDelete: (photoId: string) => void;
  onUpload: (files: File[], photoType: PhotoType) => void;
}

function PhotoSection({
  title,
  photoType,
  photos,
  isLoading,
  isUploading,
  onDelete,
  onUpload,
}: PhotoSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Camera className="h-4 w-4 text-primary" />
          {title}
        </h3>
      </div>

      {isLoading ? (
        <div className="space-y-3 mb-4">
          <Skeleton className="h-16 w-full rounded-md" />
        </div>
      ) : photos.length === 0 ? null : (
        <div className="space-y-3 mb-4">
          {photos.map((photo) => (
            <PhotoRow key={photo.id} photo={photo} onDelete={() => onDelete(photo.id)} />
          ))}
        </div>
      )}

      <div className="max-w-sm mx-auto">
        <UploadZone
          isUploading={isUploading}
          fileInputRef={fileInputRef}
          onFileSelect={(e) => {
            if (!e.target.files) return;
            onUpload(Array.from(e.target.files), photoType);
            if (fileInputRef.current) fileInputRef.current.value = '';
          }}
          onDrop={(e) => {
            e.preventDefault();
            onUpload(Array.from(e.dataTransfer.files), photoType);
          }}
        />
      </div>
    </div>
  );
}

function PhotoRow({ photo, onDelete }: { photo: ServicePhoto; onDelete: () => void }) {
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

interface UploadZoneProps {
  isUploading: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDrop: (e: React.DragEvent) => void;
}

function UploadZone({ isUploading, fileInputRef, onFileSelect, onDrop }: UploadZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounter = useRef(0);

  return (
    <button
      type="button"
      aria-label="Zona de upload fotografii"
      className={cn(
        'w-full relative border-2 border-dashed rounded-xl bg-muted/30 py-6 px-5 text-center transition-all duration-200 cursor-pointer',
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
        <div className="flex flex-col items-center gap-2">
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
              <span className="font-medium text-primary">Alege fotografii</span> sau trage aici
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">JPG, PNG, WebP · max 5MB</p>
          </div>
        </div>
      )}
    </button>
  );
}
