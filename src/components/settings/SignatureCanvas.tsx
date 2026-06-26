import { Eraser, Loader2, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import { Button } from '@/components/ui/button';

interface SignatureCanvasProps {
  /** Apelat cu PNG dataURL când utilizatorul salvează o semnătură desenată. */
  onSave: (dataUrl: string) => void;
  /** Dezactivează interacțiunea (ex. în timpul unei mutații în desfășurare). */
  disabled?: boolean;
  /** Afișează spinner pe butonul Salvează cât timp upload-ul rulează. */
  isSaving?: boolean;
}

/**
 * Wrapper peste `signature_pad` v5. Gestionează dimensionarea HiDPI (canvasul
 * intern e scalat cu devicePixelRatio ca să nu apară blur) și re-dimensionarea
 * la resize. Pen + touch funcționează nativ (signature_pad ascultă pointer
 * events). Expune butoane interne „Șterge” + „Salvează”.
 */
export function SignatureCanvas({
  onSave,
  disabled = false,
  isSaving = false,
}: SignatureCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const [isEmpty, setIsEmpty] = useState(true);

  // Redimensionează canvasul la rezoluția fizică a ecranului și scalează
  // contextul. Datele existente sunt salvate/restaurate ca să nu se piardă
  // desenul la resize.
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const pad = padRef.current;
    if (!canvas || !pad) return;

    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const data = pad.toData();

    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.scale(ratio, ratio);

    // clear() resetează _isEmpty; restaurăm datele dacă existau.
    pad.clear();
    if (data.length > 0) {
      pad.fromData(data);
    }
    setIsEmpty(pad.isEmpty());
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pad = new SignaturePad(canvas, { penColor: '#111' });
    padRef.current = pad;

    const handleEnd = () => setIsEmpty(pad.isEmpty());
    pad.addEventListener('endStroke', handleEnd);

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    return () => {
      pad.removeEventListener('endStroke', handleEnd);
      pad.off();
      window.removeEventListener('resize', resizeCanvas);
      padRef.current = null;
    };
  }, [resizeCanvas]);

  const handleClear = () => {
    padRef.current?.clear();
    setIsEmpty(true);
  };

  const handleSave = () => {
    const pad = padRef.current;
    if (!pad || pad.isEmpty()) return;
    onSave(pad.toDataURL('image/png'));
  };

  return (
    <div className="space-y-3">
      <div className="rounded-md border-2 border-dashed border-muted-foreground/25 bg-muted/30">
        <canvas
          ref={canvasRef}
          className="h-40 w-full touch-none rounded-md"
          aria-label="Zonă de desenat semnătura"
        />
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 flex-1"
          onClick={handleClear}
          disabled={disabled || isEmpty}
        >
          <Eraser className="mr-2 h-4 w-4" />
          Șterge
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-8 flex-1"
          onClick={handleSave}
          disabled={disabled || isEmpty || isSaving}
        >
          {isSaving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Salvează
        </Button>
      </div>
    </div>
  );
}
