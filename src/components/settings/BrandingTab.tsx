import { Image, ImagePlus, Loader2, Palette, Trash2, Upload } from 'lucide-react';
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
import { useAuth } from '@/hooks/useAuth';
import {
  useDealershipSettings,
  useDeleteBrandingImage,
  useSignatureUrl,
  useUpdateDealershipSettings,
  useUploadBrandingImage,
} from '@/hooks/useDealershipSettings';
import { cn } from '@/lib/utils';

type BrandingType = 'logo' | 'signature';

interface UploadSlotProps {
  type: BrandingType;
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
  type,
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
          Încarcă {type === 'logo' ? 'Logo' : 'Semnătură'}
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

  const { data: signatureSignedUrl } = useSignatureUrl(settings?.signature_url || null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);
  const [logoDragging, setLogoDragging] = useState(false);
  const [signatureDragging, setSignatureDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<BrandingType | null>(null);

  const handleFileSelect = async (file: File, type: BrandingType) => {
    if (!profile?.dealership_id) return;

    const setPreview = type === 'logo' ? setLogoPreview : setSignaturePreview;
    const oldPreview = type === 'logo' ? logoPreview : signaturePreview;

    const maxSize = type === 'logo' ? 2 * 1024 * 1024 : 1 * 1024 * 1024;
    if (file.size > maxSize) {
      toast.error(`Fișierul este prea mare. Maxim ${type === 'logo' ? '2MB' : '1MB'}.`);
      return;
    }

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('Format invalid. Folosește PNG, JPG sau WebP.');
      return;
    }

    if (oldPreview?.startsWith('blob:')) URL.revokeObjectURL(oldPreview);
    setPreview(URL.createObjectURL(file));

    uploadImage.mutate(
      { file, type, dealershipId: profile.dealership_id },
      {
        onSuccess: (url) => {
          updateSettings.mutate({
            dealership_id: profile.dealership_id!,
            [type === 'logo' ? 'logo_url' : 'signature_url']: url,
          });
        },
        onError: () => setPreview(null),
      }
    );
  };

  const handleRemoveImage = async (type: BrandingType) => {
    if (!profile?.dealership_id) return;
    const imageUrl = type === 'logo' ? settings?.logo_url : settings?.signature_url;

    if (imageUrl) {
      await deleteImage.mutateAsync({
        imageUrl,
        dealershipId: profile.dealership_id,
        type,
      });
    }

    updateSettings.mutate({
      dealership_id: profile.dealership_id,
      [type === 'logo' ? 'logo_url' : 'signature_url']: null,
    });

    if (type === 'logo') setLogoPreview('');
    else setSignaturePreview('');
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
  const signatureUrl = signaturePreview !== null ? signaturePreview : signatureSignedUrl;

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
            type="logo"
            title="Logo"
            description="Recomandat: PNG sau JPG, max 2MB, 400×400px"
            url={logoUrl}
            isUploading={uploadImage.isPending && uploadImage.variables?.type === 'logo'}
            isDragging={logoDragging}
            setDragging={setLogoDragging}
            inputRef={logoInputRef}
            onFileSelect={(file) => handleFileSelect(file, 'logo')}
            onDelete={() => setConfirmDelete('logo')}
          />

          <UploadSlot
            type="signature"
            title="Semnătură"
            description="Recomandat: PNG transparent, max 1MB"
            url={signatureUrl}
            isUploading={uploadImage.isPending && uploadImage.variables?.type === 'signature'}
            isDragging={signatureDragging}
            setDragging={setSignatureDragging}
            inputRef={signatureInputRef}
            onFileSelect={(file) => handleFileSelect(file, 'signature')}
            onDelete={() => setConfirmDelete('signature')}
          />
        </div>
      </div>

      <AlertDialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Șterge {confirmDelete === 'logo' ? 'logo-ul' : 'semnătura'}?
            </AlertDialogTitle>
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
                if (confirmDelete) handleRemoveImage(confirmDelete);
                setConfirmDelete(null);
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
