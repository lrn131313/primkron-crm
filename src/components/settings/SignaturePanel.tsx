import '@fontsource/dancing-script';
import '@fontsource/caveat';
import { ImagePlus, Loader2, PenLine, Signature, Trash2, Type, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SignatureCanvas } from '@/components/settings/SignatureCanvas';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import {
  type DealershipSettings,
  useDealershipSettings,
  useDeleteBrandingImage,
  useSignatureUrl,
  useUpdateDealershipSettings,
  useUploadBrandingImage,
} from '@/hooks/useDealershipSettings';
import { cn } from '@/lib/utils';

type SignatureMode = 'image' | 'typed' | 'drawn';

// Fonturile de scris de mână disponibile pentru modul „Scris”. `slug` este
// salvat în `signature_typed_font`; `fontFamily` e folosit în preview + render.
const TYPED_FONTS: { slug: string; label: string; fontFamily: string }[] = [
  { slug: 'dancing-script', label: 'Dancing Script', fontFamily: '"Dancing Script", cursive' },
  { slug: 'caveat', label: 'Caveat', fontFamily: '"Caveat", cursive' },
];

const DEFAULT_FONT_SLUG = TYPED_FONTS[0].slug;

const fontFamilyForSlug = (slug: string | null): string =>
  TYPED_FONTS.find((f) => f.slug === slug)?.fontFamily ?? TYPED_FONTS[0].fontFamily;

const MODE_LABELS: Record<SignatureMode, string> = {
  image: 'Imagine',
  typed: 'Scris',
  drawn: 'Desenat',
};

// Convertește un PNG dataURL (din signature_pad) într-un File pentru upload.
function dataUrlToFile(dataUrl: string, fileName: string): File {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);/);
  const mime = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mime });
}

interface SubPanelProps {
  settings: DealershipSettings | null | undefined;
  dealershipId: string;
}

// ── Imagine ────────────────────────────────────────────────────────────────
function ImageSubPanel({ settings, dealershipId }: SubPanelProps) {
  const uploadImage = useUploadBrandingImage();
  const updateSettings = useUpdateDealershipSettings();
  const deleteImage = useDeleteBrandingImage();
  const { data: signedUrl } = useSignatureUrl(settings?.signature_url ?? null);

  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isUploading = uploadImage.isPending && uploadImage.variables?.type === 'signature';

  const handleFile = (file: File) => {
    if (file.size > 1 * 1024 * 1024) {
      toast.error('Fișierul este prea mare. Maxim 1MB.');
      return;
    }
    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('Format invalid. Folosește PNG, JPG sau WebP.');
      return;
    }
    uploadImage.mutate(
      { file, type: 'signature', dealershipId },
      {
        onSuccess: (path) => updateSettings.mutate({ signature_url: path }),
      }
    );
  };

  const handleDelete = async () => {
    if (settings?.signature_url) {
      await deleteImage.mutateAsync({
        imageUrl: settings.signature_url,
        dealershipId,
        type: 'signature',
      });
    }
    updateSettings.mutate({ signature_url: null });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Recomandat: PNG transparent, max 1MB.</p>
      <button
        type="button"
        aria-label="Încarcă imaginea semnăturii"
        className={cn(
          'flex h-40 w-full cursor-pointer items-center justify-center rounded-md border-2 border-dashed bg-muted/30 transition-colors',
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-muted-foreground/25 hover:border-muted-foreground/40'
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }}
        onClick={() => inputRef.current?.click()}
      >
        {isUploading ? (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <Loader2 className="h-10 w-10 animate-spin" />
            <span className="text-sm">Se încarcă...</span>
          </div>
        ) : signedUrl ? (
          <img
            src={signedUrl}
            alt="Semnătură încărcată"
            className="max-h-full max-w-full object-contain p-4"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <ImagePlus className="h-10 w-10" />
            <span className="px-4 text-center text-sm">
              {isDragging ? 'Eliberează pentru upload' : 'Trage imaginea aici sau click'}
            </span>
          </div>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = '';
        }}
      />
      <div className="flex gap-2">
        <Button
          type="button"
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
          Încarcă imagine
        </Button>
        {settings?.signature_url && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => setConfirmDelete(true)}
            aria-label="Șterge imaginea semnăturii"
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        )}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge imaginea semnăturii?</AlertDialogTitle>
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
                handleDelete();
                setConfirmDelete(false);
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

// ── Scris ──────────────────────────────────────────────────────────────────
function TypedSubPanel({ settings, dealershipId: _dealershipId }: SubPanelProps) {
  const updateSettings = useUpdateDealershipSettings();
  const [text, setText] = useState(settings?.signature_typed_text ?? '');
  const [fontSlug, setFontSlug] = useState(settings?.signature_typed_font ?? DEFAULT_FONT_SLUG);

  // Sincronizează state-ul local când se încarcă/actualizează setările.
  useEffect(() => {
    setText(settings?.signature_typed_text ?? '');
    setFontSlug(settings?.signature_typed_font ?? DEFAULT_FONT_SLUG);
  }, [settings?.signature_typed_text, settings?.signature_typed_font]);

  const trimmed = text.trim();
  const isDirty =
    trimmed !== (settings?.signature_typed_text ?? '') ||
    fontSlug !== (settings?.signature_typed_font ?? DEFAULT_FONT_SLUG);

  const handleSave = () => {
    if (!trimmed) return;
    updateSettings.mutate({
      signature_typed_text: trimmed,
      signature_typed_font: fontSlug,
    });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="signature-typed-text" className="text-xs text-muted-foreground">
          Text semnătură
        </Label>
        <Input
          id="signature-typed-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ex: Ion Popescu"
          maxLength={60}
          className="h-8 text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signature-typed-font" className="text-xs text-muted-foreground">
          Font
        </Label>
        <Select value={fontSlug} onValueChange={setFontSlug}>
          <SelectTrigger id="signature-typed-font" className="h-8 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPED_FONTS.map((f) => (
              <SelectItem key={f.slug} value={f.slug} style={{ fontFamily: f.fontFamily }}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs text-muted-foreground">Previzualizare</span>
        <div className="flex h-40 items-center justify-center rounded-md border-2 border-dashed border-muted-foreground/25 bg-muted/30 px-4">
          {trimmed ? (
            <span
              className="truncate text-4xl leading-none text-foreground"
              style={{ fontFamily: fontFamilyForSlug(fontSlug) }}
            >
              {trimmed}
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">
              Scrie un text ca să vezi previzualizarea
            </span>
          )}
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        className="h-8 w-full"
        onClick={handleSave}
        disabled={!trimmed || !isDirty || updateSettings.isPending}
      >
        {updateSettings.isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Type className="mr-2 h-4 w-4" />
        )}
        Salvează textul
      </Button>
    </div>
  );
}

// ── Desenat ──────────────────────────────────────────────────────────────────
function DrawnSubPanel({ settings, dealershipId }: SubPanelProps) {
  const uploadImage = useUploadBrandingImage();
  const updateSettings = useUpdateDealershipSettings();
  const deleteImage = useDeleteBrandingImage();
  const { data: signedUrl } = useSignatureUrl(settings?.signature_drawn_url ?? null);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const isSaving =
    (uploadImage.isPending && uploadImage.variables?.type === 'signature_drawn') ||
    updateSettings.isPending;

  const handleSave = (dataUrl: string) => {
    const file = dataUrlToFile(dataUrl, 'signature_drawn.png');
    uploadImage.mutate(
      { file, type: 'signature_drawn', dealershipId },
      {
        onSuccess: (path) => updateSettings.mutate({ signature_drawn_url: path }),
      }
    );
  };

  const handleDelete = async () => {
    if (settings?.signature_drawn_url) {
      await deleteImage.mutateAsync({
        imageUrl: settings.signature_drawn_url,
        dealershipId,
        type: 'signature_drawn',
      });
    }
    updateSettings.mutate({ signature_drawn_url: null });
  };

  return (
    <div className="space-y-3">
      {signedUrl ? (
        <div className="space-y-3">
          <span className="text-xs text-muted-foreground">Semnătură salvată</span>
          <div className="flex h-40 items-center justify-center rounded-md border-2 border-dashed border-muted-foreground/25 bg-muted/30">
            <img
              src={signedUrl}
              alt="Semnătură desenată"
              className="max-h-full max-w-full object-contain p-4"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="mr-2 h-4 w-4 text-destructive" />
            Șterge și desenează din nou
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Desenează semnătura cu mouse-ul sau pe ecran tactil.
          </p>
          <SignatureCanvas onSave={handleSave} disabled={isSaving} isSaving={isSaving} />
        </>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge semnătura desenată?</AlertDialogTitle>
            <AlertDialogDescription>
              Semnătura va fi ștearsă definitiv din storage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8">Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
                setConfirmDelete(false);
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

// ── Panou principal ──────────────────────────────────────────────────────────
export function SignaturePanel() {
  const { profile } = useAuth();
  const { data: settings, isLoading } = useDealershipSettings();
  const updateSettings = useUpdateDealershipSettings();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-4 flex h-8 items-center justify-between">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const dealershipId = profile?.dealership_id;
  if (!dealershipId) return null;

  // Un mod e configurat (deci poate fi semnătura implicită) doar dacă are date.
  const configured: Record<SignatureMode, boolean> = {
    image: !!settings?.signature_url,
    typed: !!settings?.signature_typed_text,
    drawn: !!settings?.signature_drawn_url,
  };

  const defaultMode = settings?.signature_default_mode ?? '';

  const handleDefaultModeChange = (value: string) => {
    updateSettings.mutate({ signature_default_mode: value });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex h-8 items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Signature className="h-4 w-4 text-primary" />
          Semnături
        </h3>
      </div>

      <p className="mb-5 text-xs text-muted-foreground">
        Configurează semnătura dealerului în unul sau mai multe moduri. Semnătura implicită este cea
        folosită automat în documente.
      </p>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <ImagePlus className="h-4 w-4 text-primary" />
            Imagine
          </p>
          <ImageSubPanel settings={settings} dealershipId={dealershipId} />
        </div>

        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Type className="h-4 w-4 text-primary" />
            Scris
          </p>
          <TypedSubPanel settings={settings} dealershipId={dealershipId} />
        </div>

        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <PenLine className="h-4 w-4 text-primary" />
            Desenat
          </p>
          <DrawnSubPanel settings={settings} dealershipId={dealershipId} />
        </div>
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <p className="mb-3 text-sm font-medium">Semnătură implicită</p>
        <RadioGroup
          value={defaultMode}
          onValueChange={handleDefaultModeChange}
          className="flex flex-col gap-2 sm:flex-row sm:gap-6"
        >
          {(Object.keys(MODE_LABELS) as SignatureMode[]).map((mode) => {
            const isConfigured = configured[mode];
            return (
              <div key={mode} className="flex items-center gap-2">
                <RadioGroupItem
                  value={mode}
                  id={`default-${mode}`}
                  disabled={!isConfigured || updateSettings.isPending}
                />
                <Label
                  htmlFor={`default-${mode}`}
                  className={cn(
                    'text-sm',
                    !isConfigured && 'cursor-not-allowed text-muted-foreground'
                  )}
                >
                  {MODE_LABELS[mode]}
                  {!isConfigured && (
                    <span className="ml-1 text-xs text-muted-foreground">(neconfigurat)</span>
                  )}
                </Label>
              </div>
            );
          })}
        </RadioGroup>
      </div>
    </div>
  );
}
