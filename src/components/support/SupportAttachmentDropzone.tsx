import { ImagePlus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { cn } from '@/lib/utils';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const MAX_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 8;

interface SupportAttachmentDropzoneProps {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
}

/**
 * Image attachment picker for the support form. Accepts files via click, drag-drop,
 * and clipboard paste (Ctrl+V). Validates mime + size + magic bytes on add so bad
 * files are rejected immediately; holds File objects (uploaded only on submit).
 */
export function SupportAttachmentDropzone({
  files,
  onChange,
  disabled,
}: SupportAttachmentDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);
  const dragCounter = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Object-URL previews, revoked on change/unmount to avoid leaks.
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [files]);

  const addFiles = useCallback(
    async (incoming: FileList | File[]) => {
      if (disabled) return;
      const valid: File[] = [];
      for (const f of Array.from(incoming)) {
        if (!ALLOWED_MIME.includes(f.type)) {
          toast.error(`${f.name || 'fișier'}: doar imagini (JPG/PNG/WEBP/GIF/AVIF).`);
          continue;
        }
        if (f.size > MAX_SIZE) {
          toast.error(`${f.name}: depășește 5MB.`);
          continue;
        }
        const ok = await validateFileMagicBytes(f);
        if (!ok) {
          toast.error(`${f.name}: conținutul nu corespunde tipului declarat.`);
          continue;
        }
        valid.push(f);
      }
      if (valid.length === 0) return;
      const room = MAX_FILES - files.length;
      if (valid.length > room) {
        toast.error(
          room <= 0
            ? `Ai atins limita de ${MAX_FILES} imagini.`
            : `Au fost adăugate doar primele ${room} din ${valid.length} imagini (limită ${MAX_FILES}).`
        );
      }
      if (room > 0) onChange([...files, ...valid.slice(0, room)]);
    },
    [files, onChange, disabled]
  );

  useEffect(() => {
    if (disabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgs: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f?.type.startsWith('image/')) imgs.push(f);
        }
      }
      if (imgs.length > 0) {
        e.preventDefault();
        addFiles(imgs);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [addFiles, disabled]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current++;
    setIsDragging(true);
  };
  const handleDragLeave = () => {
    dragCounter.current--;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsDragging(false);
    }
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        disabled={disabled}
        className={cn(
          'flex w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground transition-colors',
          isDragging && 'border-primary bg-primary/5',
          disabled && 'cursor-not-allowed opacity-50'
        )}
      >
        <ImagePlus className="h-5 w-5" aria-hidden="true" />
        <span>
          Trage imagini aici, lipește (Ctrl+V) sau{' '}
          <span className="font-medium text-foreground">click pentru a încărca</span>
        </span>
        <span className="text-xs">
          JPG/PNG/WEBP/GIF/AVIF · max 5MB · până la {MAX_FILES} imagini
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${f.lastModified}`} className="relative">
              {previews[i] ? (
                <img
                  src={previews[i]}
                  alt={f.name}
                  className="h-16 w-16 rounded-md border object-cover"
                />
              ) : (
                // Object URL not ready for this frame (effect runs post-render) —
                // show a neutral box instead of an empty-src <img>.
                <div className="h-16 w-16 rounded-md border bg-muted" />
              )}
              <button
                type="button"
                onClick={() => onChange(files.filter((_, idx) => idx !== i))}
                disabled={disabled}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-destructive p-0.5 text-destructive-foreground shadow"
                aria-label={`Elimină ${f.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
