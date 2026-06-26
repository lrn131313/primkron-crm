import { EditorContent, type JSONContent, useEditor } from '@tiptap/react';
import {
  AlertCircle,
  Bold,
  CheckCircle2,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Redo,
  SeparatorHorizontal,
  Strikethrough,
  Undo,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { useBnrRate } from '@/hooks/useBnrRate';
import { useUpdateContractBody } from '@/hooks/useContractMutations';
import type { Contract, ContractStatus } from '@/hooks/useContracts';
import {
  type DealershipChipData,
  useDocumentVariablesData,
} from '@/hooks/useDocumentVariablesData';
import { cn } from '@/lib/utils';
import { ChipPicker } from './document-editor/ChipPicker';
import { DocumentActions } from './document-editor/DocumentActions';
import { DocumentChromeBand } from './document-editor/DocumentChromeBands';
import { DocumentPreviewDialog } from './document-editor/DocumentPreviewDialog';
import { DocumentVariablesProvider } from './document-editor/documentVariablesContext';
import { buildEditorExtensions, EMPTY_DOC } from './document-editor/editorExtensions';
import { PageCountBadge, usePaginationTotal } from './document-editor/PageCountBadge';
import { PaginationGuide } from './document-editor/paginationGuide';
import { SignaturePicker } from './document-editor/SignaturePicker';
import { TableMenu } from './document-editor/TableMenu';

/**
 * D-U6 Slice 4b/4c/4d — Tiptap editor with chip variables + lifecycle
 * action buttons.
 *
 * Lifecycle:
 *   * `draft`                              → editable
 *   * `generated` / `trimis`               → read-only + watermark; the
 *     dealer must use "Editează din nou" (Slice 5) to revert to draft
 *     before further edits, or "Anulează" / "Duplică ca ciornă" to
 *     start over.
 *   * `signed` / `cancelled` / `reziliat`  → read-only + watermark
 *     (terminal-ish)
 *
 * Persistence:
 *   * `editor.getJSON()` and `editor.getHTML()` are debounced (800ms) and
 *     written back via `useUpdateContractBody` (which also bumps the
 *     `version` column for optimistic concurrency — server-side trigger).
 *   * On open, `body_json` (if present) is fed as initial content. Empty
 *     contract starts the editor on a single empty paragraph.
 *
 * Slice 4d (current): action buttons in the chrome header drive the
 * status transitions (`<DocumentActions>`). Marking `draft → generated`
 * also freezes the chip values (`freezeChips()` walks body_json + sets
 * `frozenText` on every `contractVariable`).
 */

// Slice 4 + Slice 5 follow-up: only `draft` is freely editable. Once
// `generated` the body becomes a snapshot — chips were frozen by
// freezeChips and the dealer must click "Editează din nou" to revert
// to draft for further edits. `trimis` was sent to the customer and
// cannot diverge from what they received. `signed` / `cancelled` /
// `reziliat` are terminal.
const READ_ONLY_STATUSES: ContractStatus[] = [
  'generated',
  'trimis',
  'signed',
  'cancelled',
  'reziliat',
];

const isReadOnly = (status: ContractStatus): boolean => READ_ONLY_STATUSES.includes(status);

const STATUS_LABEL: Record<string, string> = {
  generated: 'Generat',
  trimis: 'Trimis',
  signed: 'Semnat',
  cancelled: 'Anulat',
  reziliat: 'Reziliat',
};

// ── Slice 8: localStorage shadow (offline / crash recovery) ────────────
//
// Mirror every edit to localStorage immediately (NOT debounced) so a
// browser crash, tab close, or network drop between keystrokes loses
// at most a few characters of the in-flight TipTap diff. Cleared on
// successful server save; on mount we compare savedAt to
// contract.updated_at and offer recovery if local is newer.

const draftKey = (id: string): string => `crm:contract_draft:${id}`;

interface LocalDraft {
  body_json: JSONContent;
  body_html: string;
  savedAt: string;
}

function readLocalDraft(id: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalDraft;
    if (!parsed.body_json || !parsed.savedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalDraft(id: string, draft: LocalDraft): void {
  try {
    localStorage.setItem(draftKey(id), JSON.stringify(draft));
  } catch {
    // Quota exceeded or storage disabled — best-effort.
  }
}

function clearLocalDraft(id: string): void {
  try {
    localStorage.removeItem(draftKey(id));
  } catch {
    // ignore
  }
}

function formatRelative(deltaMs: number): string {
  const s = Math.max(0, Math.floor(deltaMs / 1000));
  if (s < 5) return 'acum câteva secunde';
  if (s < 60) return `acum ${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `acum ${m} min`;
  const h = Math.floor(m / 60);
  return `acum ${h}h`;
}

export interface DocumentEditorProps {
  contract: Contract;
}

export function DocumentEditor({ contract }: DocumentEditorProps) {
  const readOnly = isReadOnly(contract.status);
  const updateBody = useUpdateContractBody();
  // T1.4 — fetch dealership + agent for chip resolver. Lazy: starts as
  // null until the query resolves; resolver returns null for those chips
  // in the meantime (chip placeholder shows the label).
  const { data: sideData } = useDocumentVariablesData(contract);
  // Official BNR legal rate for the lei chips — null while loading or
  // when only the edge fn's hardcoded fallback is available (rejected).
  const bnrQuery = useBnrRate();

  // Task 16 — body_json is populated at creation by useCreateContract's
  // template resolution (dealer override → global default). A NULL body
  // (hypothetical future type without a global seed) mounts an empty
  // document instead of the deleted PLACEHOLDER_TEMPLATE.
  const initialContent: JSONContent = useMemo(() => {
    const stored = contract.body_json as JSONContent | null;
    if (stored && typeof stored === 'object') return stored;
    return EMPTY_DOC;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract.id]);

  const editor = useEditor(
    {
      // PaginationGuide is view-only (page-gap decorations) and is appended
      // HERE, not in buildEditorExtensions — that list is shared with the
      // seed script and server-side generateHTML, which must stay
      // pagination-free.
      extensions: [...buildEditorExtensions(), PaginationGuide],
      content: initialContent,
      editable: !readOnly,
      editorProps: {
        attributes: {
          // Tailwind `prose` plugin is installed but not registered in the
          // global config. Style headings + lists directly via attribute
          // selectors so the editor renders Word-like output without
          // toggling a global plugin (and risking spillover styling on
          // other long-form content).
          class: cn(
            // min-h matches PAGE_CONTENT_HEIGHT_MM (245mm) so an empty doc
            // corresponds to exactly one guide page.
            'focus:outline-none min-h-[245mm] font-serif text-[14px] leading-relaxed',
            // Hide the manual page-break pill when a pagination gap widget
            // directly follows it — one boundary metaphor at a time.
            '[&_[data-page-break]:has(+[data-pagination-guide])_.page-break-pill]:hidden',
            // Compact heading scale to match the partner drafts (titles are
            // ~10–14pt bold in the source docx, not a 2em display heading).
            // Mirrors the PDF print CSS so the editor stays WYSIWYG.
            '[&_h1]:text-base [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:first:mt-0',
            '[&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2',
            '[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2',
            '[&_p]:my-2',
            '[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2',
            '[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2',
            '[&_strong]:font-semibold',
            // Task 11 — table editing: visible cell borders + compact cells.
            '[&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_table]:my-3',
            '[&_td]:border [&_td]:border-gray-300 [&_td]:px-2 [&_td]:py-1 [&_td]:align-top',
            '[&_th]:border [&_th]:border-gray-300 [&_th]:px-2 [&_th]:py-1 [&_th]:align-top [&_th]:bg-muted/50 [&_th]:font-semibold [&_th]:text-left',
            '[&_td_p]:my-0 [&_th_p]:my-0',
            '[&_.selectedCell]:bg-primary/10'
          ),
        },
      },
    },
    [contract.id]
  );

  // Keep editor's editable flag in sync if the contract status flips while
  // the page is open (e.g. user clicks "Marchează semnat" in 4d).
  useEffect(() => {
    if (!editor) return;
    if (editor.isEditable === !readOnly) return;
    // emitUpdate=false: the flag sync must not fire the 'update' event —
    // today no spurious autosave happens only because React detaches the
    // handler first (effect ordering). Make the safety explicit.
    editor.setEditable(!readOnly, false);
  }, [editor, readOnly]);

  // Chip data resolving (customer/car/agent/BNR queries) rewraps lines with
  // no doc change — ask the pagination guide to re-measure, else the page
  // breaks reflect placeholder-width text until the next keystroke.
  useEffect(() => {
    editor?.storage.paginationGuide?.requestMeasure?.();
  }, [editor, sideData, bnrQuery.data]);

  // ── Debounced save (800ms after last keystroke) + Slice 8 shadow ─────
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [hasLocalDiff, setHasLocalDiff] = useState(false);

  // Recovery: detect a localStorage draft newer than the server row.
  const [recoveryDraft, setRecoveryDraft] = useState<LocalDraft | null>(null);
  const recoveryCheckedRef = useRef(false);
  useEffect(() => {
    if (!editor || readOnly) return;
    if (recoveryCheckedRef.current) return;
    recoveryCheckedRef.current = true;
    const local = readLocalDraft(contract.id);
    if (!local) return;
    const localAt = Date.parse(local.savedAt);
    const serverAt = contract.updated_at ? Date.parse(contract.updated_at) : 0;
    if (Number.isFinite(localAt) && localAt > serverAt) {
      setRecoveryDraft(local);
    } else {
      // Local is older than server — discard silently.
      clearLocalDraft(contract.id);
    }
  }, [editor, readOnly, contract.id, contract.updated_at]);

  // ── Editor `update` → write localStorage shadow + schedule debounced save
  useEffect(() => {
    if (!editor) return;
    const handle = () => {
      if (readOnly) return;
      const json = editor.getJSON();
      const html = editor.getHTML();

      // Synchronous shadow — survives crashes / tab closes.
      writeLocalDraft(contract.id, {
        body_json: json,
        body_html: html,
        savedAt: new Date().toISOString(),
      });
      setHasLocalDiff(true);

      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSaveState('saving');
      saveTimer.current = setTimeout(() => {
        updateBody.mutate(
          {
            id: contract.id,
            body_json: json,
            body_html: html,
            expected_version: contract.version,
          },
          {
            onSuccess: () => {
              setSaveState('saved');
              setLastSavedAt(Date.now());
              setHasLocalDiff(false);
              clearLocalDraft(contract.id);
            },
            onError: () => {
              // Keep the local draft so a retry on next keystroke (or
              // recovery on next mount) can pick it up.
              setSaveState('error');
            },
          }
        );
      }, 800);
    };
    editor.on('update', handle);
    return () => {
      editor.off('update', handle);
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [editor, contract.id, contract.version, readOnly, updateBody]);

  // ── beforeunload guard: warn only when there's actually unsaved work
  const pending = updateBody.isPending || hasLocalDiff;
  useEffect(() => {
    if (!pending) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [pending]);

  // ── Tick to refresh the relative-time label ("acum 12s" → "acum 30s")
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (saveState !== 'saved' || lastSavedAt == null) return;
    const id = setInterval(() => setTick((t) => t + 1), 15_000);
    return () => clearInterval(id);
  }, [saveState, lastSavedAt]);

  // ── Recovery handlers
  const acceptRecovery = () => {
    if (!editor || !recoveryDraft) return;
    editor.commands.setContent(recoveryDraft.body_json, { emitUpdate: true });
    // emitUpdate fires the autosave handler → server gets the recovered
    // payload. The local entry stays until the save lands; if the save
    // fails we keep recovering on next mount.
    setRecoveryDraft(null);
  };
  const declineRecovery = () => {
    clearLocalDraft(contract.id);
    setRecoveryDraft(null);
  };

  // ── Toolbar wiring ────────────────────────────────────────────────────
  const toolbarDisabled = !editor || readOnly;

  return (
    <DocumentVariablesProvider contract={contract} sideData={sideData} bnr={bnrQuery.data ?? null}>
      <DocumentEditorChrome
        contract={contract}
        editor={editor}
        readOnly={readOnly}
        saveState={saveState}
        lastSavedAt={lastSavedAt}
        toolbarDisabled={toolbarDisabled}
        dealership={sideData?.dealership ?? null}
        // tick is consumed by SaveStateIndicator's `formatRelative` call
        // — it has no other effect in this component.
        tick={tick}
      />

      {/* Slice 8: recovery prompt — shown only when a stale local draft
          is newer than the server-side row. */}
      <AlertDialog open={recoveryDraft !== null}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Recuperează modificări nesalvate?</AlertDialogTitle>
            <AlertDialogDescription>
              Am găsit o versiune mai recentă a documentului salvată local pe acest dispozitiv.
              Probabil rețeaua a căzut sau pagina s-a închis înainte de salvare. Recuperează
              conținutul sau renunță la el.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={declineRecovery}>Renunță</AlertDialogCancel>
            <AlertDialogAction onClick={acceptRecovery}>Recuperează</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DocumentVariablesProvider>
  );
}

interface ChromeProps {
  contract: Contract;
  editor: ReturnType<typeof useEditor>;
  readOnly: boolean;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  lastSavedAt: number | null;
  toolbarDisabled: boolean;
  dealership: DealershipChipData | null;
  tick: number;
}

function DocumentEditorChrome({
  contract,
  editor,
  readOnly,
  saveState,
  lastSavedAt,
  toolbarDisabled,
  dealership,
  tick: _tick,
}: ChromeProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8 gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-2 shrink-0">
          <FileText className="h-4 w-4 text-primary" />
          Document
        </h3>
        <div className="flex items-center gap-2">
          <SaveStateIndicator readOnly={readOnly} state={saveState} lastSavedAt={lastSavedAt} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            disabled={!editor}
            onClick={() => setPreviewOpen(true)}
          >
            <Eye className="h-3.5 w-3.5" />
            Previzualizare
          </Button>
          <DocumentActions contract={contract} editor={editor} />
        </div>
      </div>

      <DocumentPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        editor={editor}
        dealership={dealership}
        documentType={contract.document_type}
      />

      {!readOnly && (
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

      <div className="bg-muted rounded-md p-4">
        <div
          className={cn(
            // `document-sheet` scopes the Montserrat document font (index.css)
            // to THIS editor without touching other ProseMirror editors.
            'document-sheet',
            // border + shadow-sm + darker bg-muted canvas so the white A4
            // sheet reads as paper-on-desk and separates clearly from the
            // editor background (design-system Card elevation level).
            'relative mx-auto flex flex-col bg-white text-foreground shadow-sm rounded-sm border border-border',
            // px matches the PDF's 15mm side margins (renderer.ts) so line
            // wrapping — and therefore the pagination guide — tracks print
            // geometry. The gap widgets bleed across this padding (-mx-[15mm]).
            // flex-col + footer mt-auto pushes the footer chrome to the page
            // bottom; smaller top padding lifts the header logo (letterhead);
            // small bottom padding keeps the footer near the page edge.
            'min-h-[297mm] w-full max-w-[210mm] px-[15mm] pt-[12mm] pb-[10mm]'
          )}
        >
          <PageCountBadge editor={editor} />
          {readOnly && <ReadOnlyWatermark status={contract.status} editor={editor} />}
          <DocumentChromeBand
            position="header"
            dealership={dealership}
            documentType={contract.document_type}
          />
          <EditorContent editor={editor} />
          <DocumentChromeBand
            position="footer"
            dealership={dealership}
            documentType={contract.document_type}
          />
        </div>
      </div>
    </div>
  );
}

// ── Toolbar primitives ────────────────────────────────────────────────────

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

// ── Save indicator ────────────────────────────────────────────────────────

function SaveStateIndicator({
  readOnly,
  state,
  lastSavedAt,
}: {
  readOnly: boolean;
  state: 'idle' | 'saving' | 'saved' | 'error';
  lastSavedAt: number | null;
}) {
  if (readOnly) return null;
  if (state === 'idle') return null;

  if (state === 'saving') {
    return (
      <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
        <Loader2 className="h-3 w-3 animate-spin" />
        Se salvează...
      </span>
    );
  }
  if (state === 'error') {
    return (
      <span className="text-xs text-destructive inline-flex items-center gap-1.5">
        <AlertCircle className="h-3 w-3" />
        Eroare la salvare — încearcă din nou
      </span>
    );
  }
  // 'saved' — show relative time using lastSavedAt.
  const relative = lastSavedAt != null ? formatRelative(Date.now() - lastSavedAt) : '';
  return (
    <span className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
      <CheckCircle2 className="h-3 w-3" />
      Salvat {relative}
    </span>
  );
}

// ── Read-only watermark ───────────────────────────────────────────────────

function ReadOnlyWatermark({
  status,
  editor,
}: {
  status: ContractStatus;
  editor: ReturnType<typeof useEditor>;
}) {
  const label = STATUS_LABEL[status] ?? status.toUpperCase();
  const total = usePaginationTotal(editor);
  // One badge per guide page, not a single centered one: on a 5-page
  // signed contract a single badge floats uselessly around page 3.
  // (`sticky` is not an option here — DetailPageLayout has a non-scrolling
  // overflow-y-auto ancestor that kills sticking.) The 263mm stride is a
  // deliberate approximation: real sheets vary (pages end short before an
  // overflowing block), so badges drift on long documents and a trailing
  // sparse page may sit between badges — accepted; the cue only needs to
  // be visible while scrolling, not page-registered.
  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {Array.from({ length: total }, (_, i) => i + 1).map((page) => (
        <div
          key={page}
          className="absolute left-1/2 -translate-x-1/2 -rotate-12 flex items-center gap-2 px-6 py-2 rounded-full border border-foreground/15 bg-background/40"
          style={{ top: `calc(${page - 1} * 263mm + 110mm)` }}
        >
          <Lock className="h-4 w-4 text-muted-foreground" />
          <span className="text-2xl font-semibold tracking-widest text-muted-foreground/70 uppercase">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}
