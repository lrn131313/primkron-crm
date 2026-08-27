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
  Save,
  SeparatorHorizontal,
  Strikethrough,
  Undo,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useBnrRate } from '@/hooks/useBnrRate';
import { useUpdateContractBody } from '@/hooks/useContractMutations';
import type { Contract, ContractStatus } from '@/hooks/useContracts';
import { useDocumentTemplate } from '@/hooks/useDocumentTemplates';
import {
  type DealershipChipData,
  useDocumentVariablesData,
} from '@/hooks/useDocumentVariablesData';
import { computeTemplateDrift, type TemplateDrift } from '@/lib/documents/templateDrift';
import { retetaFoii, umpluturaFoii } from '@/lib/geometriaPaginii';
import { cn } from '@/lib/utils';
import { ChipPicker } from './document-editor/ChipPicker';
import { DocumentActions } from './document-editor/DocumentActions';
import { DocumentChromeBand } from './document-editor/DocumentChromeBands';
import { DocumentPreviewDialog } from './document-editor/DocumentPreviewDialog';
import { readDealerSignatures } from './document-editor/dealerSignatureContent';
import { deriveBodyHtml } from './document-editor/deriveBodyHtml';
import { DocumentVariablesProvider } from './document-editor/documentVariablesContext';
import { buildEditorExtensions, EMPTY_DOC } from './document-editor/editorExtensions';
import { PageCountBadge, usePaginationTotal } from './document-editor/PageCountBadge';
import { PageNavigator } from './document-editor/PageNavigator';
import { PaginationGuide } from './document-editor/paginationGuide';
import { SignatureOverlayLayer } from './document-editor/SignatureOverlayLayer';
import { SignaturePicker } from './document-editor/SignaturePicker';
import { TableMenu } from './document-editor/TableMenu';
import { TemplateDriftBanner } from './document-editor/TemplateDriftBanner';

/**
 * D-U6 Slice 4b/4c/4d — Tiptap editor with chip variables + lifecycle
 * action buttons.
 *
 * Lifecycle:
 *   * `draft`                              → editable
 *   * `generated` / `trimis`               → read-only + watermark; the
 *     dealer must use "Editează din nou" (Slice 5, now inside the
 *     Trimite ▾ menu) to revert to draft before further edits, or
 *     "Anulează" to close the document out.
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

  // Şablonul activ (override de dealer → global), ca să putem spune dacă
  // documentul tipăreşte încă textul vechi. `null` pe documentele read-only
  // dezactivează interogarea: pe generat/trimis/semnat corpul e îngheţat legal
  // şi nu se reîmprospătează niciodată, deci n-are rost nici măcar întrebat.
  const templateQuery = useDocumentTemplate(readOnly ? null : contract.document_type);

  // Comparaţia se face pe forma TIPĂRIBILĂ, derivată acum din ambele părţi —
  // vezi `templateDrift.ts` pentru de ce coloana `body_html` stocată nu e bună.
  const drift = useMemo(() => {
    const templateBody = templateQuery.data?.body_json ?? null;
    const contractBody = contract.body_json;
    return computeTemplateDrift({
      printableBody: contractBody ? deriveBodyHtml(contractBody as JSONContent) : null,
      printableTemplate: templateBody ? deriveBodyHtml(templateBody as JSONContent) : null,
      version: contract.version,
    });
  }, [contract.body_json, contract.version, templateQuery.data]);

  // Task 16 — body_json is populated at creation by useCreateContract's
  // template resolution (dealer override → global default). A NULL body
  // (hypothetical future type without a global seed) mounts an empty
  // document instead of the deleted PLACEHOLDER_TEMPLATE.
  const initialContent: JSONContent = useMemo(() => {
    const stored = contract.body_json as JSONContent | null;
    if (stored && typeof stored === 'object') return stored;
    return EMPTY_DOC;
    /* 🟥 Doar `contract.id`, NU `contract.body_json`. Ăsta e conținutul de
       PORNIRE al editorului. Dacă ar asculta corpul, fiecare salvare l-ar
       reîncărca — adică textul omului s-ar rescrie singur în timp ce scrie. */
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
            //
            // ⚠️ Cele trei valori de mai jos sunt REȚETA DE BAZĂ A PAGINII și
            // trebuie să fie identice în toate cele trei locuri unde se vede un
            // document: aici (editorul), `.document-preview-body` din
            // `src/index.css` (fereastra de previzualizare) și blocul de stil
            // din `api/_pdf/utils/template-engine.ts` (hârtia). Le ține în
            // acord testul `retetaPaginii.test.ts`, care citește toate trei
            // fișierele ca text.
            //
            // MĂSURAT ÎNAINTE, pe viu, în browser: editorul scria cu
            // `ui-serif, Georgia, Cambria, "Times New Roman"` la 14px și
            // interlinie 22,75px, în timp ce PDF-ul scria Montserrat la 10pt
            // cu interlinie 1,4 — adică agentul vedea pe ecran alt desen de
            // literă, altă mărime ȘI alt ritm decât ce pleca la client.
            // `font-serif` bătea Montserratul moștenit de la `.document-sheet`
            // fiindcă e clasă pusă chiar pe elementul editorului.
            //
            // Valorile vin din drafturile partenerului, nu din obișnuință:
            // Montserrat, 10pt, interlinie 1,15 (măsurat în `docDefaults` pe
            // toate cele cinci drafturi cu Montserrat).
            // ⚠️ FĂRĂ mărime, interlinie sau familie aici. O clasă pusă chiar pe
            // elementul editorului bate valoarea moștenită de la foaie — exact
            // așa a stat `font-serif` luni de zile și scria documentele cu
            // Georgia, deși foaia cerea Montserrat. Rețeta vine acum de la
            // `.document-sheet`, pe tip de document: formularul de ghișeu e la
            // 9pt cu literă cu piciorușe, restul la 10pt cu Montserrat.
            'focus:outline-none min-h-[245mm]',
            // Hide the manual page-break pill when a pagination gap widget
            // directly follows it — one boundary metaphor at a time.
            '[&_[data-page-break]:has(+[data-pagination-guide])_.page-break-pill]:hidden',
            // Compact heading scale to match the partner drafts (titles are
            // ~10–14pt bold in the source docx, not a 2em display heading).
            // Mirrors the PDF print CSS so the editor stays WYSIWYG.
            '[&_h1]:text-base [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:first:mt-0',
            '[&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2',
            '[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2',
            // Spațiul dintre paragrafe stă în `index.css`, pe variabila
            // `--spatiu-paragraf` pe care o pune foaia — 10pt la cele cinci
            // drafturi cu Montserrat, ZERO la formularul de ghișeu, care n-are
            // niciun spațiu pe 97 din cele 101 paragrafe ale lui.
            // Retragerea listelor: 1,27 cm până la text. Măsurat în
            // `numbering.xml` — TOATE listele din TOATE drafturile au aceeași
            // geometrie, deci e o valoare unică. `pl-6` însemna 24px = 0,635 cm,
            // adică exact jumătate: listele păreau lipite de text.
            '[&_ul]:list-disc [&_ul]:pl-[1.27cm]',
            '[&_ol]:list-decimal [&_ol]:pl-[1.27cm]',
            // Listele cu LITERE („a)", „b)"…). Fără regula asta,
            // `list-decimal` de mai sus bate atributul `type="a"` al nodului
            // și lista scopurilor din acordul GDPR ar ieși „1. 2. 3." pe ecran
            // și „a. b. c." în PDF — două hârtii din același document.
            // Paranteza în locul punctului o pune `index.css` (::marker).
            '[&_ol[type=a]]:list-[lower-alpha]',
            '[&_strong]:font-semibold',
            // Task 11 — table editing: visible cell borders + compact cells.
            '[&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_table]:my-3',
            // break-words: long unbroken values (VIN, model names) wrap onto a
            // new line inside their fixed-width cell — mirrored in the preview
            // (index.css) and the PDF (template-engine.ts) via overflow-wrap.
            '[&_td]:border [&_td]:border-gray-300 [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_td]:break-words',
            // Signatory block (`.signatory-cols`) opts out of the cell-border
            // editing aid — borderless aligned columns, no visible grid. Higher
            // specificity than `[&_td]:border`, so no !important needed.
            '[&_.signatory-cols_td]:border-0',
            '[&_th]:border [&_th]:border-gray-300 [&_th]:px-2 [&_th]:py-1 [&_th]:align-top [&_th]:bg-muted/50 [&_th]:font-semibold [&_th]:text-left [&_th]:break-words',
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

  // ── Manual draft save (NO auto-save — avoids constant server writes on
  // every keystroke / signature drag; the dealer saves explicitly) ────────
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  // True once the doc has unsaved edits — enables „Salvează ciornă" + drives
  // the beforeunload guard. Cleared on a successful save.
  const [isDirty, setIsDirty] = useState(false);

  // Any edit just marks the doc dirty; persisting is explicit (the button).
  useEffect(() => {
    if (!editor) return;
    const handle = () => {
      if (readOnly) return;
      setIsDirty(true);
      setSaveState((s) => (s === 'saving' ? s : 'idle'));
    };
    editor.on('update', handle);
    return () => {
      editor.off('update', handle);
    };
  }, [editor, readOnly]);

  const saveDraft = useCallback(() => {
    if (!editor || readOnly || updateBody.isPending) return;
    setSaveState('saving');
    updateBody.mutate(
      {
        id: contract.id,
        body_json: editor.getJSON(),
        body_html: editor.getHTML(),
        expected_version: contract.version,
      },
      {
        onSuccess: () => {
          setSaveState('saved');
          setLastSavedAt(Date.now());
          setIsDirty(false);
        },
        onError: () => setSaveState('error'),
      }
    );
  }, [editor, readOnly, contract.id, contract.version, updateBody]);

  /**
   * Pune textul şablonului în editor. NU scrie în bază — documentul rămâne pe ce
   * era până la „Salvează ciornă", ca agentul să poată citi mai întâi ce s-a
   * schimbat. Vezi `TemplateDriftBanner` pentru raţionament.
   */
  const refreshFromTemplate = useCallback(() => {
    const body = templateQuery.data?.body_json;
    if (!editor || readOnly || !body) return;
    try {
      // `errorOnInvalidContent`: un nod pe care setul curent de extensii nu-l
      // cunoaşte ar fi TĂCUT aruncat din document — exact felul de pierdere care
      // se vede abia pe hârtie, la client. Mai bine documentul rămâne neatins,
      // cu un mesaj.
      editor.commands.setContent(body as JSONContent, {
        emitUpdate: true,
        errorOnInvalidContent: true,
      });
    } catch {
      toast.error(
        'Șablonul standard nu a putut fi încărcat în editor. Documentul a rămas neschimbat.'
      );
    }
  }, [editor, readOnly, templateQuery.data]);

  // ── beforeunload guard: warn only when there's actually unsaved work
  const pending = updateBody.isPending || isDirty;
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
        isDirty={isDirty}
        onSaveDraft={saveDraft}
        toolbarDisabled={toolbarDisabled}
        dealership={sideData?.dealership ?? null}
        drift={drift}
        placedSignatureCount={readDealerSignatures(editor).length}
        onRefreshFromTemplate={refreshFromTemplate}
        // tick is consumed by SaveStateIndicator's `formatRelative` call
        // — it has no other effect in this component.
        tick={tick}
      />
    </DocumentVariablesProvider>
  );
}

interface ChromeProps {
  contract: Contract;
  editor: ReturnType<typeof useEditor>;
  readOnly: boolean;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  lastSavedAt: number | null;
  isDirty: boolean;
  onSaveDraft: () => void;
  toolbarDisabled: boolean;
  dealership: DealershipChipData | null;
  drift: TemplateDrift;
  placedSignatureCount: number;
  onRefreshFromTemplate: () => void;
  tick: number;
}

function DocumentEditorChrome({
  contract,
  editor,
  readOnly,
  saveState,
  lastSavedAt,
  isDirty,
  onSaveDraft,
  toolbarDisabled,
  dealership,
  drift,
  placedSignatureCount,
  onRefreshFromTemplate,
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
          {!readOnly && (
            <Button
              type="button"
              variant={isDirty ? 'default' : 'outline'}
              size="sm"
              className="h-8 gap-1.5"
              disabled={!editor || !isDirty || saveState === 'saving'}
              onClick={onSaveDraft}
            >
              <Save className="h-3.5 w-3.5" />
              Salvează ciornă
            </Button>
          )}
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

      {/* Doar pe ciorne. Pe generat/trimis/semnat corpul e îngheţat legal — PDF-ul
          a plecat la client — şi nu se reîmprospătează niciodată din şablon.
          Drumul acceptat acolo e „Editează din nou", care readuce documentul la
          ciornă printr-un act explicit; abia atunci apare bannerul. */}
      {!readOnly && (
        <TemplateDriftBanner
          drift={drift}
          placedSignatureCount={placedSignatureCount}
          onRefresh={onRefreshFromTemplate}
        />
      )}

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

      {/* Dark desk canvas (PDF-viewer gray, index.css) + left page rail —
          pages read as separate white sheets on it (user 2026-07-03). */}
      <div className="document-canvas flex items-start gap-3 rounded-md p-4">
        <PageNavigator editor={editor} />
        <div
          // Marker for PaginationGuide's paper stretch (last page = full A4).
          data-document-paper
          className={cn(
            // `document-sheet` scopes the Montserrat document font (index.css)
            // to THIS editor without touching other ProseMirror editors.
            'document-sheet',
            // Borderless paper on the dark desk — side borders made stacked
            // pages look like ONE joined strip (user 2026-07-03); elevation
            // comes from the shadow alone, like the printed PDF.
            'relative mx-auto flex flex-col bg-white text-foreground shadow-lg rounded-sm',
            // Umplutura NU mai e scrisă aici: vine din `umpluturaFoii`, ca stil
            // pe element, fiindcă fiecare document are marginile lui — cele din
            // draftul lui. Formularul național scrie de la 6 mm din stânga,
            // celelalte de la 25,4 mm; înainte toate porneau de la 15 mm.
            // Tailwind nu poate scrie o clasă construită dintr-o variabilă, iar
            // marginile trebuie să fie ACELEAȘI cu cele cu care se tipărește —
            // altfel rândurile se rup pe ecran altundeva decât pe hârtie.
            // flex-col + footer mt-auto împinge banda de subsol în josul foii.
            'min-h-[297mm] w-full max-w-[210mm]'
          )}
          style={{
            ...umpluturaFoii(contract.document_type),
            ...retetaFoii(contract.document_type),
          }}
        >
          <PageCountBadge editor={editor} />
          {readOnly && <ReadOnlyWatermark status={contract.status} editor={editor} />}
          <DocumentChromeBand
            position="header"
            dealership={dealership}
            documentType={contract.document_type}
          />
          <SignatureOverlayLayer editor={editor} readOnly={readOnly}>
            <EditorContent editor={editor} />
          </SignatureOverlayLayer>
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
