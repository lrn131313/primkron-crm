import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Mail,
  MailCheck,
  MessageSquare,
  Pencil,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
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
import { MultiSelectPopover } from '@/components/ui/multi-select-popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { getContractTypeInfo } from '@/hooks/useContracts';
import { findDocumentType, getDocumentTypeIcon, useDocumentTypes } from '@/hooks/useDocumentTypes';
import {
  type AdminTemplateUpload,
  getTemplateUploadSignedUrl,
  type TemplateUploadStatus,
  useAdminTemplateUploads,
  useClaimTemplateUpload,
  useDeleteTemplateUpload,
  useMarkTemplateUploadProcessed,
  useNotifyTemplateReady,
  useRejectTemplateUpload,
} from '@/hooks/useTemplateUploads';
import { cn } from '@/lib/utils';
import AdminDocumentTypes from './AdminDocumentTypes';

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

const STATUS_OPTIONS = (Object.keys(STATUS_LABEL) as TemplateUploadStatus[]).map((value) => ({
  value,
  label: STATUS_LABEL[value],
}));
const TIP_OPTIONS = [
  { value: 'upload', label: 'Încărcare' },
  { value: 'modification', label: 'Cerere modificare' },
];

/** Trigger label: all-label when empty, the single option's label, else "N <noun>". */
function filterLabel(
  sel: string[],
  opts: { value: string; label: string }[],
  allLabel: string,
  plural: string
): string {
  if (!sel.length) return allLabel;
  if (sel.length === 1) return opts.find((o) => o.value === sel[0])?.label ?? allLabel;
  return `${sel.length} ${plural}`;
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export default function AdminDocumentUploads() {
  const [section, setSection] = useState<'uploads' | 'types'>('uploads');
  const [searchParams, setSearchParams] = useSearchParams();
  const dealershipFilter = searchParams.get('dealership');

  // When opened with ?dealership=:id, force the Solicitări tab so the
  // dealer scope is immediately visible (the Tipuri tab is global anyway).
  useEffect(() => {
    if (dealershipFilter && section !== 'uploads') {
      setSection('uploads');
    }
  }, [dealershipFilter, section]);

  const clearDealershipFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('dealership');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Template-uri Document"
        description="Procesează template-urile încărcate de dealeri"
      />

      <Tabs value={section} onValueChange={(v) => setSection(v as 'uploads' | 'types')}>
        <TabsList>
          <TabsTrigger value="uploads">Solicitări dealeri</TabsTrigger>
          <TabsTrigger value="types">Tipuri documente</TabsTrigger>
        </TabsList>
        <TabsContent value="uploads" className="mt-5 data-[state=inactive]:hidden">
          <UploadsSection
            dealershipFilter={dealershipFilter}
            onClearDealershipFilter={clearDealershipFilter}
          />
        </TabsContent>
        <TabsContent value="types" className="mt-5 data-[state=inactive]:hidden">
          <AdminDocumentTypes />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function UploadsSection({
  dealershipFilter,
  onClearDealershipFilter,
}: {
  dealershipFilter: string | null;
  onClearDealershipFilter: () => void;
}) {
  // Fetch ALL uploads for the (optional) dealer scope, then filter client-side.
  // Status is multi-select; Tip cerere is single-select (only 2 variants). No
  // auto-applied default filter — so a Resetează stays cleared on tab-switch/refresh.
  const [statusSel, setStatusSel] = useState<string[]>([]);
  const [tipSel, setTipSel] = useState<string[]>([]);
  const [docSel, setDocSel] = useState<string[]>([]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const { data: allUploads = [], isLoading } = useAdminTemplateUploads('all', dealershipFilter);
  const { data: registryTypes = [] } = useDocumentTypes();

  /**
   * Document-type filter options, derived from the uploads actually present
   * rather than from a fixed list — dealerships can define their own types, and
   * an option that matches nothing is just a dead end. Labelled registry-first
   * with the static fallback, exactly as each row resolves its own label, so the
   * filter and the list can't disagree about what a type is called.
   */
  const docTypeOptions = useMemo(() => {
    const byValue = new Map<string, string>();
    for (const u of allUploads) {
      if (byValue.has(u.document_type)) continue;
      const entry = findDocumentType(registryTypes, u.document_type);
      byValue.set(u.document_type, entry?.label ?? getContractTypeInfo(u.document_type).label);
    }
    return [...byValue]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ro'));
  }, [allUploads, registryTypes]);

  const uploads = useMemo(
    () =>
      allUploads.filter((u) => {
        if (statusSel.length && !statusSel.includes(u.status)) return false;
        if (
          tipSel.length &&
          !tipSel.includes(u.is_modification_request ? 'modification' : 'upload')
        )
          return false;
        if (docSel.length && !docSel.includes(u.document_type)) return false;
        return true;
      }),
    [allUploads, statusSel, tipSel, docSel]
  );

  const hasFilters = statusSel.length > 0 || tipSel.length > 0 || docSel.length > 0;
  const toggleIn = (setter: typeof setStatusSel, value: string) =>
    setter((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]));

  const dealershipName = useMemo(() => {
    if (!dealershipFilter) return null;
    // Pluck the name from the first row, if any — saves a separate fetch.
    return allUploads[0]?.dealership_name ?? null;
  }, [dealershipFilter, allUploads]);

  return (
    <div className="flex flex-col gap-5">
      {dealershipFilter && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-blue-200 bg-blue-50/50 px-3 py-2 text-sm dark:border-blue-900 dark:bg-blue-950/30">
          <div className="min-w-0 flex items-center gap-2">
            <Badge
              variant="outline"
              className="border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
            >
              Filtrat
            </Badge>
            <span className="text-xs">
              Doar pentru dealer:{' '}
              <strong className="truncate">
                {dealershipName ?? dealershipFilter.slice(0, 8)}…
              </strong>
            </span>
            <Button asChild size="sm" variant="link" className="h-auto p-0 text-xs">
              <Link to={`/administrare/dealeri/${dealershipFilter}`}>Profil dealer</Link>
            </Button>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={onClearDealershipFilter}
          >
            <XCircle className="h-3 w-3 mr-1" />
            Șterge filtru
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        <MultiSelectPopover
          open={statusOpen}
          onOpenChange={setStatusOpen}
          label={filterLabel(statusSel, STATUS_OPTIONS, 'Toate statusurile', 'statusuri')}
          items={STATUS_OPTIONS}
          selected={statusSel}
          onToggle={(v) => toggleIn(setStatusSel, v)}
          onReset={() => setStatusSel([])}
          width="sm:w-44"
        />
        <Select value={tipSel[0] ?? 'all'} onValueChange={(v) => setTipSel(v === 'all' ? [] : [v])}>
          <SelectTrigger className="h-8 w-44 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {/* „Toate solicitările", not „Toate tipurile": this picks the REQUEST
                kind (upload vs modification). The neighbouring filter is the one
                about document types, and two „tip" labels side by side read as
                the same thing. */}
            <SelectItem value="all">Toate solicitările</SelectItem>
            {TIP_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {docTypeOptions.length > 1 && (
          <MultiSelectPopover
            open={docOpen}
            onOpenChange={setDocOpen}
            label={filterLabel(docSel, docTypeOptions, 'Toate documentele', 'documente')}
            items={docTypeOptions}
            selected={docSel}
            onToggle={(v) => toggleIn(setDocSel, v)}
            onReset={() => setDocSel([])}
            width="sm:w-56"
          />
        )}
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-sm"
            // Distinguishes the toolbar's clear-all from the per-filter
            // „Resetează" inside each MultiSelectPopover — same label, different job.
            data-testid="reset-all-filters"
            onClick={() => {
              setStatusSel([]);
              setTipSel([]);
              setDocSel([]);
            }}
          >
            <X className="h-3 w-3 mr-1" aria-hidden="true" />
            Resetează
          </Button>
        )}
      </div>

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : uploads.length === 0 ? (
        <AdminStateBlock
          variant="empty"
          icon={<FileText className="h-10 w-10" aria-hidden="true" />}
          title="Nicio solicitare"
          description={
            hasFilters ? 'Nicio solicitare pentru filtrele selectate.' : 'Nu există încărcări încă.'
          }
        />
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
  const deleteUpload = useDeleteTemplateUpload();
  const notifyReady = useNotifyTemplateReady();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNotes, setRejectNotes] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // T1.3 — registry-aware label/icon, falls back to static for the 9 globals.
  const { data: registryTypes = [] } = useDocumentTypes();
  const registryEntry = findDocumentType(registryTypes, upload.document_type);
  const staticInfo = getContractTypeInfo(upload.document_type);
  const typeInfo = registryEntry
    ? { label: registryEntry.label, icon: getDocumentTypeIcon(registryEntry.icon) }
    : { label: staticInfo.label, icon: staticInfo.icon };
  const TypeIcon = typeInfo.icon;
  const isModRequest = upload.is_modification_request;
  const hasFile = !!upload.storage_path;

  const handleDownload = async () => {
    if (!upload.storage_path) return;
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

  const handleDelete = async () => {
    try {
      await deleteUpload.mutateAsync(upload);
      setDeleteOpen(false);
    } catch {
      // toasted by mutation
    }
  };

  return (
    <li
      data-testid="upload-row"
      className={cn(
        'flex flex-col gap-3 rounded-md border p-4',
        isModRequest ? 'border-amber-200 bg-amber-50/40' : 'border-border bg-card'
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'flex items-center justify-center rounded-md w-10 h-10 shrink-0',
            isModRequest ? 'bg-amber-100 text-amber-700' : 'bg-primary/10 text-primary'
          )}
        >
          {isModRequest ? <MessageSquare className="h-5 w-5" /> : <TypeIcon className="h-5 w-5" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold truncate">
              {isModRequest
                ? `Modificare la ${typeInfo.label}`
                : (upload.original_filename ?? 'Fișier necunoscut')}
            </span>
            <StatusBadge status={upload.status} />
            <Badge variant="outline">{typeInfo.label}</Badge>
            {isModRequest && (
              <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-800">
                Cerere modificare
              </Badge>
            )}
            {(upload.dealership_email_status === 'bounced' ||
              upload.dealership_email_status === 'complained') && (
              <Badge
                variant="outline"
                className="border-destructive/40 bg-destructive/10 text-destructive"
                title={
                  upload.dealership_email_status === 'complained'
                    ? 'Dealerul a marcat un email anterior ca spam'
                    : 'Email respins anterior — verifică adresa înainte să trimiți'
                }
              >
                <XCircle className="h-3 w-3 mr-1" />
                Email respins
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
            <span className="font-medium">{upload.dealership_name ?? '—'}</span>
            <span>·</span>
            <span>{upload.uploaded_by_name ?? 'Utilizator necunoscut'}</span>
            <span>·</span>
            <span>{format(new Date(upload.uploaded_at), 'dd MMM yyyy HH:mm', { locale: ro })}</span>
            {upload.file_size != null && (
              <>
                <span>·</span>
                <span>{formatBytes(upload.file_size)}</span>
              </>
            )}
            {upload.target_template_id && (
              <>
                <span>·</span>
                <span className="text-amber-700">Țintă: șablon existent</span>
              </>
            )}
          </div>
          {upload.modification_notes && (
            <p className="text-sm mt-2 px-3 py-2 rounded-md bg-card border border-amber-200 text-foreground whitespace-pre-wrap">
              {upload.modification_notes}
            </p>
          )}
          {upload.notes && (
            <p className="text-xs mt-2 px-2 py-1 rounded-md bg-muted/40 italic text-muted-foreground">
              "{upload.notes}"
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {hasFile && (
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
        )}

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

        {/* T2.1 — notify dealer (only on processed rows). */}
        {upload.status === 'processed' &&
          (upload.notified_at ? (
            <span className="inline-flex items-center text-xs text-muted-foreground gap-1.5 px-2">
              <MailCheck className="h-3.5 w-3.5 text-emerald-600" />
              Trimis {format(new Date(upload.notified_at), 'dd MMM yyyy', { locale: ro })}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 ml-1"
                onClick={() => notifyReady.mutate(upload.id)}
                disabled={notifyReady.isPending}
              >
                {notifyReady.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  'Trimite din nou'
                )}
              </Button>
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8"
              onClick={() => notifyReady.mutate(upload.id)}
              disabled={notifyReady.isPending}
            >
              {notifyReady.isPending ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Mail className="h-3.5 w-3.5 mr-1.5" />
              )}
              Notifică dealerul
            </Button>
          ))}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 ml-auto text-muted-foreground hover:text-destructive"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
          Șterge
        </Button>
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

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge solicitarea?</AlertDialogTitle>
            <AlertDialogDescription>
              {isModRequest
                ? 'Cererea de modificare va dispărea complet — atât din lista ta cât și din cea a dealerului. Acțiune ireversibilă.'
                : 'Solicitarea va dispărea complet, iar fișierul original va fi șters din Storage.'}{' '}
              {upload.status === 'processed' &&
                'Șablonul deja procesat NU este afectat — doar înregistrarea de upload.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUpload.isPending}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
              disabled={deleteUpload.isPending}
            >
              {deleteUpload.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Șterge definitiv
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
