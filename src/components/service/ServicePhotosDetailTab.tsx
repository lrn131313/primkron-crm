import { Camera, Check, Loader2, Pencil, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

export function ServicePhotosDetailTab({ serviceOrderId }: ServicePhotosDetailTabProps) {
  const { photos, isLoading, uploadPhoto, updatePhoto, deletePhoto } =
    useServicePhotos(serviceOrderId);

  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [editingDescription, setEditingDescription] = useState('');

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

  const startEditing = (photoId: string, currentDescription: string | null) => {
    setEditingPhotoId(photoId);
    setEditingDescription(currentDescription || '');
  };

  const saveDescription = () => {
    if (!editingPhotoId) return;
    const photoId = editingPhotoId;
    setEditingPhotoId(null);
    updatePhoto.mutate({ photoId, description: editingDescription.trim() });
    setEditingDescription('');
  };

  const handleDelete = (photoId: string) => {
    if (!window.confirm('Sigur vrei să ștergi această fotografie?')) return;
    deletePhoto.mutate(photoId);
  };

  return (
    <div className="flex flex-col gap-5">
      <PhotoSection
        title="Înainte"
        emptyLabel="înainte"
        photoType="before"
        photos={beforePhotos}
        isLoading={isLoading}
        isUploading={uploadPhoto.isPending}
        editingPhotoId={editingPhotoId}
        editingDescription={editingDescription}
        onEditingDescriptionChange={setEditingDescription}
        onStartEdit={startEditing}
        onSaveEdit={saveDescription}
        onCancelEdit={() => {
          setEditingPhotoId(null);
          setEditingDescription('');
        }}
        onDelete={handleDelete}
        onUpload={handleUpload}
      />

      <PhotoSection
        title="După"
        emptyLabel="după"
        photoType="after"
        photos={afterPhotos}
        isLoading={isLoading}
        isUploading={uploadPhoto.isPending}
        editingPhotoId={editingPhotoId}
        editingDescription={editingDescription}
        onEditingDescriptionChange={setEditingDescription}
        onStartEdit={startEditing}
        onSaveEdit={saveDescription}
        onCancelEdit={() => {
          setEditingPhotoId(null);
          setEditingDescription('');
        }}
        onDelete={handleDelete}
        onUpload={handleUpload}
      />
    </div>
  );
}

interface PhotoSectionProps {
  title: string;
  emptyLabel: string;
  photoType: PhotoType;
  photos: ServicePhoto[];
  isLoading: boolean;
  isUploading: boolean;
  editingPhotoId: string | null;
  editingDescription: string;
  onEditingDescriptionChange: (value: string) => void;
  onStartEdit: (photoId: string, description: string | null) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: (photoId: string) => void;
  onUpload: (files: File[], photoType: PhotoType) => void;
}

function PhotoSection({
  title,
  emptyLabel,
  photoType,
  photos,
  isLoading,
  isUploading,
  editingPhotoId,
  editingDescription,
  onEditingDescriptionChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Skeleton className="aspect-video w-full rounded-md" />
          <Skeleton className="aspect-video w-full rounded-md" />
          <Skeleton className="aspect-video w-full rounded-md" />
        </div>
      ) : photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Camera className="mb-3 h-12 w-12 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">Nicio fotografie {emptyLabel}.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          {photos.map((photo) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              isEditing={editingPhotoId === photo.id}
              editingDescription={editingDescription}
              onEditingDescriptionChange={onEditingDescriptionChange}
              onStartEdit={() => onStartEdit(photo.id, photo.description)}
              onSaveEdit={onSaveEdit}
              onCancelEdit={onCancelEdit}
              onDelete={() => onDelete(photo.id)}
            />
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

interface PhotoCardProps {
  photo: ServicePhoto;
  isEditing: boolean;
  editingDescription: string;
  onEditingDescriptionChange: (value: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
}

function PhotoCard({
  photo,
  isEditing,
  editingDescription,
  onEditingDescriptionChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
}: PhotoCardProps) {
  return (
    <div className="group rounded-md border border-border/60 bg-muted/30 overflow-hidden hover:border-border hover:shadow-sm transition-all">
      {photo.url ? (
        <a
          href={photo.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
          aria-label="Deschide fotografia în tab nou"
        >
          <img
            src={photo.url}
            alt={photo.description || 'Fotografie service'}
            className="w-full aspect-video object-cover"
          />
        </a>
      ) : (
        <div className="w-full aspect-video bg-muted animate-pulse" />
      )}
      <div className="p-3">
        {isEditing ? (
          <div className="flex gap-1.5 items-center">
            <Input
              value={editingDescription}
              onChange={(e) => onEditingDescriptionChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onSaveEdit();
                } else if (e.key === 'Escape') {
                  onCancelEdit();
                }
              }}
              placeholder="Adaugă descriere..."
              className="h-8 text-sm flex-1"
              autoFocus
            />
            <Button
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={onSaveEdit}
              aria-label="Salvează descrierea"
            >
              <Check className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <p className={cn('text-sm truncate', !photo.description && 'text-muted-foreground')}>
            {photo.description || 'Fără descriere'}
          </p>
        )}
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-muted-foreground">{formatDate(photo.created_at)}</span>
          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onStartEdit}
              disabled={isEditing}
              aria-label="Editează descrierea"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onDelete}
              aria-label="Șterge fotografia"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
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
