import { FileText, ImagePlus, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export interface IncidentFormData {
  description: string;
  damage_zones: string;
  responsible_party: 'client' | 'agent' | 'third_party';
  police_report_number: string;
  insurance_company: string;
  insurance_type: 'RCA' | 'CASCO' | '';
  insurance_policy_number: string;
  photos: File[];
  documents: File[];
}

interface IncidentReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: IncidentFormData) => void;
  defaultValues?: Partial<IncidentFormData>;
  isSubmitting?: boolean;
}

const INITIAL_FORM: IncidentFormData = {
  description: '',
  damage_zones: '',
  responsible_party: 'client',
  police_report_number: '',
  insurance_company: '',
  insurance_type: '',
  insurance_policy_number: '',
  photos: [],
  documents: [],
};

const RESPONSIBLE_LABELS: Record<string, string> = {
  client: 'Client',
  agent: 'Agent',
  third_party: 'Terță parte',
};

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const ALLOWED_PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic']);
const ALLOWED_DOC_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx']);

function filterFiles(raw: File[], allowedExts: Set<string>): File[] {
  const accepted: File[] = [];
  for (const file of raw) {
    const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
    if (!allowedExts.has(ext)) {
      toast.error(`${file.name} — tip de fișier neacceptat`);
      continue;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error(`${file.name} depășește limita de 25MB`);
      continue;
    }
    accepted.push(file);
  }
  return accepted;
}

export function IncidentReportDialog({
  open,
  onOpenChange,
  onSubmit,
  defaultValues,
  isSubmitting = false,
}: IncidentReportDialogProps) {
  const isEdit = !!defaultValues;
  const photosInputRef = useRef<HTMLInputElement>(null);
  const docsInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<IncidentFormData>(() => ({
    ...INITIAL_FORM,
    ...defaultValues,
  }));

  const update = <K extends keyof IncidentFormData>(key: K, value: IncidentFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.description.trim() || !form.responsible_party) return;
    onSubmit(form);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setForm({ ...INITIAL_FORM, ...defaultValues });
    }
    onOpenChange(next);
  };

  const showInsurance = form.insurance_company.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Editează Incident' : 'Raportează Incident'}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? 'Modifică detaliile incidentului raportat.'
                : 'Completează detaliile incidentului survenit în timpul test-drive-ului.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="incident-description">
                Descriere <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="incident-description"
                placeholder="Descrie ce s-a întâmplat..."
                value={form.description}
                onChange={(e) => update('description', e.target.value)}
                className="bg-muted/30"
                rows={3}
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="incident-zones">Zone afectate</Label>
              <Input
                id="incident-zones"
                placeholder="ex: bară față, ușă stânga, oglindă dreapta"
                value={form.damage_zones}
                onChange={(e) => update('damage_zones', e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            <div className="grid gap-2">
              <Label>
                Persoana vinovată <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.responsible_party}
                onValueChange={(v) =>
                  update('responsible_party', v as IncidentFormData['responsible_party'])
                }
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Selectează..." />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(RESPONSIBLE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="incident-police">Nr. dosar poliție</Label>
              <Input
                id="incident-police"
                placeholder="Opțional"
                value={form.police_report_number}
                onChange={(e) => update('police_report_number', e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="incident-insurer">Asigurator</Label>
              <Input
                id="incident-insurer"
                placeholder="Opțional"
                value={form.insurance_company}
                onChange={(e) => update('insurance_company', e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            {showInsurance && (
              <>
                <div className="grid gap-2">
                  <Label>Tip asigurare</Label>
                  <Select
                    value={form.insurance_type}
                    onValueChange={(v) =>
                      update('insurance_type', v as IncidentFormData['insurance_type'])
                    }
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RCA">RCA</SelectItem>
                      <SelectItem value="CASCO">CASCO</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="incident-policy">Nr. poliță asigurare</Label>
                  <Input
                    id="incident-policy"
                    placeholder="Numărul poliței"
                    value={form.insurance_policy_number}
                    onChange={(e) => update('insurance_policy_number', e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
              </>
            )}

            {!isEdit && (
              <>
                <div className="grid gap-2">
                  <Label>Poze incident</Label>
                  <input
                    ref={photosInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const raw = e.target.files ? Array.from(e.target.files) : [];
                      const accepted = filterFiles(raw, ALLOWED_PHOTO_EXTS);
                      if (accepted.length > 0) {
                        update('photos', [...form.photos, ...accepted]);
                      }
                      e.target.value = '';
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-sm"
                    onClick={() => photosInputRef.current?.click()}
                  >
                    <ImagePlus className="h-3.5 w-3.5 mr-1.5" />
                    Selectează poze
                  </Button>
                  {form.photos.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {form.photos.length}{' '}
                      {form.photos.length === 1 ? 'fișier selectat' : 'fișiere selectate'}
                    </p>
                  )}
                </div>

                <div className="grid gap-2">
                  <Label>Documente</Label>
                  <input
                    ref={docsInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const raw = e.target.files ? Array.from(e.target.files) : [];
                      const accepted = filterFiles(raw, ALLOWED_DOC_EXTS);
                      if (accepted.length > 0) {
                        update('documents', [...form.documents, ...accepted]);
                      }
                      e.target.value = '';
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-sm"
                    onClick={() => docsInputRef.current?.click()}
                  >
                    <FileText className="h-3.5 w-3.5 mr-1.5" />
                    Selectează documente
                  </Button>
                  {form.documents.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {form.documents.length}{' '}
                      {form.documents.length === 1 ? 'fișier selectat' : 'fișiere selectate'}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-sm"
              onClick={() => handleOpenChange(false)}
            >
              Anulează
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              className="h-8 text-sm"
              disabled={isSubmitting || !form.description.trim()}
            >
              {isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              {isEdit ? 'Salvează' : 'Raportează'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
