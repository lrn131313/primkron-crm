import { Image, ImagePlus, Loader2, Palette, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { SignaturePanel } from '@/components/settings/SignaturePanel';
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
import { useAuth } from '@/hooks/useAuth';
import {
  useDealershipSettings,
  useDeleteBrandingImage,
  useUpdateDealershipSettings,
  useUploadBrandingImage,
} from '@/hooks/useDealershipSettings';
import { cn } from '@/lib/utils';

interface UploadSlotProps {
  title: string;
  description: string;
  url: string | null | undefined;
  isUploading: boolean;
  isDragging: boolean;
  setDragging: (v: boolean) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onFileSelect: (file: File) => void;
  onDelete: () => void;
}

function UploadSlot({
  title,
  description,
  url,
  isUploading,
  isDragging,
  setDragging,
  inputRef,
  onFileSelect,
  onDelete,
}: UploadSlotProps) {
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelect(file);
  };

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium flex items-center gap-2">
          <Image className="h-4 w-4 text-primary" />
          {title}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
      </div>

      {/* biome-ignore lint/a11y/useKeyWithClickEvents: dropzone matches existing customer attachments pattern */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dropzone matches existing customer attachments pattern */}
      <div
        className={cn(
          'flex h-40 cursor-pointer items-center justify-center rounded-md border-2 border-dashed transition-colors bg-muted/30',
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-muted-foreground/25 hover:border-muted-foreground/40'
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        {isUploading ? (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <Loader2 className="h-10 w-10 animate-spin" />
            <span className="text-sm">Se încarcă...</span>
          </div>
        ) : url ? (
          <img src={url} alt={title} className="max-h-full max-w-full object-contain p-4" />
        ) : (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <ImagePlus className="h-10 w-10" />
            <span className="text-sm text-center px-4">
              {isDragging ? 'Eliberează pentru upload' : 'Trage imaginea aici sau click'}
            </span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelect(file);
          e.target.value = '';
        }}
      />

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-8 flex-1"
          onClick={() => inputRef.current?.click()}
          disabled={isUploading}
        >
          {isUploading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Upload className="mr-2 h-4 w-4" />
          )}
          Încarcă Logo
        </Button>
        {url && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={onDelete}
            aria-label={`Șterge ${title}`}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function BrandingTab() {
  const { profile } = useAuth();
  const { data: settings, isLoading } = useDealershipSettings();
  const uploadImage = useUploadBrandingImage();
  const updateSettings = useUpdateDealershipSettings();
  const deleteImage = useDeleteBrandingImage();

  const logoInputRef = useRef<HTMLInputElement>(null);

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoDragging, setLogoDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleFileSelect = async (file: File) => {
    if (!profile?.dealership_id) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Fișierul este prea mare. Maxim 2MB.');
      return;
    }

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('Format invalid. Folosește PNG, JPG sau WebP.');
      return;
    }

    if (logoPreview?.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    setLogoPreview(URL.createObjectURL(file));

    uploadImage.mutate(
      { file, type: 'logo', dealershipId: profile.dealership_id },
      {
        onSuccess: (url) => updateSettings.mutate({ logo_url: url }),
        onError: () => setLogoPreview(null),
      }
    );
  };

  const handleRemoveImage = async () => {
    if (!profile?.dealership_id) return;

    if (settings?.logo_url) {
      await deleteImage.mutateAsync({
        imageUrl: settings.logo_url,
        dealershipId: profile.dealership_id,
        type: 'logo',
      });
    }

    updateSettings.mutate({ logo_url: null });
    setLogoPreview('');
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    );
  }

  const logoUrl = logoPreview !== null ? logoPreview : settings?.logo_url;

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            Branding
          </h3>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <UploadSlot
            title="Logo"
            description="Apare pe documentele generate (oferte, contracte, anexe) și pe pagina publică a mașinilor. Recomandat: PNG/JPG, max 2MB, 400×400px."
            url={logoUrl}
            isUploading={uploadImage.isPending && uploadImage.variables?.type === 'logo'}
            isDragging={logoDragging}
            setDragging={setLogoDragging}
            inputRef={logoInputRef}
            onFileSelect={handleFileSelect}
            onDelete={() => setConfirmDelete(true)}
          />
        </div>
      </div>

      <SignaturePanel />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge logo-ul?</AlertDialogTitle>
            <AlertDialogDescription>
              Imaginea va fi ștearsă definitiv din storage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8">Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                handleRemoveImage();
                setConfirmDelete(false);
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
