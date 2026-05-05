import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckCircle2, CloudUpload, FileText, Loader2, Trash2, XCircle } from 'lucide-react';
import { useRef, useState } from 'react';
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
import { CONTRACT_TYPES, type ContractType, getContractTypeInfo } from '@/hooks/useContracts';
import {
  type TemplateUpload,
  type TemplateUploadStatus,
  useDeleteTemplateUpload,
  useTemplateUploads,
  useUploadTemplate,
} from '@/hooks/useTemplateUploads';

/**
 * D-U6 Slice 6b — dealership-side intray.
 *
 * Replaces the static email callout with a real upload zone. Dealers
 * pick a document type + a PDF/DOCX, send it to PrimKron, and see the
 * processing status update. Once SaaS owner publishes the resulting
 * template, the row flips to `processed` and the dealership picks up
 * the personalised template automatically (via `useCreateContract`'s
 * lookup in `dealership_document_templates`).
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

export function DocumentUploadIntrayCard() {
  const { data: uploads = [], isLoading } = useTemplateUploads();
  const upload = useUploadTemplate();
  const deleteUpload = useDeleteTemplateUpload();

  const [selectedType, setSelectedType] = useState<ContractType | ''>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <CloudUpload className="h-4 w-4 text-primary" />
          Trimite contractele tale
        </h3>
      </div>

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
            disabled={upload.isPending}
          >
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder="Tip document..." />
            </SelectTrigger>
            <SelectContent>
              {CONTRACT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={!selectedType || upload.isPending}
            onClick={triggerPick}
          >
            {upload.isPending ? (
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

interface UploadRowProps {
  upload: TemplateUpload;
  onDelete: (u: TemplateUpload) => void;
  deleting: boolean;
}

function UploadRow({ upload, onDelete, deleting }: UploadRowProps) {
  const typeInfo = getContractTypeInfo(upload.document_type);
  const TypeIcon = typeInfo.icon;
  return (
    <div className="flex items-center gap-3 rounded-md border border-border bg-muted/30 p-3">
      <div className="flex items-center justify-center rounded-md w-9 h-9 shrink-0 bg-primary/10 text-primary">
        <TypeIcon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium truncate">{upload.original_filename}</span>
          <StatusBadge status={upload.status} />
        </div>
        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
          <span>{typeInfo.label}</span>
          <span>·</span>
          <span>{formatBytes(upload.file_size)}</span>
          <span>·</span>
          <span>
            Trimis {format(new Date(upload.uploaded_at), 'dd MMM yyyy HH:mm', { locale: ro })}
          </span>
        </div>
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
