import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  CheckCircle2,
  CloudUpload,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { type ContractType, getContractTypeInfo } from '@/hooks/useContracts';
import { findDocumentType, getDocumentTypeIcon, useDocumentTypes } from '@/hooks/useDocumentTypes';
import {
  type TemplateUpload,
  type TemplateUploadStatus,
  useDeleteTemplateUpload,
  useTemplateUploads,
  useUploadTemplate,
} from '@/hooks/useTemplateUploads';
import { cn } from '@/lib/utils';

/**
 * D-U6 Slice 6b — dealership-side intray.
 *
 * Two flows (T1.1):
 *   - "Trimite contract nou" — dealer uploads a brand-new template (PDF/DOCX).
 *     Existing flow.
 *   - "Solicită modificare" — dealer asks for a tweak to an existing
 *     template. Required: notes describing the change. Optional: an
 *     annotated PDF/DOCX.
 *
 * The modification flow is triggered from <DocumentTemplatesTab> via the
 * imperative `openModificationRequest({ documentType, templateId, templateLabel })`
 * exposed through the parent ref. When invoked, the card scrolls itself
 * into view and switches to modification-request mode.
 */

const ACCEPT =
  '.pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword';
const STATUS_LABEL: Record<TemplateUploadStatus, string> = {
  pending: 'În așteptare',
  in_review: 'În lucru',
  processed: 'Prelucrat',
  rejected: 'Respins',
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

interface ModificationContext {
  documentType: ContractType;
  templateId: string | null;
  templateLabel: string;
}

export interface DocumentUploadIntrayCardHandle {
  openModificationRequest: (ctx: ModificationContext) => void;
}

export const DocumentUploadIntrayCard = forwardRef<DocumentUploadIntrayCardHandle>(
  function DocumentUploadIntrayCard(_props, ref) {
    const { data: uploads = [], isLoading } = useTemplateUploads();
    const upload = useUploadTemplate();
    const deleteUpload = useDeleteTemplateUpload();

    const [selectedType, setSelectedType] = useState<ContractType | ''>('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Modification-request mode
    const [modContext, setModContext] = useState<ModificationContext | null>(null);
    const [modNotes, setModNotes] = useState('');
    const [modFile, setModFile] = useState<File | null>(null);
    const modFileInputRef = useRef<HTMLInputElement>(null);
    const cardRef = useRef<HTMLDivElement>(null);

    useImperativeHandle(
      ref,
      () => ({
        openModificationRequest: (ctx) => {
          setModContext(ctx);
          setModNotes('');
          setModFile(null);
        },
      }),
      []
    );

    // Scroll into view + focus the textarea whenever modification mode is opened.
    useEffect(() => {
      if (!modContext) return;
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [modContext]);

    const triggerPick = () => {
      if (!selectedType) return;
      fileInputRef.current?.click();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedType) return;
      try {
        await upload.mutateAsync({ file, document_type: selectedType });
        setSelectedType('');
      } catch {
        // toasted by mutation
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    const handleModFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      setModFile(file);
    };

    const handleModSubmit = async () => {
      if (!modContext || !modNotes.trim()) return;
      try {
        await upload.mutateAsync({
          file: modFile,
          document_type: modContext.documentType,
          is_modification_request: true,
          target_template_id: modContext.templateId,
          modification_notes: modNotes.trim(),
        });
        // Reset on success
        setModContext(null);
        setModNotes('');
        setModFile(null);
        if (modFileInputRef.current) modFileInputRef.current.value = '';
      } catch {
        // toasted by mutation
      }
    };

    const handleModCancel = () => {
      setModContext(null);
      setModNotes('');
      setModFile(null);
      if (modFileInputRef.current) modFileInputRef.current.value = '';
    };

    return (
      <div ref={cardRef} className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <CloudUpload className="h-4 w-4 text-primary" />
            {modContext
              ? `Solicită modificare — ${modContext.templateLabel}`
              : 'Trimite contractele tale'}
          </h3>
          {modContext && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8"
              onClick={handleModCancel}
              disabled={upload.isPending}
            >
              <X className="h-4 w-4 mr-1.5" />
              Renunță
            </Button>
          )}
        </div>

        {modContext ? (
          <ModificationRequestForm
            modContext={modContext}
            modNotes={modNotes}
            setModNotes={setModNotes}
            modFile={modFile}
            modFileInputRef={modFileInputRef}
            handleModFilePick={handleModFilePick}
            handleModSubmit={handleModSubmit}
            isSubmitting={upload.isPending}
          />
        ) : (
          <NewUploadForm
            selectedType={selectedType}
            setSelectedType={setSelectedType}
            triggerPick={triggerPick}
            fileInputRef={fileInputRef}
            handleFileChange={handleFileChange}
            isSubmitting={upload.isPending}
          />
        )}

        {/* Uploads list */}
        {isLoading ? (
          <div className="mt-5 flex flex-col gap-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : uploads.length > 0 ? (
          <div className="mt-5 flex flex-col gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-foreground/80">
              Documente trimise
            </h4>
            {uploads.map((u) => (
              <UploadRow
                key={u.id}
                upload={u}
                onDelete={(row) => deleteUpload.mutate(row)}
                deleting={deleteUpload.isPending}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }
);

interface NewUploadFormProps {
  selectedType: ContractType | '';
  setSelectedType: (v: ContractType | '') => void;
  triggerPick: () => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isSubmitting: boolean;
}

function NewUploadForm({
  selectedType,
  setSelectedType,
  triggerPick,
  fileInputRef,
  handleFileChange,
  isSubmitting,
}: NewUploadFormProps) {
  // T1.3 — pull document types from registry so admin-added globals + dealer
  // customs appear automatically. Falls back to empty array on first load.
  const { data: registryTypes = [] } = useDocumentTypes();
  return (
    <>
      <p className="text-sm text-muted-foreground mb-4">
        Încarcă contractele tale existente (PDF sau DOCX). Echipa PrimKron le transcrie în platformă
        și le poziționează chip-urile dinamice (nume client, mașină, preț etc.) — durata estimată:{' '}
        <strong>până la 48h</strong>. După prelucrare, contractele noi de acel tip vor folosi
        automat șablonul tău.
      </p>

      <div className="max-w-sm mx-auto mt-4">
        <div className="flex flex-col gap-3 p-4 rounded-md border border-dashed border-border bg-muted/30 hover:bg-muted/50 transition-colors">
          <Select
            value={selectedType}
            onValueChange={(v) => setSelectedType(v as ContractType)}
            disabled={isSubmitting}
          >
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder="Tip document..." />
            </SelectTrigger>
            <SelectContent>
              {registryTypes.map((t) => (
                <SelectItem key={t.id} value={t.slug}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={!selectedType || isSubmitting}
            onClick={triggerPick}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <CloudUpload className="h-4 w-4 mr-2" />
            )}
            Selectează fișier
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={handleFileChange}
          />
          <p className="text-xs text-muted-foreground text-center">PDF sau DOCX • max. 20 MB</p>
        </div>
      </div>
    </>
  );
}

interface ModificationRequestFormProps {
  modContext: ModificationContext;
  modNotes: string;
  setModNotes: (v: string) => void;
  modFile: File | null;
  modFileInputRef: React.RefObject<HTMLInputElement>;
  handleModFilePick: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleModSubmit: () => void;
  isSubmitting: boolean;
}

function ModificationRequestForm({
  modContext,
  modNotes,
  setModNotes,
  modFile,
  modFileInputRef,
  handleModFilePick,
  handleModSubmit,
  isSubmitting,
}: ModificationRequestFormProps) {
  return (
    <div className="flex flex-col gap-3 p-4 rounded-md border border-amber-200 bg-amber-50/50">
      <p className="text-sm text-foreground">
        Descrie pe scurt ce vrei să modificăm în șablonul{' '}
        <strong>{modContext.templateLabel}</strong>. Echipa PrimKron procesează cererea în maxim 48h
        și te anunță pe email când șablonul e actualizat.
      </p>

      <Textarea
        value={modNotes}
        onChange={(e) => setModNotes(e.target.value)}
        rows={5}
        placeholder="Ex: La Articolul 5, alineatul 2, vrem să adăugăm clauza despre garanția extinsă de 2 ani. Textul exact: ..."
        className="bg-card"
        disabled={isSubmitting}
      />

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>Opțional: atașează un PDF/DOCX cu modificările marcate.</span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          onClick={() => modFileInputRef.current?.click()}
          disabled={isSubmitting}
        >
          <CloudUpload className="h-3.5 w-3.5 mr-1.5" />
          {modFile ? 'Schimbă fișier' : 'Atașează fișier'}
        </Button>
        {modFile && (
          <span className="text-xs text-muted-foreground truncate flex-1">
            {modFile.name} · {formatBytes(modFile.size)}
          </span>
        )}
        <input
          ref={modFileInputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={handleModFilePick}
        />
      </div>

      <div className="flex justify-end pt-2 border-t border-amber-200">
        <Button
          type="button"
          size="sm"
          className="h-8"
          onClick={handleModSubmit}
          disabled={isSubmitting || !modNotes.trim()}
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Send className="h-4 w-4 mr-2" />
          )}
          Trimite solicitarea
        </Button>
      </div>
    </div>
  );
}

interface UploadRowProps {
  upload: TemplateUpload;
  onDelete: (u: TemplateUpload) => void;
  deleting: boolean;
}

function UploadRow({ upload, onDelete, deleting }: UploadRowProps) {
  // T1.3 — prefer registry over static map. Falls back to static for the
  // 9 baseline globals; for unknown slugs renders the slug as label.
  const { data: registryTypes = [] } = useDocumentTypes();
  const registryEntry = findDocumentType(registryTypes, upload.document_type);
  const staticInfo = getContractTypeInfo(upload.document_type);
  const typeInfo = registryEntry
    ? {
        label: registryEntry.label,
        icon: getDocumentTypeIcon(registryEntry.icon),
      }
    : { label: staticInfo.label, icon: staticInfo.icon };
  const TypeIcon = typeInfo.icon;
  const isModRequest = upload.is_modification_request;
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-md border p-3',
        isModRequest ? 'border-amber-200 bg-amber-50/40' : 'border-border bg-muted/30'
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-md w-9 h-9 shrink-0',
          isModRequest ? 'bg-amber-100 text-amber-700' : 'bg-primary/10 text-primary'
        )}
      >
        {isModRequest ? <MessageSquare className="h-4 w-4" /> : <TypeIcon className="h-4 w-4" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium truncate">
            {isModRequest
              ? `Modificare la ${typeInfo.label}`
              : (upload.original_filename ?? 'Fișier necunoscut')}
          </span>
          <StatusBadge status={upload.status} />
          {isModRequest && (
            <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-800">
              Cerere modificare
            </Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
          <span>{typeInfo.label}</span>
          {upload.file_size != null && (
            <>
              <span>·</span>
              <span>{formatBytes(upload.file_size)}</span>
            </>
          )}
          <span>·</span>
          <span>
            Trimis {format(new Date(upload.uploaded_at), 'dd MMM yyyy HH:mm', { locale: ro })}
          </span>
        </div>
        {upload.modification_notes && (
          <p className="text-xs mt-1 px-2 py-1 rounded-md bg-card italic text-muted-foreground">
            "{upload.modification_notes}"
          </p>
        )}
        {upload.notes && (
          <p className="text-xs mt-1 text-muted-foreground italic">"{upload.notes}"</p>
        )}
      </div>
      {upload.status === 'pending' && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
          title="Anulează încărcarea"
          aria-label="Anulează încărcarea"
          disabled={deleting}
          onClick={() => onDelete(upload)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: TemplateUploadStatus }) {
  if (status === 'processed') {
    return (
      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700">
        <CheckCircle2 className="h-3 w-3 mr-1" />
        {STATUS_LABEL[status]}
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge variant="outline" className="border-destructive/40 bg-destructive/10 text-destructive">
        <XCircle className="h-3 w-3 mr-1" />
        {STATUS_LABEL[status]}
      </Badge>
    );
  }
  if (status === 'in_review') {
    return (
      <Badge variant="outline" className="border-blue-300 bg-blue-50 text-blue-700">
        <FileText className="h-3 w-3 mr-1" />
        {STATUS_LABEL[status]}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
      {STATUS_LABEL[status]}
    </Badge>
  );
}
