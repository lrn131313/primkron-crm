import { EditorContent, type JSONContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Lock,
  Redo,
  SeparatorHorizontal,
  Strikethrough,
  Undo,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useUpdateContractBody } from '@/hooks/useContractMutations';
import type { Contract, ContractStatus } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';
import { DocumentActions } from './document-editor/DocumentActions';
import { DocumentVariablesProvider } from './document-editor/documentVariablesContext';
import { PageBreak } from './document-editor/pageBreakNode';
import { PLACEHOLDER_TEMPLATE } from './document-editor/placeholderTemplate';
import { ContractVariable } from './document-editor/variableNode';

/**
 * D-U6 Slice 4b/4c/4d — Tiptap editor with chip variables + lifecycle
 * action buttons.
 *
 * Lifecycle:
 *   * `draft` / `generated` / `trimis`     → editable
 *   * `signed` / `cancelled` / `reziliat` → read-only + watermark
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

const READ_ONLY_STATUSES: ContractStatus[] = ['signed', 'cancelled', 'reziliat'];

const isReadOnly = (status: ContractStatus): boolean => READ_ONLY_STATUSES.includes(status);

const STATUS_LABEL: Record<string, string> = {
  signed: 'Semnat',
  cancelled: 'Anulat',
  reziliat: 'Reziliat',
};

export interface DocumentEditorProps {
  contract: Contract;
}

export function DocumentEditor({ contract }: DocumentEditorProps) {
  const readOnly = isReadOnly(contract.status);
  const updateBody = useUpdateContractBody();

  // D-U6 Slice 4c — when a contract has no saved body yet, fall back to
  // the single placeholder template (PLACEHOLDER_TEMPLATE). The template
  // sits in editor memory only; it is NOT auto-saved. The first user
  // edit triggers the debounced save and persists whatever they end up
  // with — opening then closing without typing leaves body_json NULL and
  // the next visit re-renders the template fresh.
  const initialContent: JSONContent = useMemo(() => {
    const stored = contract.body_json as JSONContent | null;
    if (stored && typeof stored === 'object') return stored;
    return PLACEHOLDER_TEMPLATE;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract.id]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          // Heading sizes are restricted to h1/h2/h3 — anything deeper
          // makes the doc look noisy.
          heading: { levels: [1, 2, 3] },
        }),
        ContractVariable,
        PageBreak,
      ],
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
            'focus:outline-none min-h-[260mm] font-serif text-[14px] leading-relaxed',
            '[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:first:mt-0',
            '[&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2',
            '[&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2',
            '[&_p]:my-2',
            '[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2',
            '[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2',
            '[&_strong]:font-semibold'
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
    editor.setEditable(!readOnly);
  }, [editor, readOnly]);

  // ── Debounced save (800ms after last keystroke) ───────────────────────
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    if (!editor) return;
    const handle = () => {
      if (readOnly) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSaveState('saving');
      saveTimer.current = setTimeout(() => {
        updateBody.mutate(
          {
            id: contract.id,
            body_json: editor.getJSON(),
            body_html: editor.getHTML(),
            expected_version: contract.version,
          },
          {
            onSuccess: () => setSaveState('saved'),
            onError: () => setSaveState('error'),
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

  // ── Toolbar wiring ────────────────────────────────────────────────────
  const toolbarDisabled = !editor || readOnly;

  return (
    <DocumentVariablesProvider contract={contract}>
      <DocumentEditorChrome
        contract={contract}
        editor={editor}
        readOnly={readOnly}
        saveState={saveState}
        toolbarDisabled={toolbarDisabled}
      />
    </DocumentVariablesProvider>
  );
}

interface ChromeProps {
  contract: Contract;
  editor: ReturnType<typeof useEditor>;
  readOnly: boolean;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  toolbarDisabled: boolean;
}

function DocumentEditorChrome({
  contract,
  editor,
  readOnly,
  saveState,
  toolbarDisabled,
}: ChromeProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8 gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-2 shrink-0">
          <FileText className="h-4 w-4 text-primary" />
          Document
        </h3>
        <div className="flex items-center gap-2">
          <SaveStateIndicator readOnly={readOnly} state={saveState} />
          <DocumentActions contract={contract} editor={editor} />
        </div>
      </div>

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

      <div className="bg-muted/30 rounded-md p-4">
        <div
          className={cn(
            'relative mx-auto bg-white text-foreground shadow-sm rounded-sm',
            'min-h-[297mm] w-full max-w-[210mm] p-[20mm]'
          )}
        >
          {readOnly && <ReadOnlyWatermark status={contract.status} />}
          <EditorContent editor={editor} />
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
}: {
  readOnly: boolean;
  state: 'idle' | 'saving' | 'saved' | 'error';
}) {
  if (readOnly) return null;
  if (state === 'idle') return null;
  const label =
    state === 'saving' ? 'Se salvează...' : state === 'saved' ? 'Salvat' : 'Eroare la salvare';
  const tone =
    state === 'error'
      ? 'text-destructive'
      : state === 'saved'
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-muted-foreground';
  return <span className={cn('text-xs', tone)}>{label}</span>;
}

// ── Read-only watermark ───────────────────────────────────────────────────

function ReadOnlyWatermark({ status }: { status: ContractStatus }) {
  const label = STATUS_LABEL[status] ?? status.toUpperCase();
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center select-none">
      <div className="flex items-center gap-2 px-6 py-2 rounded-full border border-foreground/15 bg-background/40 -rotate-12">
        <Lock className="h-4 w-4 text-muted-foreground" />
        <span className="text-2xl font-semibold tracking-widest text-muted-foreground/70 uppercase">
          {label}
        </span>
      </div>
    </div>
  );
}
