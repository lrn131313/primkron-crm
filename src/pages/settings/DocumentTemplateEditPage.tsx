import { EditorContent, type JSONContent, useEditor } from '@tiptap/react';
import {
  ArrowLeft,
  Bold,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Redo,
  RotateCcw,
  Save,
  SeparatorHorizontal,
  Sparkles,
  Strikethrough,
  Undo,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ChipPicker } from '@/components/contracts/document-editor/ChipPicker';
import { DocumentVariablesProvider } from '@/components/contracts/document-editor/documentVariablesContext';
import {
  buildEditorExtensions,
  EMPTY_DOC,
} from '@/components/contracts/document-editor/editorExtensions';
import { PageCountBadge } from '@/components/contracts/document-editor/PageCountBadge';
import { PageNavigator } from '@/components/contracts/document-editor/PageNavigator';
import { PaginationGuide } from '@/components/contracts/document-editor/paginationGuide';
import { SignaturePicker } from '@/components/contracts/document-editor/SignaturePicker';
import { TableMenu } from '@/components/contracts/document-editor/TableMenu';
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
import { ErrorCard } from '@/components/ui/error-card';
import { useAuth } from '@/hooks/useAuth';
import {
  CONTRACT_TYPES,
  type Contract,
  type ContractType,
  getContractTypeInfo,
} from '@/hooks/useContracts';
import {
  useDeleteDocumentTemplate,
  useDocumentTemplate,
  useUpsertDocumentTemplate,
} from '@/hooks/useDocumentTemplates';
import { getDocumentTypeIcon, useDocumentTypes } from '@/hooks/useDocumentTypes';
import { useMarkTemplateUploadProcessed } from '@/hooks/useTemplateUploads';
import { cn } from '@/lib/utils';

/**
 * D-U6 Slice 6 — Per-dealership template editor.
 *
 * Mounts the same Tiptap editor (with the `contractVariable` chip
 * extension) that the contract editor uses, but on a
 * `dealership_document_templates` row instead of a `contracts` row.
 *
 * Two key UX differences from the contract editor:
 *   * No autosave. Templates are edited deliberately; an explicit Save
 *     button avoids accidental writes while the SaaS-owner is rewriting
 *     bigger sections.
 *   * Chips show `[Label]` placeholders (no live data). The
 *     `DocumentVariablesProvider` is fed an empty resolver so chip
 *     rendering falls through to the label fallback in `<VariableChip>`.
 */

// T1.3 — VALID_TYPES is the union of:
//   - CONTRACT_TYPES (9 baseline globals, compile-time safe)
//   - any registry slugs (admin-added globals + per-dealer customs the
//     current user can SELECT via RLS)
// During registry load, we treat the slug as VALID if it's in the static
// map; the registry overlay refines after fetch completes.
const STATIC_VALID_TYPES = new Set(CONTRACT_TYPES.map((t) => t.value));

export default function DocumentTemplateEditPage() {
  const { type } = useParams<{ type: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const { data: registryTypes = [], isLoading: registryLoading } = useDocumentTypes();

  // Slug is "valid" if known by either source. Cast to ContractType for
  // downstream consumers that still use the narrow union (template
  // upsert mutation, etc.). Custom slugs flow through as `string`.
  const isValidSlug =
    !!type &&
    (STATIC_VALID_TYPES.has(type as ContractType) || registryTypes.some((t) => t.slug === type));
  const documentType = (isValidSlug ? type : null) as ContractType | null;

  // D-U6 Slice 6b — saas_admin "act as dealership" via `?dealership=:id`.
  // For regular users this query param is ignored (the hooks guard on role
  // anyway, and RLS would block cross-tenant access in any case).
  const overrideDealershipId =
    role === 'saas_admin' ? (searchParams.get('dealership') ?? null) : null;
  const isActingAsDealer = !!overrideDealershipId;

  // T1.1 — read-only preview for dealers. Admin can also force readonly via
  // the same query param (e.g., for review screenshots). When readonly, the
  // editor renders content but blocks edits + the toolbar + the Save button.
  const isReadonly = searchParams.get('readonly') === '1';

  const {
    data: template,
    isLoading,
    error,
  } = useDocumentTemplate(documentType, overrideDealershipId);
  const upsert = useUpsertDocumentTemplate(overrideDealershipId);
  // Review F1 — restore-to-default while acting as the dealer: the delete
  // must target the ACT-AS dealership's override row, not the admin's own.
  const deleteTemplate = useDeleteDocumentTemplate(overrideDealershipId);
  const markProcessed = useMarkTemplateUploadProcessed();
  const [hasChanges, setHasChanges] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);

  // When acting-as via the admin intray, the URL also carries `?upload=:id`
  // so the first save auto-links the resulting template to the upload row
  // and flips its status to `processed`.
  const intrayUploadId = isActingAsDealer ? searchParams.get('upload') : null;

  // Task 16: `template` resolves dealer override → global default (see
  // useDocumentTemplate). No row at all (future type without a global
  // seed) → empty document.
  const initialContent: JSONContent = useMemo(() => {
    if (template?.body_json) return template.body_json as JSONContent;
    return EMPTY_DOC;
    /* 🟥 Doar id-ul șablonului, NU `body_json`. Ăsta e conținutul de PORNIRE:
       dacă ar asculta corpul, fiecare salvare ar reîncărca editorul peste ce
       tocmai a scris omul. */
  }, [template?.id, documentType]);

  const editor = useEditor(
    {
      // PaginationGuide is view-only; appended here (not in
      // buildEditorExtensions) so the seed script / server-side
      // generateHTML stay pagination-free.
      extensions: [...buildEditorExtensions(), PaginationGuide],
      content: initialContent,
      editable: !isReadonly,
      onUpdate: () => setHasChanges(true),
      editorProps: {
        attributes: {
          class: cn(
            'focus:outline-none min-h-[245mm] font-serif text-[14px] leading-relaxed',
            '[&_[data-page-break]:has(+[data-pagination-guide])_.page-break-pill]:hidden',
            '[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:first:mt-0',
            '[&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2',
            '[&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2',
            '[&_p]:my-2',
            '[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2',
            '[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2',
            '[&_strong]:font-semibold',
            // Task 11 — table editing: visible cell borders + compact cells.
            '[&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_table]:my-3',
            // break-words mirrors the preview/PDF overflow-wrap (long VINs etc.).
            '[&_td]:border [&_td]:border-gray-300 [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_td]:break-words',
            // Signatory block (`.signatory-cols`) opts out of the cell-border
            // editing aid — borderless aligned columns, no visible grid.
            '[&_.signatory-cols_td]:border-0',
            '[&_th]:border [&_th]:border-gray-300 [&_th]:px-2 [&_th]:py-1 [&_th]:align-top [&_th]:bg-muted/50 [&_th]:font-semibold [&_th]:text-left [&_th]:break-words',
            '[&_td_p]:my-0 [&_th_p]:my-0',
            '[&_.selectedCell]:bg-primary/10'
          ),
        },
      },
    },
    [template?.id, initialContent, isReadonly]
  );

  // Task 16: the optimistic-lock version only applies when editing the
  // dealer's own override row. When `template` is the global default the
  // save INSERTs a fresh override — passing the global row's version
  // would race-guard against the wrong row.
  const isDealerOverride = !!template && template.dealership_id !== null;

  // ── Save handler ────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!editor || !documentType) return;
    try {
      const saved = await upsert.mutateAsync({
        document_type: documentType,
        body_json: editor.getJSON(),
        body_html: editor.getHTML(),
        expected_version: isDealerOverride ? template.version : undefined,
      });
      setHasChanges(false);
      toast.success('Șablon salvat');

      // saas_admin act-as flow — wire the upload row to this template and
      // flip it to `processed` so the dealer sees a green status pill.
      if (intrayUploadId) {
        try {
          await markProcessed.mutateAsync({ id: intrayUploadId, templateId: saved.id });
        } catch {
          // toasted by mutation
        }
      }
    } catch {
      // mutation toasts on its own
    }
  };

  // ── Restore-to-default handler (review F1, act-as only) ──────────────
  // Deletes the dealer's override row; the hook's invalidation refetches
  // ['document-template'] so this page re-resolves to the global default.
  const handleRestoreConfirm = async () => {
    if (!template || template.dealership_id === null) return;
    try {
      await deleteTemplate.mutateAsync(template.id);
      setShowRestoreDialog(false);
      setHasChanges(false);
    } catch {
      // mutation toasts on its own
    }
  };

  // Wait for the registry overlay before declaring the slug invalid —
  // during initial load only the 9 statics are known.
  if (registryLoading && !STATIC_VALID_TYPES.has(type as ContractType)) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!documentType) {
    return (
      <ErrorCard
        message="Tipul de document este invalid."
        onRetry={() => navigate('/setari/documente')}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorCard
        message="Șablonul nu a putut fi încărcat."
        onRetry={() => navigate('/setari/documente')}
      />
    );
  }

  // Prefer registry over static map for custom slugs; fall back to static
  // for the 9 baseline globals (which the registry also returns).
  const registryEntry = registryTypes.find((t) => t.slug === documentType);
  const typeInfo = registryEntry
    ? {
        label: registryEntry.label,
        description: registryEntry.description ?? '',
        icon: getDocumentTypeIcon(registryEntry.icon),
      }
    : (() => {
        const i = getContractTypeInfo(documentType);
        return { label: i.label, description: i.description, icon: i.icon };
      })();
  const TypeIcon = typeInfo.icon;
  const toolbarDisabled = !editor || isReadonly;

  return (
    // Provide a context that yields no live values — chips fall back to
    // their label placeholders.
    <DocumentVariablesProvider contract={EMPTY_CONTRACT}>
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 min-h-8">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8"
              onClick={() =>
                navigate(isActingAsDealer ? '/administrare/documente' : '/setari/documente')
              }
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Înapoi
            </Button>
            <span className="text-muted-foreground">/</span>
            <div className="flex items-center gap-2 min-w-0">
              <TypeIcon className="h-4 w-4 text-primary shrink-0" />
              <h1 className="text-base font-semibold truncate">Șablon: {typeInfo.label}</h1>
              {isDealerOverride && template ? (
                <span className="text-xs text-muted-foreground">v{template.version}</span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  (standard Primkron — needitat)
                </span>
              )}
              {isActingAsDealer && (
                <span className="text-xs px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-900">
                  Mod admin — editezi în numele dealerului
                </span>
              )}
              {isReadonly && (
                <span className="text-xs px-2 py-0.5 rounded-full border border-slate-300 bg-slate-50 text-slate-700">
                  Doar citire
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* Review F1 — restore-to-default lives here for act-as: dealer
                overrides are admin-authored, so the admin restores them from
                the same surface where they edit them. */}
            {isActingAsDealer && isDealerOverride && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setShowRestoreDialog(true)}
                disabled={deleteTemplate.isPending}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                Restaurează la default
              </Button>
            )}
            {!isReadonly && (
              <Button
                type="button"
                size="sm"
                className="h-8"
                onClick={handleSave}
                disabled={!editor || upsert.isPending || !hasChanges}
              >
                {upsert.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Salvează
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Conținut șablon
            </h3>
            {hasChanges && (
              <span className="text-xs text-muted-foreground">Modificări nesalvate</span>
            )}
          </div>

          {!isReadonly && (
            <div className="flex items-center gap-1 flex-wrap mb-3 px-2 py-1.5 rounded-md border border-border bg-muted/30">
              <ToolbarBtn
                icon={Bold}
                label="Bold"
                active={editor?.isActive('bold') ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleBold().run()}
              />
              <ToolbarBtn
                icon={Italic}
                label="Italic"
                active={editor?.isActive('italic') ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
              />
              <ToolbarBtn
                icon={Strikethrough}
                label="Tăiat"
                active={editor?.isActive('strike') ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleStrike().run()}
              />
              <Divider />
              <ToolbarBtn
                icon={Heading1}
                label="Titlu mare"
                active={editor?.isActive('heading', { level: 1 }) ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
              />
              <ToolbarBtn
                icon={Heading2}
                label="Titlu mediu"
                active={editor?.isActive('heading', { level: 2 }) ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              />
              <ToolbarBtn
                icon={Heading3}
                label="Titlu mic"
                active={editor?.isActive('heading', { level: 3 }) ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
              />
              <Divider />
              <ToolbarBtn
                icon={List}
                label="Listă"
                active={editor?.isActive('bulletList') ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
              />
              <ToolbarBtn
                icon={ListOrdered}
                label="Listă numerotată"
                active={editor?.isActive('orderedList') ?? false}
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              />
              <Divider />
              <ToolbarBtn
                icon={SeparatorHorizontal}
                label="Pagină nouă"
                disabled={toolbarDisabled}
                onClick={() => editor?.chain().focus().insertPageBreak().run()}
              />
              <TableMenu editor={editor} disabled={toolbarDisabled} />
              <ChipPicker editor={editor} disabled={toolbarDisabled} />
              <SignaturePicker editor={editor} disabled={toolbarDisabled} />
              <Divider />
              <ToolbarBtn
                icon={Undo}
                label="Anulează"
                disabled={toolbarDisabled || !editor?.can().undo()}
                onClick={() => editor?.chain().focus().undo().run()}
              />
              <ToolbarBtn
                icon={Redo}
                label="Refă"
                disabled={toolbarDisabled || !editor?.can().redo()}
                onClick={() => editor?.chain().focus().redo().run()}
              />
            </div>
          )}

          {/* Dark desk canvas + left page rail — same chrome as the contract
              editor (user 2026-07-03): separate white sheets, no side borders. */}
          <div className="document-canvas flex items-start gap-3 rounded-md p-4">
            <PageNavigator editor={editor} />
            <div
              data-document-paper
              className="relative mx-auto bg-white text-foreground shadow-lg rounded-sm min-h-[297mm] w-full max-w-[210mm] px-[15mm] py-[20mm]"
            >
              <PageCountBadge editor={editor} />
              <EditorContent editor={editor} />
            </div>
          </div>

          <div className="mt-4 p-3 rounded-md border border-primary/20 bg-primary/5 text-sm flex items-start gap-2">
            <Sparkles className="h-4 w-4 mt-0.5 text-primary shrink-0" />
            <span className="text-muted-foreground">
              Chip-urile galbene (cu paranteze drepte ca <code>[Nume client]</code>) sunt câmpuri
              dinamice — la generarea unui contract real ele se completează automat cu datele
              clientului, mașinii și vânzării. Restul textului poți să-l editezi liber.
            </span>
          </div>
        </div>
      </div>

      {/* Restore-to-default confirmation (review F1, act-as only) */}
      <AlertDialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurează la default — {typeInfo.label}</AlertDialogTitle>
            <AlertDialogDescription>
              Șablonul personalizat al dealerului va fi șters; documentele noi vor folosi șablonul
              standard Primkron. Continui?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8" disabled={deleteTemplate.isPending}>
              Anulează
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleRestoreConfirm}
              disabled={deleteTemplate.isPending}
            >
              {deleteTemplate.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Restaurează
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DocumentVariablesProvider>
  );
}

// ── Internal primitives ──────────────────────────────────────────────

interface ToolbarBtnProps {
  icon: typeof Bold;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function ToolbarBtn({ icon: Icon, label, active, disabled, onClick }: ToolbarBtnProps) {
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'ghost'}
      size="icon"
      className="h-7 w-7"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="h-3.5 w-3.5" />
    </Button>
  );
}

function Divider() {
  return <div className="h-5 w-px bg-border mx-1" aria-hidden="true" />;
}

// Empty Contract shell for the variables provider — chips fall back to
// their label placeholder when the resolver returns null for every
// binding (which it does because every field is null/undefined).
const EMPTY_CONTRACT = {
  id: '',
  contract_number: '',
  document_type: 'oferta',
  status: 'draft',
  customer_id: null,
  car_id: null,
  customer: null,
  car: null,
  sale_price: null,
  signed_date: null,
  created_at: null,
} as unknown as Contract;
