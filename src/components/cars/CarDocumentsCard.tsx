import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CAR_DOCUMENTS } from '@/constants/carDocuments';

interface CarDocumentsCardProps {
  selectedDocuments: string[];
  customDocuments: string;
  onDocumentsChange: (documents: string[]) => void;
  onCustomDocumentsChange: (text: string) => void;
}

/**
 * Actele predate odată cu mașina. Aceeași pereche catalog-bifabil + text liber
 * ca la dotări (`CarEquipmentTab`), fără categorii pliabile — sunt unsprezece
 * rânduri, iar ascunderea lor ar costa mai mult decât spațiul câștigat.
 *
 * Ce se bifează aici ajunge pe hârtie în DOUĂ documente: contractul cadru art.
 * 3.3 și Anexa 3 (PV predare-primire). De asta cardul o spune explicit — altfel
 * o bifă pusă din reflex ajunge o obligație contractuală.
 */
export function CarDocumentsCard({
  selectedDocuments,
  customDocuments,
  onDocumentsChange,
  onCustomDocumentsChange,
}: CarDocumentsCardProps) {
  const toggle = (doc: string) => {
    if (selectedDocuments.includes(doc)) {
      onDocumentsChange(selectedDocuments.filter((d) => d !== doc));
    } else {
      onDocumentsChange([...selectedDocuments, doc]);
    }
  };

  const count = selectedDocuments.length;

  return (
    <div className="rounded-md border bg-background">
      <div className="flex h-8 items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Actele mașinii</span>
          {count > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
              {count}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4 border-t p-3">
        <p className="text-xs text-muted-foreground">
          Ce bifezi aici se tipărește în contractul de vânzare-cumpărare (art. 3.3, actele pe care
          vânzătorul se obligă să le predea) și în procesul-verbal de predare-primire.
        </p>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {CAR_DOCUMENTS.map((doc) => (
            <label key={doc} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
              <Checkbox
                checked={selectedDocuments.includes(doc)}
                onCheckedChange={() => toggle(doc)}
              />
              <span className="leading-tight">{doc}</span>
            </label>
          ))}
        </div>

        {count > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-sm text-muted-foreground"
            onClick={() => onDocumentsChange([])}
          >
            <X className="mr-1 h-3 w-3" />
            Deselectează tot ({count})
          </Button>
        )}

        <div className="space-y-1.5 border-t pt-3">
          <Label className="text-sm font-medium">Alte acte</Label>
          <Textarea
            value={customDocuments}
            onChange={(e) => onCustomDocumentsChange(e.target.value)}
            placeholder="Acte care nu sunt în listă, separate prin virgulă..."
            rows={2}
          />
          <p className="text-xs text-muted-foreground">
            Separă fiecare act cu o virgulă (ex: Declarație vamală, A doua cheie). Se tipăresc după
            cele bifate, în ordinea scrisă.
          </p>
        </div>
      </div>
    </div>
  );
}
