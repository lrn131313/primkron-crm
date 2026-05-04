import { EditorContent, useEditor } from '@tiptap/react';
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
  Strikethrough,
  Undo,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useUpdateContractBody } from '@/hooks/useContractMutations';
import type { Contract, ContractStatus } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';

/**
 * D-U6 Slice 4b — Tiptap editor mounted on top of the 4a scaffold.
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
 * Slice 4c will register the `contractVariable` chip node + the placeholder
 * template. Slice 4d wires the action buttons (Generează, Trimite, Semnează,
 * Anulează) and their irreversible-state confirm modals.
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

  const initialContent = useMemo(() => contract.body_json ?? null, [contract.id]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          // Tab characters break the document layout; let Tiptap insert
          // a regular space instead. Heading sizes are restricted to
          // h1/h2/h3 — anything deeper makes the doc look noisy.
          heading: { levels: [1, 2, 3] },
        }),
      ],
      // biome-ignore lint/suspicious/noExplicitAny: Tiptap accepts JSONContent or HTML; body_json is JSONB at the DB layer.
      content: (initialContent as any) ?? '<p></p>',
      editable: !readOnly,
      editorProps: {
        attributes: {
          class:
            'prose prose-sm max-w-none focus:outline-none min-h-[260mm] font-serif text-[14px] leading-relaxed',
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
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8 gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-2 shrink-0">
          <FileText className="h-4 w-4 text-primary" />
          Document
        </h3>
        <div className="flex items-center gap-2">
          <SaveStateIndicator readOnly={readOnly} state={saveState} />
          {/* Action buttons (Generează / Trimite / Semnează / Anulează) land
              here in Slice 4d. */}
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
