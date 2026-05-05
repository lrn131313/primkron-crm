import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckCircle2, Download, FileText, Loader2, Pencil, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { getContractTypeInfo } from '@/hooks/useContracts';
import {
  type AdminTemplateUpload,
  getTemplateUploadSignedUrl,
  type TemplateUploadStatus,
  useAdminTemplateUploads,
  useClaimTemplateUpload,
  useMarkTemplateUploadProcessed,
  useRejectTemplateUpload,
} from '@/hooks/useTemplateUploads';

/**
 * D-U6 Slice 6b — saas_admin intray dashboard.
 *
 * Lists every dealership's template uploads with status filters.
 * Workflow:
 *   1. `Pending` rows show a "Începe prelucrarea" → `claim_template_upload`
 *      flips status to `in_review` and stamps `processed_by`.
 *   2. Admin opens "Editează șablonul" → navigates to
 *      `/setari/documente/sablon/:type?dealership=:id` (act-as flow,
 *      gated server-side by RLS that already grants saas_admin write
 *      access to `dealership_document_templates`).
 *   3. After publishing, admin clicks "Marchează prelucrat" → upload row
 *      flips to `processed` and links to the new template.
 *   4. If the upload is unusable (illegible, wrong type, etc.), admin
 *      uses "Respinge" with a notes explanation surfaced to the dealer.
 */

const STATUS_LABEL: Record<TemplateUploadStatus, string> = {
  pending: 'În așteptare',
  in_review: 'În lucru',
  processed: 'Prelucrate',
  rejected: 'Respinse',
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export default function AdminDocumentUploads() {
  const [filter, setFilter] = useState<TemplateUploadStatus | 'all'>('pending');
  const { data: uploads = [], isLoading } = useAdminTemplateUploads(filter);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 min-h-8">
        <FileText className="h-5 w-5 text-primary" />
        <h1 className="text-base font-semibold">Șabloane trimise de dealeri</h1>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as TemplateUploadStatus | 'all')}>
        <TabsList>
          <TabsTrigger value="pending">{STATUS_LABEL.pending}</TabsTrigger>
          <TabsTrigger value="in_review">{STATUS_LABEL.in_review}</TabsTrigger>
          <TabsTrigger value="processed">{STATUS_LABEL.processed}</TabsTrigger>
          <TabsTrigger value="rejected">{STATUS_LABEL.rejected}</TabsTrigger>
          <TabsTrigger value="all">Toate</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : uploads.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Nu există încărcări în această categorie.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {uploads.map((u) => (
            <UploadCard key={u.id} upload={u} />
          ))}
        </ul>
      )}
    </div>
  );
}

function UploadCard({ upload }: { upload: AdminTemplateUpload }) {
  const navigate = useNavigate();
  const claim = useClaimTemplateUpload();
  const markProcessed = useMarkTemplateUploadProcessed();
  const reject = useRejectTemplateUpload();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNotes, setRejectNotes] = useState('');
  const [downloading, setDownloading] = useState(false);

  const typeInfo = getContractTypeInfo(upload.document_type);
  const TypeIcon = typeInfo.icon;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = await getTemplateUploadSignedUrl(upload.storage_path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Eroare la descărcare');
    } finally {
      setDownloading(false);
    }
  };

  const handleEdit = async () => {
    if (upload.status === 'pending') {
      // Auto-claim before opening the editor so two admins don't step on each other.
      await claim.mutateAsync(upload.id);
    }
    navigate(
      `/setari/documente/sablon/${upload.document_type}?dealership=${upload.dealership_id}&upload=${upload.id}`
    );
  };

  const handleReject = async () => {
    if (!rejectNotes.trim()) return;
    await reject.mutateAsync({ id: upload.id, notes: rejectNotes.trim() });
    setRejectOpen(false);
    setRejectNotes('');
  };

  return (
    <li className="flex flex-col gap-3 rounded-md border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="flex items-center justify-center rounded-md w-10 h-10 shrink-0 bg-primary/10 text-primary">
          <TypeIcon className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold truncate">{upload.original_filename}</span>
            <StatusBadge status={upload.status} />
            <Badge variant="outline">{typeInfo.label}</Badge>
          </div>
          <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
            <span className="font-medium">{upload.dealership_name ?? '—'}</span>
            <span>·</span>
            <span>{upload.uploaded_by_name ?? 'Utilizator necunoscut'}</span>
            <span>·</span>
            <span>{format(new Date(upload.uploaded_at), 'dd MMM yyyy HH:mm', { locale: ro })}</span>
            <span>·</span>
            <span>{formatBytes(upload.file_size)}</span>
          </div>
          {upload.notes && (
            <p className="text-xs mt-2 px-2 py-1 rounded-md bg-muted/40 italic text-muted-foreground">
              "{upload.notes}"
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          onClick={handleDownload}
          disabled={downloading}
        >
          {downloading ? (
            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5 mr-1.5" />
          )}
          Descarcă
        </Button>

        {(upload.status === 'pending' || upload.status === 'in_review') && (
          <>
            <Button type="button" size="sm" className="h-8" onClick={handleEdit}>
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Editează șablonul
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() =>
                markProcessed.mutate({
                  id: upload.id,
                  templateId: null,
                  notes: null,
                })
              }
              disabled={markProcessed.isPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Marchează prelucrat
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-destructive hover:text-destructive"
              onClick={() => setRejectOpen(true)}
            >
              <XCircle className="h-3.5 w-3.5 mr-1.5" />
              Respinge
            </Button>
          </>
        )}
      </div>

      <AlertDialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Respinge încărcarea?</AlertDialogTitle>
            <AlertDialogDescription>
              Mesajul tău va fi vizibil pentru dealer la "Documente trimise". Explică pe scurt de ce
              nu poate fi prelucrată (de ex. fișier ilizibil, format greșit, conținut lipsă).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={rejectNotes}
            onChange={(e) => setRejectNotes(e.target.value)}
            rows={4}
            placeholder="Motivul respingerii..."
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reject.isPending}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleReject}
              disabled={reject.isPending || !rejectNotes.trim()}
            >
              {reject.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Respinge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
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
