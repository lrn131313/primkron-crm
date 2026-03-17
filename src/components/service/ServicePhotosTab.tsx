import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Camera, Check, ImagePlus, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useServicePhotos } from '@/hooks/useServicePhotos';

interface ServicePhotosTabProps {
  serviceOrderId: string;
}

type PhotoType = 'before' | 'after';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_REGEX = /^image\/(jpeg|png|webp)$/;

function validateFile(file: File): boolean {
  if (!ACCEPTED_REGEX.test(file.type)) {
    toast.error('Format neacceptat. Folosește JPEG, PNG sau WebP.');
    return false;
  }
  if (file.size > MAX_FILE_SIZE) {
    toast.error(`Fișierul "${file.name}" depășește limita de 5MB.`);
    return false;
  }
  return true;
}

function validateFiles(files: File[]): File[] {
  return files.filter(validateFile);
}

function safeFormat(dateStr: string | null | undefined, fmt: string): string {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch {
    return '—';
  }
}

const isValidUrl = (url?: string) =>
  url && (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/'));

export function ServicePhotosTab({ serviceOrderId }: ServicePhotosTabProps) {
  const { photos, isLoading, uploadPhoto, updatePhoto, deletePhoto } =
    useServicePhotos(serviceOrderId);

  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);
  const beforeDropRef = useRef<HTMLDivElement>(null);
  const afterDropRef = useRef<HTMLDivElement>(null);

  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [editingDescription, setEditingDescription] = useState('');
  const [isDraggingBefore, setIsDraggingBefore] = useState(false);
  const [isDraggingAfter, setIsDraggingAfter] = useState(false);

  const beforePhotos = (photos ?? []).filter((p) => p.photo_type === 'before');
  const afterPhotos = (photos ?? []).filter((p) => p.photo_type === 'after');

  // ─── Bulk file select handler ───
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, photoType: PhotoType) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const valid = validateFiles(Array.from(fileList));
    valid.forEach((file) => {
      uploadPhoto.mutate({ file, photoType });
    });
    e.target.value = '';
    if (valid.length > 1) {
      toast.success(`${valid.length} fotografii se încarcă...`);
    }
  };

  // ─── Edit description ───
  const startEditing = (photoId: string, currentDescription: string) => {
    if (editingPhotoId === photoId) return;
    setEditingPhotoId(photoId);
    setEditingDescription(currentDescription || '');
  };

  const saveDescription = () => {
    if (!editingPhotoId || updatePhoto.isPending) return;
    const photoId = editingPhotoId;
    setEditingPhotoId(null);
    setEditingDescription('');
    updatePhoto.mutate({ photoId, description: editingDescription.trim() });
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setEditingPhotoId(null);
      setEditingDescription('');
    }
  };

  // ─── Delete ───
  const handleDelete = (photoId: string) => {
    if (!window.confirm('Sigur vrei să ștergi această fotografie?')) return;
    deletePhoto.mutate(photoId);
  };

  // ─── Drag & Drop factory ───
  const makeDragHandlers = (
    photoType: PhotoType,
    setDragging: (v: boolean) => void,
    dropRef: React.RefObject<HTMLDivElement | null>
  ) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragging(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (
        !e.relatedTarget ||
        !(e.relatedTarget instanceof Node) ||
        !dropRef.current?.contains(e.relatedTarget)
      ) {
        setDragging(false);
      }
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragging(false);
      const fileList = e.dataTransfer.files;
      if (!fileList || fileList.length === 0) return;
      const valid = validateFiles(Array.from(fileList));
      valid.forEach((file) => uploadPhoto.mutate({ file, photoType }));
      if (valid.length > 1) toast.success(`${valid.length} fotografii se încarcă...`);
    },
  });

  const beforeDragHandlers = makeDragHandlers('before', setIsDraggingBefore, beforeDropRef);
  const afterDragHandlers = makeDragHandlers('after', setIsDraggingAfter, afterDropRef);

  // ─── Paste (Ctrl+V) — applies to whichever section is focused ───
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      let photoType: PhotoType | null = null;
      if (
        beforeDropRef.current?.contains(document.activeElement) ||
        document.activeElement === beforeDropRef.current
      ) {
        photoType = 'before';
      } else if (
        afterDropRef.current?.contains(document.activeElement) ||
        document.activeElement === afterDropRef.current
      ) {
        photoType = 'after';
      }
      if (!photoType) return;

      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file && validateFile(file)) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0 && photoType) {
        e.preventDefault();
        const pt = photoType;
        imageFiles.forEach((file) => uploadPhoto.mutate({ file, photoType: pt }));
        if (imageFiles.length > 1) toast.success(`${imageFiles.length} fotografii se încarcă...`);
      }
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [uploadPhoto]);

  // ─── Render photo card ───
  const renderPhotoCard = (photo: {
    id: string;
    url?: string;
    description?: string | null;
    created_at?: string | null;
  }) => (
    <div
      key={photo.id}
      className="rounded-md border overflow-hidden hover:bg-muted/50 transition-colors"
    >
      {photo.url && isValidUrl(photo.url) ? (
        <a href={photo.url} target="_blank" rel="noopener noreferrer">
          <img
            src={photo.url}
            alt={photo.description || 'Fotografie service'}
            className="w-full aspect-video object-cover"
          />
        </a>
      ) : (
        <div className="w-full aspect-video bg-muted animate-pulse" />
      )}
      <div className="p-2">
        {editingPhotoId === photo.id ? (
          <div className="flex gap-1.5 items-center">
            <Input
              value={editingDescription}
              onChange={(e) => setEditingDescription(e.target.value)}
              onKeyDown={handleEditKeyDown}
              placeholder="Adaugă descriere..."
              className="h-8 text-sm flex-1"
              aria-label="Descriere fotografie"
              autoFocus
            />
            <Button
              size="icon"
              className="h-8 w-8 shrink-0 bg-primary hover:bg-primary/90"
              onClick={saveDescription}
              aria-label="Salvează descrierea"
            >
              <Check className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <p className={`text-sm ${photo.description ? '' : 'text-muted-foreground'}`}>
            {photo.description || 'Fără descriere'}
          </p>
        )}
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-muted-foreground">
            {safeFormat(photo.created_at, 'dd MMM yyyy')}
          </span>
          <div className="flex gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => startEditing(photo.id, photo.description || '')}
              disabled={editingPhotoId === photo.id}
              aria-label="Editează descrierea"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={() => handleDelete(photo.id)}
              disabled={deletePhoto.isPending}
              aria-label="Șterge fotografia"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  // ─── Empty state ───
  const renderEmptyState = (label: string) => (
    <div className="text-sm text-muted-foreground text-center py-8">
      <div className="flex justify-center mb-3">
        <div className="rounded-full bg-muted p-3">
          <Camera className="h-8 w-8" />
        </div>
      </div>
      Nicio fotografie {label}
    </div>
  );

  // ─── Loading state ───
  const renderLoadingState = () => (
    <div className="grid grid-cols-2 gap-3">
      <Skeleton className="h-32 w-full rounded-md" />
      <Skeleton className="h-32 w-full rounded-md" />
    </div>
  );

  // ─── Section renderer ───
  const renderSection = (
    title: string,
    photoType: PhotoType,
    sectionPhotos: typeof beforePhotos,
    inputRef: React.RefObject<HTMLInputElement | null>,
    dropRef: React.RefObject<HTMLDivElement | null>,
    emptyLabel: string,
    isDragging: boolean,
    dragHandlers: ReturnType<typeof makeDragHandlers>
  ) => (
    <Card ref={dropRef} tabIndex={-1} {...dragHandlers}>
      <CardHeader className="pb-3 shrink-0 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base flex items-center gap-2">
          <Camera className="h-4 w-4" />
          {title}
        </CardTitle>
        <Button
          size="sm"
          variant="outline"
          onClick={() => inputRef.current?.click()}
          disabled={uploadPhoto.isPending}
        >
          {uploadPhoto.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin sm:mr-1" />
          ) : (
            <Plus className="h-4 w-4 sm:mr-1" />
          )}
          <span className="hidden sm:inline">Adaugă foto</span>
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => handleFileSelect(e, photoType)}
        />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          renderLoadingState()
        ) : sectionPhotos.length === 0 && !isDragging ? (
          renderEmptyState(emptyLabel)
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sectionPhotos.map(renderPhotoCard)}
          </div>
        )}
        {/* Drop zone visual feedback */}
        {isDragging && (
          <div className="flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-primary bg-primary/5 p-6 mt-3">
            <ImagePlus className="h-5 w-5 text-primary" />
            <span className="text-sm text-primary font-medium">Lasă fișierele aici</span>
          </div>
        )}
        {/* Hint text */}
        {!isLoading && (
          <p className="text-xs text-muted-foreground mt-3 text-center">
            Click, drag & drop sau Ctrl+V pentru a adăuga fotografii
          </p>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderSection(
          'Înainte',
          'before',
          beforePhotos,
          beforeInputRef,
          beforeDropRef,
          'înainte',
          isDraggingBefore,
          beforeDragHandlers
        )}
        {renderSection(
          'După',
          'after',
          afterPhotos,
          afterInputRef,
          afterDropRef,
          'după',
          isDraggingAfter,
          afterDragHandlers
        )}
      </div>
    </div>
  );
}
