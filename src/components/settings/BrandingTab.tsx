import { useRef, useState } from 'react';
import { Image, Upload, Loader2, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useDealershipSettings, useUploadBrandingImage, useUpdateDealershipSettings, useDeleteBrandingImage, useSignatureUrl } from '@/hooks/useDealershipSettings';
import { useAuth } from '@/hooks/useAuth';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export function BrandingTab() {
  const { profile } = useAuth();
  const { data: settings, isLoading } = useDealershipSettings();
  const uploadImage = useUploadBrandingImage();
  const updateSettings = useUpdateDealershipSettings();
  const deleteImage = useDeleteBrandingImage();
  
  // Hook pentru a obține signed URL pentru semnătură
  const { data: signatureSignedUrl } = useSignatureUrl(settings?.signature_url || null);
  
  const logoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);
  const [logoDragging, setLogoDragging] = useState(false);
  const [signatureDragging, setSignatureDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<'logo' | 'signature' | null>(null);

  const handleDragOver = (e: React.DragEvent, setDragging: (v: boolean) => void) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent, setDragging: (v: boolean) => void) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (
    e: React.DragEvent,
    type: 'logo' | 'signature',
    setDragging: (v: boolean) => void,
    setPreview: (url: string | null) => void
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file, type, setPreview);
  };

  const handleFileSelect = async (
    file: File,
    type: 'logo' | 'signature',
    setPreview: (url: string | null) => void
  ) => {
    if (!profile?.dealership_id) return;
    
    // Validate file
    const maxSize = type === 'logo' ? 2 * 1024 * 1024 : 1 * 1024 * 1024; // 2MB for logo, 1MB for signature
    if (file.size > maxSize) {
      toast.error(`Fișierul este prea mare. Maxim ${type === 'logo' ? '2MB' : '1MB'}.`);
      return;
    }
    
    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('Format invalid. Folosește PNG, JPG sau WebP.');
      return;
    }

    // Revoke old blob URL to prevent memory leak
    const oldPreview = type === 'logo' ? logoPreview : signaturePreview;
    if (oldPreview && oldPreview.startsWith('blob:')) {
      URL.revokeObjectURL(oldPreview);
    }

    // Show preview immediately
    const previewUrl = URL.createObjectURL(file);
    setPreview(previewUrl);

    // Upload file
    uploadImage.mutate(
      { file, type, dealershipId: profile.dealership_id },
      {
        onSuccess: (url) => {
          // Update settings with new URL
          updateSettings.mutate({
            dealership_id: profile.dealership_id!,
            [type === 'logo' ? 'logo_url' : 'signature_url']: url,
          });
        },
        onError: () => {
          setPreview(null);
        },
      }
    );
  };

  const handleRemoveImage = async (type: 'logo' | 'signature') => {
    if (!profile?.dealership_id) return;
    
    const imageUrl = type === 'logo' ? settings?.logo_url : settings?.signature_url;
    
    // Delete from storage if URL exists
    if (imageUrl) {
      await deleteImage.mutateAsync({ 
        imageUrl, 
        dealershipId: profile.dealership_id,
        type
      });
    }
    
    // Update settings to remove URL
    updateSettings.mutate({
      dealership_id: profile.dealership_id,
      [type === 'logo' ? 'logo_url' : 'signature_url']: null,
    });
    
    if (type === 'logo') {
      setLogoPreview('');
    } else {
      setSignaturePreview('');
    }
  };

  if (isLoading) {
    return (
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-48 mt-2" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-40 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const logoUrl = logoPreview !== null ? logoPreview : settings?.logo_url;
  // Pentru semnătură folosim signed URL din hook
  const signatureUrl = signaturePreview !== null ? signaturePreview : signatureSignedUrl;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Logo */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Image className="h-5 w-5" />
            Logo
          </CardTitle>
          <CardDescription>
            Logo-ul firmei pentru documente și contracte
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            className={cn(
              "flex h-40 cursor-pointer items-center justify-center rounded-md border-2 border-dashed transition-colors",
              logoDragging
                ? "border-primary bg-primary/5"
                : "border-muted-foreground/25 bg-muted/50 hover:border-muted-foreground/40"
            )}
            onDragOver={(e) => handleDragOver(e, setLogoDragging)}
            onDragLeave={(e) => handleDragLeave(e, setLogoDragging)}
            onDrop={(e) => handleDrop(e, 'logo', setLogoDragging, setLogoPreview)}
            onClick={() => logoInputRef.current?.click()}
          >
            {uploadImage.isPending && uploadImage.variables?.type === 'logo' ? (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Loader2 className="h-10 w-10 animate-spin" />
                <span className="text-sm">Se încarcă...</span>
              </div>
            ) : logoUrl ? (
              <img
                src={logoUrl}
                alt="Logo"
                className="max-h-full max-w-full object-contain p-4"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Image className="h-10 w-10" />
                <span className="text-sm text-center px-4">
                  {logoDragging ? 'Eliberează pentru upload' : 'Trage imaginea aici sau click'}
                </span>
              </div>
            )}
          </div>
          
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect(file, 'logo', setLogoPreview);
              e.target.value = '';
            }}
          />
          
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploadImage.isPending && uploadImage.variables?.type === 'logo'}
            >
              {uploadImage.isPending && uploadImage.variables?.type === 'logo' ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Încarcă Logo
            </Button>
            {logoUrl && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setConfirmDelete('logo')}
                disabled={updateSettings.isPending || deleteImage.isPending}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            Recomandat: PNG sau JPG, max 2MB, 400×400px
          </p>
        </CardContent>
      </Card>

      {/* Semnătură */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Image className="h-5 w-5" />
            Semnătură
          </CardTitle>
          <CardDescription>
            Semnătura pentru contracte și documente oficiale
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            className={cn(
              "flex h-40 cursor-pointer items-center justify-center rounded-md border-2 border-dashed transition-colors",
              signatureDragging
                ? "border-primary bg-primary/5"
                : "border-muted-foreground/25 bg-muted/50 hover:border-muted-foreground/40"
            )}
            onDragOver={(e) => handleDragOver(e, setSignatureDragging)}
            onDragLeave={(e) => handleDragLeave(e, setSignatureDragging)}
            onDrop={(e) => handleDrop(e, 'signature', setSignatureDragging, setSignaturePreview)}
            onClick={() => signatureInputRef.current?.click()}
          >
            {uploadImage.isPending && uploadImage.variables?.type === 'signature' ? (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Loader2 className="h-10 w-10 animate-spin" />
                <span className="text-sm">Se încarcă...</span>
              </div>
            ) : signatureUrl ? (
              <img
                src={signatureUrl}
                alt="Semnătură"
                className="max-h-full max-w-full object-contain p-4"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Image className="h-10 w-10" />
                <span className="text-sm text-center px-4">
                  {signatureDragging ? 'Eliberează pentru upload' : 'Trage imaginea aici sau click'}
                </span>
              </div>
            )}
          </div>
          
          <input
            ref={signatureInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect(file, 'signature', setSignaturePreview);
              e.target.value = '';
            }}
          />
          
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => signatureInputRef.current?.click()}
              disabled={uploadImage.isPending && uploadImage.variables?.type === 'signature'}
            >
              {uploadImage.isPending && uploadImage.variables?.type === 'signature' ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Încarcă Semnătură
            </Button>
            {signatureUrl && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setConfirmDelete('signature')}
                disabled={updateSettings.isPending || deleteImage.isPending}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
          
          <p className="text-xs text-muted-foreground">
            Recomandat: PNG transparent, max 1MB
          </p>
        </CardContent>
      </Card>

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
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
    </div>
  );
}
